"""Face à face : la photo réelle et la capture du jeu, au même endroit, dans la même direction, avec le même champ. C'est la planche qui juge avant et après.

1. python face_a_face.py prepare <lieux.json> <dossier>
   télécharge les photos, les redresse en vue droite et écrit <dossier>/vues.txt : la liste à donner à essai.yml ;
2. gh workflow run essai.yml --ref <branche> -f url=<adresse du jeu, ou run_blocs=...> -f vues="$(cat <dossier>/vues.txt)"
   puis gh run download <numéro> -n captures -D <dossier>/jeu
3. python face_a_face.py planche <lieux.json> <dossier> <sortie.jpg> [dossier de captures d'une autre version]
   met côte à côte : photo réelle, jeu, et s'il est donné le jeu d'une autre version (avant, après) ;
4. python face_a_face.py note <lieux.json> <dossier> <sortie.json>      (torch et transformers : sur GitHub, voir note_face_a_face dans ce fichier)
   segmente les deux images avec le même modèle et note l'écart : parts de bâtiment, ciel, végétation, route, trottoir, mur et clôture, couleur des façades ;
5. python face_a_face.py voisins <lieux.json> <dossier> <sortie.json> <catalogue.parquet>      (duckdb)
   même liste avec, pour chaque lieu, la photo réelle d'à côté : notée contre la première, elle dit quelle note un jeu parfait obtiendrait (note_lot.sh fait tout) ;
6. python face_a_face.py poses <lieux.json> <dossier> <dossier du relevé>      après un nouveau relevé des façades : poses recalées sur toute la suite de photos.

lieux.json : liste de { "nom", "titre", "x", "y" (Lambert-93), "cap" (degrés, 0 = nord), et la source réelle :
  "panoramax": identifiant de la photo (x, y et cap lus dans le catalogue s'ils manquent), avec "appareil", "angle", "auteur", "sd" remplis par « choisit » ;
  "image": adresse d'une photo libre (Wikimedia Commons), avec "angle" ; "credit" obligatoire ;
  "ciel": largeur en mètres : photo aérienne IGN 20 cm vue d'en haut, nord en haut (toits, cours, parkings), sans photo de rue }
Facultatif : "tangage" (degrés), "champ" (champ horizontal de la vue droite, 80 par défaut), "oeil" (hauteur de l'objectif, 1.6), "territoire", "balance" (réglages de l'appareil à ôter avant de comparer les couleurs).
"cap_image" : cap réel du milieu de la photo, quand la photo a été recalée sur les bâtiments (couleurs_photos_b.py) : x, y, oeil, tangage et roulis sont alors ceux de la pose recalée, et les deux vues cadrent la même chose.
"hors_note" : raison pour laquelle un lieu n'est pas noté."""
import io, json, math, os, sys, time, urllib.error, urllib.parse, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
from photo_geometrie import Photo, cap_centre, optique  # noqa: E402

L, H = 960, 640                                                # taille des vues comparées
UA = {"User-Agent": "mesure-batiments/1.0"}


def lit(u):
    """Une requête à la fois, 0,7 s entre deux : les serveurs de photos refusent au-delà (réponse 429)."""
    for k in range(6):
        time.sleep(0.7 if not k else 8 * 2 ** k)
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90).read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 502, 503) or k == 5:
                raise


def panoramax(e):
    """Complète un lieu avec la fiche de la photo dans le catalogue."""
    if all(k in e for k in ("x", "y", "cap", "sd")):
        return e
    f = json.loads(lit("https://api.panoramax.xyz/api/search?ids=" + e["panoramax"]))["features"][0]; p = f["properties"]
    from pyproj import Transformer
    x, y = Transformer.from_crs(4326, 2154, always_xy=True).transform(*f["geometry"]["coordinates"]); o = p.get("pers:interior_orientation") or {}
    e.setdefault("x", round(x, 1)); e.setdefault("y", round(y, 1)); e.setdefault("cap", p.get("view:azimuth") or 0); e["cap_photo"] = p.get("view:azimuth") or 0
    e.update(appareil=o.get("camera_model"), angle=o.get("field_of_view"), auteur=f["providers"][0]["name"], sd=f["assets"]["sd"]["href"], date=p["datetime"][:10], licence=p["license"])
    e.setdefault("credit", f"{e['auteur']}, Panoramax, {p['license']}, {e['date']}")
    return e


