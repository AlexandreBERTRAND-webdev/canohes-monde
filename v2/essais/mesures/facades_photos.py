"""Essai : lire les façades sur les photos de rue. Couleur du mur, volets, fenêtres, étages, balcon, vitrine, muret ou clôture, rattachés au bon bâtiment de la BD TOPO.
Usage : python facades_photos.py <sortie> <vues.parquet> <BD TOPO .gpkg> <zone> <nombre de photos> [part/parts]
  zone : « canohes » (blocs 343_3086 et 343_3087) ou « panoramas » (voiture 360 de l'IGN, tout le département) ou « avant » (photos avant du relevé SOGEFI)
Étapes par photo
1. segmentation des classes de rue (SegFormer b2, Cityscapes) ;
2. recalage : la photo est déplacée (5 m au plus), tournée (8 degrés) et inclinée jusqu'à ce que les volumes de la BD TOPO recouvrent au mieux ce que le modèle voit comme bâtiment et comme ciel ;
3. chaque façade vue est redressée à plat, à l'échelle (40 pixels par mètre) ;
4. Grounding DINO (tiny) y cherche fenêtres, portes, garages, balcons, volets, vitrines ; couleur du mur = médiane des pixels « bâtiment » hors ouvertures.
Sorties : facades.json (une ligne par façade et par photo), planches annotées à vérifier à l'oeil, temps par image."""
import io, json, math, os, sys, time, urllib.error, urllib.request
import numpy as np
import cv2, duckdb, torch
from PIL import Image, ImageDraw
from skimage.color import rgb2lab, lab2rgb
from transformers import AutoImageProcessor, AutoModelForZeroShotObjectDetection, AutoProcessor, SegformerForSemanticSegmentation

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from photo_geometrie import Photo, cap_centre, optique  # noqa: E402
from photo_recalage import murs, recale as _recale, rendu  # noqa: E402

S, FV, GP, ZONE, NB = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]); PART, PARTS = map(int, (sys.argv[6] if len(sys.argv) > 6 else "0/1").split("/"))
os.makedirs(S, exist_ok=True); torch.set_num_threads(os.cpu_count()); T = dict(photo=0.0, segmentation=0.0, recalage=0.0, ouvertures=0.0); dit = lambda *a: print(*a, flush=True)
FILTRE = {"canohes": "px BETWEEN 685850 AND 688150 AND py BETWEEN 6171850 AND 6176150 AND angle < 360", "panoramas": "angle = 360 AND photo IN (SELECT id FROM read_parquet('travail/pano66.parquet') WHERE auteur LIKE 'ign_majec%')",
          "avant": "photo IN (SELECT id FROM read_parquet('travail/pano66.parquet') WHERE auteur = 'sogefi sig')", "paires": "TRUE"}[ZONE]
C = duckdb.connect()
CIBLES = {}
if ZONE == "paires":                                           # même bâtiment vu par deux passages différents (autre jour, autre lumière) : la lecture est-elle la même ?
    X = C.execute(f"""SELECT v.cleabs, v.photo, p.suite, v.dist, v.incidence FROM read_parquet('{FV}') v JOIN read_parquet('travail/pano66.parquet') p ON p.id = v.photo
      WHERE v.dist BETWEEN 5 AND 15 AND v.incidence < 40 AND v.largeur >= 15 AND v.usage = 'Résidentiel' ORDER BY hash(v.cleabs), v.incidence""").fetchall(); par = {}
    for c_, ph_, su, _, _ in X:
        par.setdefault(c_, {}).setdefault(su, ph_)
    for c_, q in [(c_, q) for c_, q in par.items() if len(q) >= 2][:NB // 2]:
        for ph_ in list(q.values())[:2]:
            CIBLES.setdefault(ph_, set()).add(c_)
    FILTRE = "photo IN (" + ",".join(f"'{k}'" for k in CIBLES) + ")"; dit("bâtiments vus par deux passages :", sum(len(q) >= 2 for q in par.values()), "; retenus", len({c_ for v in CIBLES.values() for c_ in v}))
Q = C.execute(f"SELECT photo, any_value(px), any_value(py), any_value(cap), any_value(angle), count(*) n, sum(largeur) w FROM read_parquet('{FV}') WHERE {FILTRE} GROUP BY 1 ORDER BY n DESC, w DESC, hash(photo)").fetchall()
choix = []
for q in Q:                                                    # photos variées : 12 m d'écart au moins à Canohès, 600 m ailleurs
    if all(math.hypot(q[1] - c[1], q[2] - c[2]) > (12 if ZONE == "canohes" else 0 if ZONE == "paires" else 600) for c in choix) or ZONE == "paires":
        choix.append(q)
    if len(choix) >= NB:
        break
FI = {r[0]: r[1:] for r in C.execute("SELECT id, sd, appareil, auteur, year(date) FROM read_parquet('travail/pano66.parquet') WHERE id IN (SELECT unnest(?))", [[c[0] for c in choix]]).fetchall()}
choix = sorted(choix, key=lambda c: c[0])[PART::PARTS]; dit(len(choix), "photos sur", len(Q), "utilisables")

MS = "nvidia/segformer-b2-finetuned-cityscapes-1024-1024"; PS, NS = AutoImageProcessor.from_pretrained(MS), SegformerForSemanticSegmentation.from_pretrained(MS).eval()
MG = "IDEA-Research/grounding-dino-tiny"; PG, NG = AutoProcessor.from_pretrained(MG), AutoModelForZeroShotObjectDetection.from_pretrained(MG).eval()
TEXTE = "window. door. garage door. balcony. shutters."
ROUTE, TROT, BAT, MUR, CLO, VEG, TER, CIEL = 0, 1, 2, 3, 4, 8, 9, 10


def lit(u):
    for k in range(6):
        time.sleep(0.5 if not k else 6 * 2 ** k)
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "mesure-batiments/1.0"}), timeout=90).read()
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError):
            if k == 5:
                raise


def segmente(im, l=1024):
    h = int(l * im.height / im.width / 32 + 0.5) * 32
    with torch.no_grad():
        o = NS(**PS(images=im, size={"height": h, "width": l}, return_tensors="pt")).logits
    return o.argmax(1)[0].numpy().astype(np.uint8)            # quart de la taille d'entrée : assez pour le recalage


def recale(img, c, seg, B, W, g, champ):
    p, zc, av, ap = _recale(img.shape, c[1], c[2], c[3], seg == BAT, np.isin(seg, (CIEL, ROUTE, TROT)), B, W, g, champ); return p, zc, c[3], av, ap


def ouvertures(im):
    e = PG(images=im, text=TEXTE, return_tensors="pt")
    with torch.no_grad():
        o = NG(**e)
    try:
        r = PG.post_process_grounded_object_detection(o, e.input_ids, threshold=0.22, text_threshold=0.18, target_sizes=[im.size[::-1]])[0]
    except TypeError:
        r = PG.post_process_grounded_object_detection(o, e.input_ids, box_threshold=0.22, text_threshold=0.18, target_sizes=[im.size[::-1]])[0]
    L = r.get("text_labels", r["labels"]); K = []
    for b, s, n in sorted(zip(r["boxes"].tolist(), r["scores"].tolist(), L), key=lambda v: -v[1]):
        a = (b[2] - b[0]) * (b[3] - b[1])
        if a > 0.7 * im.width * im.height:
            continue
        if a < 0.0004 * im.width * im.height or b[2] - b[0] < 0.3 * PPM or b[3] - b[1] < 0.3 * PPM or b[2] - b[0] > 4.5 * PPM and "balcon" not in n:
            continue
        if n.strip() == "window" and b[2] - b[0] > 1.8 * PPM and b[3] > im.height - 1.1 * PPM:
            n = "shop"                                         # large baie vitrée qui descend au trottoir

        def rec(k): i = max(0, min(b[2], k[0][2]) - max(b[0], k[0][0])) * max(0, min(b[3], k[0][3]) - max(b[1], k[0][1])); return i / max(1, min(a, (k[0][2] - k[0][0]) * (k[0][3] - k[0][1])))
        genre = "volet" if "shutter" in n else "vitrine" if n == "shop" else "garage" if "garage" in n else "balcon" if "balcony" in n else "porte" if "door" in n else "fenetre" if "window" in n else None
        if genre and not any(k[2] == genre and rec(k) > 0.6 or {k[2], genre} <= {"porte", "garage", "vitrine", "fenetre", "volet"} and rec(k) > 0.7 for k in K):
            K.append((b, s, genre))
    return K


def etages(F, ppm):
    """Nombre de niveaux d'après la hauteur des fenêtres : regroupe les centres à moins de 1,5 m."""
    y = sorted((b[1] + b[3]) / 2 / ppm for b, _, g in F if g != "balcon"); n, d = 0, -9
    for v in y:
        if v - d > 1.5:
            n += 1; d = v
    return n