def reel(e, dos):
    f = os.path.join(dos, "reel", e["nom"] + ".jpg")
    if os.path.exists(f):
        return
    c = e.get("champ", 80)
    if "ciel" in e:
        w = e["ciel"]; h = w * H / L
        p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS="HR.ORTHOIMAGERY.ORTHOPHOTOS", STYLES="", CRS="EPSG:2154", BBOX=f"{e['x'] - w / 2},{e['y'] - h / 2},{e['x'] + w / 2},{e['y'] + h / 2}", WIDTH=L, HEIGHT=H, FORMAT="image/jpeg")
        im = Image.open(io.BytesIO(lit("https://data.geopf.fr/wms-r?" + urllib.parse.urlencode(p)))).convert("RGB"); e.setdefault("credit", "IGN, BD ORTHO")
    else:
        b = Image.open(io.BytesIO(lit(e["sd"] if "panoramax" in e else e["image"]))).convert("RGB")
        g, a = optique(e.get("appareil"), e.get("angle"), e.get("auteur"))
        ph = Photo(np.asarray(b), 0, 0, 0, e["cap_image"] if "cap_image" in e else cap_centre(e.get("cap_photo", e["cap"]), e.get("auteur")), g, a, e.get("tangage", 0), e.get("roulis", 0))
        im = Image.fromarray(ph.droite(e["cap"], c, L, H)[0])
    im.save(f, quality=90)