R, VG, t0 = [], [], time.time(); PPM = 40
for k, c in enumerate(choix):
    url, app, aut, an = FI[c[0]]; t = time.time()
    try:
        im = Image.open(io.BytesIO(lit(url))).convert("RGB")
    except Exception as e:
        dit("photo absente", c[0], e); continue
    T["photo"] += time.time() - t; g, champ = optique(app, c[4], aut); c = list(c); c[3] = cap_centre(c[3] if c[3] == c[3] else 0, aut); A = np.asarray(im); t = time.time(); seg = segmente(im); T["segmentation"] += time.time() - t
    B, W = murs(GP, c[1], c[2]); s_ = cv2.resize(seg, (im.width // 4, im.height // 4), interpolation=cv2.INTER_NEAREST); pt = np.asarray(im.resize((im.width // 4, im.height // 4), Image.BOX)); bas = np.zeros(s_.shape, bool); bas[int(s_.shape[0] * 0.55):] = True
    ro = pt[(s_ == ROUTE) & bas]; gris = np.median(ro, 0) if len(ro) > 800 else None; clair = np.percentile(ro.mean(1), [10, 90]) if len(ro) > 800 else None
    if not W:
        continue
    if os.environ.get("CALE"):                                 # vérifie l'optique : même photo, plusieurs champs supposés, lequel s'accorde le mieux aux volumes
        dit(c[0][:8], g, " ".join(f"{gg}{a}:{recale(A, c, seg, B, W, gg, float(a))[4]:.3f}" for gg in ({"large", "droite"} if g != "tour" else {"tour"}) for a in os.environ["CALE"].split(",")), f"{time.time() - t:.0f} s"); continue
    t = time.time(); p, zc, c0, av, ap = recale(A, c, seg, B, W, g, champ); T["recalage"] += time.time() - t
    ph = Photo(A, c[1] + p[0], c[2] + p[1], zc + p[4], c0 + p[2], g, champ, p[3], p[5]); SG = np.repeat(cv2.resize(seg, (im.width, im.height), interpolation=cv2.INTER_NEAREST)[..., None], 3, 2); ps = Photo(SG, *ph.p, c0 + p[2], g, champ, p[3], p[5])
    M = rendu(ph, B, W, 512, 512 * im.height // im.width); nb = np.bincount(M.ravel(), minlength=len(W) + 1)[1:]; v = im.resize((512, 512 * im.height // im.width)); d = ImageDraw.Draw(v)
    M0 = rendu(Photo(A, c[1], c[2], zc, c0, g, champ, 6.0 if g == "large" else 0), B, W, 512, 512 * im.height // im.width)
    for q, col in ((M0, (255, 60, 60)), (M, (60, 255, 60))):
        cn, _ = cv2.findContours((q > 0).astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
        for z in cn:
            if len(z) > 2:
                d.line([tuple(map(int, u[0])) for u in z] + [tuple(map(int, z[0][0]))], fill=col, width=2)
    d.text((4, 4), f"{k} {c[0][:8]} {av:.2f}->{ap:.2f} {p[0]:.1f},{p[1]:.1f}m {p[2]:.0f},{p[3]:.0f},{p[5]:.0f}deg", fill="yellow", stroke_width=1, stroke_fill="black"); VG.append(v)
    for i in np.argsort(-nb)[:12 if CIBLES else 4]:
        kb, a, b = W[i]; L = float(np.hypot(*(b - a))); mi = (a + b) / 2 - ph.p[:2]; n = np.array([b[1] - a[1], a[0] - b[0]]) / L; dist = float(-(mi @ n)); inc = math.degrees(math.acos(min(1, max(0, dist / max(0.1, np.hypot(*mi))))))
        if CIBLES and B[kb]["cleabs"] not in CIBLES.get(c[0], ()) or nb[i] < 900 or L < 2.5 or dist < 1.5 or dist > 25 or inc > 68 or B[kb]["leger"] or B[kb]["aire"] < 25:
            continue
        L0 = min(L, 16.0); mid = min(max(0, float((ph.p[:2] - a) @ (b - a)) / L), L); s0 = min(max(0, mid - L0 / 2), L - L0); a2, b2 = a + (b - a) * s0 / L, a + (b - a) * (s0 + L0) / L
        z0, z1 = B[kb]["z"] - 0.3, min(B[kb]["zt"] + 0.6, B[kb]["z"] + 14); I, ok = ph.facade(a2, b2, z0, z1, PPM); Z, _ = ps.facade(a2, b2, z0, z1, PPM); Z = Z[..., 0]        # vu de la rue, la gauche est en a
        if ok.mean() < 0.6:
            continue
        bat = float((np.isin(Z, (BAT,)) & ok).mean()); gene = float((~np.isin(Z, (BAT, MUR, CLO, CIEL)) & ok).mean()); clot = float((np.isin(Z, (MUR, CLO)) & ok)[-int(1.6 * PPM):].mean()); J = Image.fromarray(I); t = time.time(); F = ouvertures(J) if bat > 0.35 else []; T["ouvertures"] += time.time() - t
        m = (Z == BAT) & ok; e = np.zeros(m.shape, bool)
        for (x0, y0, x1, y1), _, _ in F:
            e[max(0, int(y0) - 3):int(y1) + 3, max(0, int(x0) - 3):int(x1) + 3] = True
        px = I[m & ~e]; lab = np.median(rgb2lab(px[None, ::7])[0], 0) if len(px) > 4000 else None; vol = []
        for (x0, y0, x1, y1), _, ge in F:
            if ge == "volet" and x1 - x0 > 6 and y1 - y0 > 10:
                vol.append(np.median(I[int(y0):int(y1), int(x0):int(x1)].reshape(-1, 3), 0))
        r = dict(photo=c[0], k=k, cleabs=B[kb]["cleabs"], annee=an, dist=round(dist, 1), incidence=round(inc), longueur=round(L, 1), hauteur=round(B[kb]["zt"] - B[kb]["z"], 1), etages_bdtopo=B[kb]["etages"], usage=B[kb]["usage"], part_batiment=round(bat, 2), gene=round(gene, 2), muret_cloture=round(clot, 2), route_rgb=None if gris is None else [int(v) for v in gris], route_10_90=None if clair is None else [int(v) for v in clair], roulis=round(float(p[5]), 1),
                 mur_lab=None if lab is None else [round(float(x), 1) for x in lab], volets_rgb=None if not vol else [int(x) for x in np.median(vol, 0)], fenetres=sum(f[2] == "fenetre" for f in F), portes=sum(f[2] == "porte" for f in F), garages=sum(f[2] == "garage" for f in F), balcons=sum(f[2] == "balcon" for f in F), volets=len(vol), vitrines=sum(f[2] == "vitrine" for f in F),
                 niveaux=etages(F, PPM), ouvertures=[[ge, *[round(v / PPM, 2) for v in bx], round(s, 2)] for bx, s, ge in F], recalage=[round(float(x), 1) for x in p], accord=[round(av, 2), round(ap, 2)]); r["n"] = len(R); R.append(r)
        d = ImageDraw.Draw(J); CO = dict(fenetre="cyan", porte="yellow", garage="orange", balcon="magenta", volet="lime", vitrine="red")
        for bx, s, ge in F:
            d.rectangle(bx, outline=CO[ge], width=3)
        h = 300; J = J.resize((max(60, int(J.width * h / J.height)), h)); J = J.crop((0, 0, min(J.width, 470), h)); Y = Image.new("RGB", (475, h + 34), "black"); Y.paste(J, (0, 34)); d = ImageDraw.Draw(Y)
        d.text((3, 2), f"n{r['n']} photo {k} d{dist:.0f} i{inc:.0f} bat{bat:.2f} F{r['fenetres']} P{r['portes']} G{r['garages']} B{r['balcons']} V{r['volets']} Vi{r['vitrines']}", fill="white"); d.text((3, 16), f"niv {r['niveaux']} (bdt {r['etages_bdtopo']}, {r['hauteur']} m) mur/clot {clot:.2f}", fill="white")
        if lab is not None:
            d.rectangle([400, 2, 435, 32], fill=tuple(int(x * 255) for x in lab2rgb(lab[None, None])[0, 0]))
        if r["volets_rgb"]:
            d.rectangle([438, 2, 472, 32], fill=tuple(r["volets_rgb"]))
        r["_"] = Y
    dit(f"{k + 1}/{len(choix)} accord {av:.2f} -> {ap:.2f}, façades {len(R)}, {time.time() - t0:.0f} s")
V_ = [r.pop("_") for r in R]
for i in range(0, len(V_), 20):
    P = Image.new("RGB", (4 * 480, 5 * 338))
    for j, y in enumerate(V_[i:i + 20]):
        P.paste(y, (j % 4 * 480, j // 4 * 338))
    P.save(f"{S}/facades_{ZONE}_{PART}_{i // 20:02d}.jpg", quality=80)
for i in range(0, len(VG), 20):
    h = max(v.height for v in VG[i:i + 20]); P = Image.new("RGB", (4 * 516, 5 * (h + 4)))
    for j, y in enumerate(VG[i:i + 20]):
        P.paste(y, (j % 4 * 516, j // 4 * (h + 4)))
    P.save(f"{S}/recalage_{ZONE}_{PART}_{i // 20:02d}.jpg", quality=80)
N = max(1, len(VG)); json.dump(dict(photos=len(VG), facades=R, secondes_par_photo={a: round(b / N, 2) for a, b in T.items()}, total_s=round(time.time() - t0)), open(f"{S}/facades_{ZONE}_{PART}.json", "w"), ensure_ascii=False)
dit("secondes par photo", {a: round(b / N, 2) for a, b in T.items()}, "façades", len(R), "accord moyen avant, après", round(np.mean([r["accord"][0] for r in R]), 2), round(np.mean([r["accord"][1] for r in R]), 2))