def voisins(E, catalogue, sortie):
    """Pour chaque lieu Panoramax, la photo réelle la plus proche (1 à 8 m, même direction) : comparée à la première, elle donne la note la plus basse qu'un jeu parfait pourrait espérer."""
    import duckdb
    from pyproj import Transformer
    C = duckdb.connect(); S = []; T = Transformer.from_crs(4326, 2154, always_xy=True)
    for e in E:
        if "panoramax" not in e:
            continue
        lon, lat = Transformer.from_crs(2154, 4326, always_xy=True).transform(e["x"], e["y"])
        Q = C.execute("SELECT id, lon, lat, cap, sd, auteur, appareil, angle FROM read_parquet(?) WHERE abs(lon - ?) < 2e-4 AND abs(lat - ?) < 2e-4 AND id <> ?", [catalogue, lon, lat, e["panoramax"]]).fetchall(); m = []
        for i, lo, la, cap, sd, au, ap, an in Q:
            x, y = T.transform(lo, la); d = math.hypot(x - e["x"], y - e["y"])
            if 1 <= d <= 8 and cap is not None and (abs((cap - e["cap_photo"] + 180) % 360 - 180) < 12 or an == 360):
                m.append((d, dict(e, panoramax=i, x=round(x, 1), y=round(y, 1), cap_photo=cap, sd=sd, auteur=au, appareil=ap, angle=an)))
        if m:
            m.sort(key=lambda q: q[0]); S.append(m[0][1]); print(e["nom"], "voisine à", round(m[0][0], 1), "m")
    json.dump(S, open(sortie, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


def vue(e):
    """Argument de captures.mjs. Champ vertical de la caméra du jeu déduit du champ horizontal voulu."""
    if "ciel" in e:
        z = 130; h = e["ciel"] * H / L; return f"{e['nom']}:{e['x']}:{e['y']}:1.5708:oeil{z}_-89.9,champ{2 * math.degrees(math.atan(h / 2 / z)):.2f},ec{L}_{H},q3"
    v = 2 * math.degrees(math.atan(math.tan(math.radians(e.get("champ", 80)) / 2) * H / L)); a = math.radians(90 - e["cap"])
    return f"{e['nom']}:{e['x']}:{e['y']}:{math.atan2(math.sin(a), math.cos(a)):.4f}:oeil{e.get('oeil', 1.6)}_0,champ{v:.2f},ec{L}_{H},q3"


def poses(E, dossiers, dos):
    """Remplace la pose de chaque lieu par celle que donne toute la suite de photos (facades_*.jsonl de couleurs_photos_b.py). Rend les lieux dont la pose est encore incertaine de plus de deux mètres."""
    import glob
    from photo_recalage import murs
    D = {}
    for f in glob.glob(os.path.join(dossiers, "**", "facades_*.jsonl"), recursive=True):
        for l in open(f, encoding="utf-8"):
            r = json.loads(l); D[r["photo"]] = r
    for e in E:
        r = D.get(e.get("panoramax"))
        if not r or "pose" not in r or r.get("recouvre", 0) < 0.33:
            print(e["nom"], "pose gardée", r and r.get("echec")); continue
        p = r["pose"]; x, y = r["x"] + p[0], r["y"] + p[1]; B, _ = murs("wfs", x, y, 70); sol = min(B, key=lambda b: math.hypot(b["x"] - x, b["y"] - y))["z"] if B else r["zc"] - 1.6
        print(e["nom"], "déplacée de", round(math.hypot(x - e["x"], y - e["y"]), 1), "m, flou", r["flou"], "m, recouvrement", r["recouvre"]); e.update(x=round(x, 1), y=round(y, 1), cap_image=round((r["cap0"] + p[2]) % 360, 1), tangage=p[3], roulis=p[5], oeil=round(min(3.2, max(1.2, r["zc"] + p[4] - sol)), 1), flou=r["flou"], recouvre=r["recouvre"])
        if r["genre"] != "tour":
            e["cap"] = round(e["cap_image"])


def police(t):
    for f in ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",):
        if os.path.exists(f):
            return ImageFont.truetype(f, t)
    return ImageFont.load_default()


def planche(E, dos, sortie, autre=None, col=2, l=600):
    """col lieux par ligne ; pour chacun : réel, jeu (et jeu d'une autre version)."""
    n = 3 if autre else 2; h = l * H // L; t = 26; F = police(15); W = Image.new("RGB", (col * (n * l + 14), math.ceil(len(E) / col) * (h + t + 8)), "white"); d = ImageDraw.Draw(W)
    for k, e in enumerate(E):
        x, y = (k % col) * (n * l + 14), (k // col) * (h + t + 8); d.text((x + 4, y + 4), f"{k + 1}. {e.get('titre', e['nom'])}   [{e.get('credit', '')}]", fill="black", font=F)
        for j, f in enumerate([os.path.join(dos, "reel", e["nom"] + ".jpg"), os.path.join(dos, "jeu", e["nom"] + ".png")] + ([os.path.join(autre, e["nom"] + ".png")] if autre else [])):
            if os.path.exists(f):
                W.paste(Image.open(f).convert("RGB").resize((l, h), Image.LANCZOS), (x + j * l + j * 2, y + t))
            else:
                d.text((x + j * l + 20, y + t + 40), "capture absente", fill="red", font=F)
    W.save(sortie, quality=86)


# ---------- note automatique ----------
def ab80(c):
    """Teinte à clarté égale : a et b ramenés à L = 80 (multiplier la lumière d'une surface multiplie L + 16, a et b par le même facteur)."""
    return np.array(c[1:3]) * 96 / (c[0] + 16)


def vraie(c, e):
    """Couleur lue sur la photo, réglages de l'appareil ôtés (« balance » du lieu, calculée par departement/couleurs_murs.py). Même clarté."""
    if "balance" not in e:
        return c
    sys.path.append(os.path.join(ICI, "..", "..", "departement")); from couleurs_murs import chroma, teinte
    return teinte(chroma(np.array(c, float)) + e["balance"], c[0]).tolist()


def batiments(e, a, b, ma, mb):
    """Teinte du mur de chaque bâtiment vu dans les deux images (même pose, mêmes volumes BD TOPO) : [[identifiant, Lab photo, Lab jeu, écart de teinte à clarté égale], ...]."""
    from couleurs_photos_b import dominante
    from photo_recalage import murs, rendu
    B, W = murs("wfs", e["x"], e["y"], 60); sol = min(B, key=lambda q: math.hypot(q["x"] - e["x"], q["y"] - e["y"]))["z"] if B else 0; R = []
    if not W:
        return R
    Z = rendu(Photo(np.zeros((H, L, 3), np.uint8), e["x"], e["y"], sol + e.get("oeil", 1.6), e["cap"], "droite", e.get("champ", 80)), B, W, L, H)
    for k in {W[i - 1][0] for i in np.unique(Z) if i}:
        m = np.isin(Z, [i + 1 for i, w in enumerate(W) if w[0] == k]); p, q = m & ma, m & mb
        if min(p.sum(), q.sum()) < 1500 or min(p.sum(), q.sum()) < 0.3 * m.sum():
            continue
        u, v = dominante(a[p], 1), dominante(b[q], 1)
        if u and v:
            w = vraie(u[0][:3], e); R.append([B[k]["cleabs"], [round(q, 1) for q in w], v[0][:3], round(float(np.hypot(*(ab80(w) - ab80(v[0])))), 1)])
    return R


GROUPES = {"bati": ("building",), "mur_cloture": ("wall", "fence", "guard rail"), "vegetation": ("vegetation",), "terrain": ("terrain",), "route": ("road",), "trottoir": ("sidewalk",), "ciel": ("sky",)}


def lus():
    """Bâtiments du relevé lus sur d'autres photos que celles du juge : {numéro}."""
    import csv, gzip
    d = os.path.join(ICI, "..", "..", "departement", "releves"); lit_ = lambda n: list(csv.DictReader(gzip.open(os.path.join(d, n + ".csv.gz"), "rt", encoding="utf-8"), delimiter=";")); P = lit_("teintes_photos")
    return {f["cle"] for f in lit_("teintes_facades") if P[int(f["photo"])].get("juge") != "1"}


def note(E, dos, sortie, jeu="jeu"):
    """Même modèle de segmentation sur la photo et sur la capture : écart des parts de l'image (0 = identiques, 100 = rien en commun) et écart de couleur des façades (delta E)."""
    import torch
    from skimage.color import rgb2lab
    from transformers import AutoImageProcessor, SegformerForSemanticSegmentation
    M = "nvidia/segformer-b2-finetuned-cityscapes-1024-1024"; P = AutoImageProcessor.from_pretrained(M); N = SegformerForSemanticSegmentation.from_pretrained(M).eval(); noms = N.config.id2label
    ids = {g: [i for i, n in noms.items() if n in v] for g, v in GROUPES.items()}

    def voit(f):
        im = Image.open(f).convert("RGB").resize((L, H))
        with torch.no_grad():
            o = N(**P(images=im, size={"height": 640, "width": 960}, return_tensors="pt")).logits
        c = torch.nn.functional.interpolate(o, size=(H, L), mode="bilinear").argmax(1)[0].numpy(); a = np.asarray(im); m = np.isin(c, ids["bati"]); lab = rgb2lab(a[m][None])[0] if m.sum() > 3000 else None
        mob = ~np.isin(c, sum(ids.values(), []))                  # voitures, piétons, poteaux : hors de la comparaison
        return {g: float(np.isin(c, i).sum() / max(1, (~mob).sum())) for g, i in ids.items()}, None if lab is None else np.median(lab, 0).tolist(), a, m
    R = []
    for e in E:
        if "ciel" in e or "hors_note" in e:                      # vues du dessus : pas une scène de rue ; hors_note : cadrage pas assez sûr
            continue
        f = next((g for g in (os.path.join(dos, jeu, e["nom"] + s) for s in (".png", ".jpg")) if os.path.exists(g)), None)
        if not f:
            continue
        (a, ca, ia, ma), (b, cb, ib, mb) = voit(os.path.join(dos, "reel", e["nom"] + ".jpg")), voit(f)
        r = dict(nom=e["nom"], ecart=round(50 * sum(abs(a[g] - b[g]) for g in a), 1), reel={g: round(v * 100, 1) for g, v in a.items()}, jeu={g: round(v * 100, 1) for g, v in b.items()})
        if ca and cb:
            ca = vraie(ca, e)
            r["delta_e_facade"] = round(math.dist(ca, cb), 1); r["lab_reel"] = [round(v) for v in ca]; r["lab_jeu"] = [round(v) for v in cb]; r["teinte_facade"] = round(float(np.hypot(*(ab80(ca) - ab80(cb)))), 1)
        if "territoire" in e:
            r["territoire"] = e["territoire"]
        if "cap_image" in e or "balance" in e:
            try:
                r["batiments"] = batiments(e, ia, ib, ma, mb)
            except Exception as x:
                print("bâtiments :", e["nom"], x)
        R.append(r); print(json.dumps(r, ensure_ascii=False), flush=True)
    S = dict(lieux=len(R), ecart_moyen=round(float(np.mean([r["ecart"] for r in R])), 1), delta_e_median=round(float(np.median([r["delta_e_facade"] for r in R if "delta_e_facade" in r])), 1),
             **{f"{g}_reel_jeu": [round(float(np.mean([r["reel"][g] for r in R])), 1), round(float(np.mean([r["jeu"][g] for r in R])), 1)] for g in GROUPES})
    med = lambda v: round(float(np.median(v)), 1) if len(v) else None; S["teinte_mediane"] = med([r["teinte_facade"] for r in R if "teinte_facade" in r]); T = [(r.get("territoire"), q[3]) for r in R for q in r.get("batiments", [])]; S["batiments_compares"] = len(T); S["teinte_par_batiment"] = med([q for _, q in T])
    # bâtiments que le relevé a lus sur une autre photo, et bâtiments qu'il n'a jamais lus : les seconds disent ce que vaut le jeu là où personne n'est passé
    vu = lus(); num = lambda c: "".join(q for q in c if q.isdigit()); Q = [q for r in R for q in r.get("batiments", [])]; S["lus_ailleurs"], S["jamais_lus"] = ([len(v), med([q[3] for q in v])] for v in ([q for q in Q if num(q[0]) in vu], [q for q in Q if num(q[0]) not in vu]))
    # clarté : entre deux maisons de la même photo, le jeu montre-t-il la même différence ?
    D = [((p[1][0] - q[1][0]) , (p[2][0] - q[2][0])) for r in R for i, p in enumerate(r.get("batiments", [])) for q in r["batiments"][:i]]; S["clarte_entre_maisons"] = [len(D), med([abs(a - b) for a, b in D]), round(float(np.corrcoef(np.array(D).T)[0, 1]), 2) if len(D) > 5 else None]
    S["par_territoire"] = {t: dict(lieux=sum(r.get("territoire") == t for r in R), ecart=round(float(np.mean([r["ecart"] for r in R if r.get("territoire") == t])), 1), teinte_facade=med([r["teinte_facade"] for r in R if r.get("territoire") == t and "teinte_facade" in r]), batiments=sum(u == t for u, _ in T), teinte_par_batiment=med([q for u, q in T if u == t])) for t in dict.fromkeys(r.get("territoire") for r in R) if t}
    json.dump(dict(resume=S, lieux=R), open(sortie, "w"), ensure_ascii=False, indent=1); print(json.dumps(S, ensure_ascii=False))


if __name__ == "__main__":
    quoi, fl, dos = sys.argv[1:4]; E = json.load(open(fl, encoding="utf-8")); os.makedirs(os.path.join(dos, "reel"), exist_ok=True)
    if quoi == "prepare":
        for e in E:
            if "panoramax" in e:
                panoramax(e)
            reel(e, dos); print(e["nom"], e.get("credit"))
        json.dump(E, open(fl, "w", encoding="utf-8"), ensure_ascii=False, indent=1); open(os.path.join(dos, "vues.txt"), "w").write(" ".join(vue(e) for e in E))
    elif quoi == "planche":
        planche(E, dos, sys.argv[4], sys.argv[5] if len(sys.argv) > 5 else None)
    elif quoi == "voisins":
        voisins(E, sys.argv[5], sys.argv[4])
    elif quoi == "poses":
        poses(E, sys.argv[4], dos); json.dump(E, open(fl, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    elif quoi == "note":
        note(E, dos, sys.argv[4], sys.argv[5] if len(sys.argv) > 5 else "jeu")
