"""Relevé des teintes de façade sur les photos de rue Panoramax, pour tout le département. À lancer sur GitHub par couleurs_lot.sh.
Usage : python couleurs_photos.py <sortie> <vues.parquet> <pano66.parquet> <BD TOPO .gpkg> <part/parts> [fichier des photos déjà faites]
1. choix des photos (le même sur toutes les machines) : voir dans chaque territoire le plus de bâtiments différents, puis revoir des bâtiments avec un autre appareil (biais) ;
2. un seul téléchargement à la fois par machine, quatre calculs en parallèle ;
3. pour chaque photo : classes (UperNet ConvNeXt tiny, ADE20K, licence MIT), recalage sur la BD TOPO, façades redressées, teinte dominante du mur, du pied de mur et de la chaussée ;
4. facades_<part>.jsonl : une ligne par photo et ses façades ; vues/<photo>_<n>.jpg : façade redressée à 30 pixels par mètre, pour compter les volets à l'oeil. Aucune photo n'est gardée au-delà de l'essai.
La teinte lue est brute : la correction de l'appareil et de la lumière est faite ensuite par v2/departement/couleurs_murs.py."""
import collections, hashlib, io, json, math, multiprocessing as mp, os, sys, time, urllib.error, urllib.request
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
PPM = 30
QUOTA = dict(plaine=950, perpignan=720, balneaire=600, vallespir=720, conflent=720, fenouilledes_agly=720, aspres_alberes=720, cerdagne_capcir=400, cote_vermeille=400)
REVOIR = 90                                                    # photos par territoire pour revoir des bâtiments avec un autre appareil
UA = {"User-Agent": "mesure-batiments/1.0"}


def dessein(vues, pano, gpkg):
    """Liste des photos : [id, x, y, cap, angle, appareil, auteur, date, adresse, territoire]."""
    import duckdb, shapely
    ter = {c: t for t, L in json.load(open(os.path.join(ICI, "..", "..", "departement", "territoires_communes.json"))).items() if t[0] != "_" for c in L}
    if gpkg == "wfs":                                          # essai court sans la BD TOPO entière : contours des communes en GeoJSON
        G = json.load(open(os.environ["COMMUNES"]))["features"]; g = [shapely.geometry.shape(f["geometry"]) for f in G]; insee = [f["properties"]["code_insee"] for f in G]
    else:
        import pyogrio
        m, _, g, v = pyogrio.raw.read(gpkg, layer="commune", columns=["code_insee"]); g = shapely.force_2d(shapely.from_wkb(g)); insee = [str(c) for c in v[0]]
    T = shapely.STRtree(g)
    C = duckdb.connect(); C.execute("SET memory_limit='600MB'; SET threads=2")
    R = C.execute(f"""SELECT v.cleabs, v.photo, v.x, v.y, v.dist, v.incidence, v.largeur, p.auteur, p.appareil FROM read_parquet('{vues}') v JOIN read_parquet('{pano}') p ON p.id = v.photo
      WHERE v.dist BETWEEN 3.5 AND 20 AND v.incidence < 58 AND v.largeur >= 12 AND v.hauteur >= 2.8 ORDER BY v.cleabs, v.photo""").fetchall()
    B = {r[0]: r for r in R}; ids = list(B); i, j = T.query(shapely.points([B[k][2] for k in ids], [B[k][3] for k in ids]), predicate="intersects"); ou = {ids[a]: ter.get(insee[b]) for a, b in zip(i, j)}
    app = {r[1]: (r[7], r[8]) for r in R}; ph = collections.defaultdict(set)
    for r in R:
        if ou.get(r[0]):
            ph[r[1]].add(r[0])
    h = lambda s: hashlib.md5(s.encode()).hexdigest(); garde = {}
    for t in QUOTA:
        P = {p: s2 for p, s in ph.items() if (s2 := {b for b in s if ou[b] == t})}; vu, par = set(), collections.defaultdict(set)
        import heapq
        tas = [(-len(s), h(p), p) for p, s in P.items()]; heapq.heapify(tas); n = 0
        while tas and n < QUOTA[t]:                            # le plus de bâtiments nouveaux d'abord
            k, e, p = heapq.heappop(tas); neuf = len(P[p] - vu)
            if not neuf:
                continue
            if neuf < -k:
                heapq.heappush(tas, (-neuf, e, p)); continue
            garde[p] = t; vu |= P[p]; n += 1
            for b in P[p]:
                par[b].add(app[p])
        for p in sorted((p for p in P if p not in garde), key=lambda p: (-sum(1 for b in P[p] if par[b] and app[p] not in par[b]), h(p)))[:REVOIR]:
            if any(par[b] and app[p] not in par[b] for b in P[p]):
                garde[p] = t
    F = {r[0]: r for r in C.execute(f"SELECT id, lon, lat, cap, angle, appareil, auteur, strftime(date, '%Y-%m-%dT%H:%M:%S'), sd FROM read_parquet('{pano}') WHERE id IN (SELECT unnest(?))", [list(garde)]).fetchall()}
    from pyproj import Transformer
    X = Transformer.from_crs(4326, 2154, always_xy=True)
    return [[p, *map(lambda q: round(q, 2), X.transform(F[p][1], F[p][2])), *F[p][3:], garde[p]] for p in sorted(garde, key=h)]


def lit(u):
    for k in range(6):
        time.sleep(0.25 if not k else 6 * 2 ** k)
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90).read()
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if getattr(e, "code", 0) in (403, 404, 410) or k == 5:
                return None


# ---------- lecture d'une teinte ----------
def dominante(px, n=3):
    """Teintes dominantes d'un nuage de pixels sRGB (n, 3) : [[L, a, b, part, écart-type de L], ...]. Le mur est un paquet serré, les fenêtres, volets et ombres en font d'autres."""
    from scipy.ndimage import gaussian_filter
    from skimage.color import rgb2lab
    if len(px) < 250:
        return []
    px = px[:: max(1, len(px) // 12000)]; brule = (px.max(1) >= 252); L = rgb2lab(px[None].astype(np.uint8))[0].astype(np.float32)[~brule]; N = len(px)
    if len(L) < 200:
        return []
    q = np.stack([(L[:, 0] / 3).clip(0, 33), ((L[:, 1] + 40) / 2).clip(0, 39), ((L[:, 2] + 40) / 2).clip(0, 47)], 1).astype(int); R, reste = [], np.ones(len(L), bool)
    for _ in range(n):
        if reste.sum() < 0.06 * N or reste.sum() < 120:
            break
        H = gaussian_filter(np.bincount(np.ravel_multi_index(q[reste].T, (34, 40, 48)), minlength=34 * 40 * 48).reshape(34, 40, 48).astype(np.float32), (1.6, 1.0, 1.0)); c = np.array(np.unravel_index(H.argmax(), H.shape)) * [3, 2, 2] + [1.5, -39, -39.0]; L_ = L[reste]
        for _ in range(4):
            d = ((L_ - c) / [9, 5, 5.5]) ** 2; k = d.sum(1) < 1
            if k.sum() < 30:
                break
            c = L_[k].mean(0)
        if k.sum() < 30:
            break
        R.append([*(round(float(v), 1) for v in c), round(float(k.sum() / N), 3), round(float(L_[k][:, 0].std()), 1)]); i = np.nonzero(reste)[0]; reste[i[((L_ - c) / [12, 6.5, 7]) .__pow__(2).sum(1) < 1]] = False
    return R


def grain(I, m):
    """Rugosité vue : écart de clarté entre le pixel et sa moyenne à 20 cm (galets, moellons et brique ressortent, l'enduit non)."""
    import cv2
    g = cv2.cvtColor(I, cv2.COLOR_RGB2LAB)[..., 0].astype(np.float32) * 100 / 255; d = np.abs(cv2.GaussianBlur(g, (0, 0), 0.8) - cv2.GaussianBlur(g, (0, 0), 0.10 * PPM + 1.5))[m]
    return round(float(np.median(d)), 2) if len(d) > 400 else None


# ---------- un ouvrier ----------
def ouvrier(entree, sortie, gpkg, S):
    import cv2
    from PIL import Image
    from photo_classes import Classes
    from photo_geometrie import Photo, cap_centre, optique
    from photo_recalage import affine, murs, recale, rendu
    cv2.setNumThreads(1); modele = os.environ.get("MODELE", "upernet"); C = Classes(modele); vu = C.masque
    if not C.onnx:
        C.torch.set_num_threads(1)
    while (e := entree.get()) is not None:
        fiche, octets = e; pid, x, y, cap, angle, app, aut, date, _, ter = fiche; t = time.time(); R = dict(photo=pid, x=x, y=y, territoire=ter, appareil=app, auteur=aut, date=date, facades=[])
        try:
            im = Image.open(io.BytesIO(octets)).convert("RGB"); A = np.asarray(im); g, champ = optique(app, angle, aut); cap = cap_centre(cap if cap is not None and cap == cap else 0, aut)
            seg = C(im, g == "tour"); h, l = (2 * v for v in seg.shape); R["t_seg"] = round(time.time() - t, 1); B, W = murs(gpkg, x, y)
            if not W:
                raise ValueError("aucun mur")
            p, zc, av, ap = recale(A.shape, x, y, cap, vu(seg, "bati", "mur"), vu(seg, "ciel", "sol"), B, W, g, champ)
            if not os.environ.get("SANS_AFFINE"):
                p, ap, R["couleurs"] = affine(A, x, y, cap, fiche[3] or 0, p, zc, vu(seg, "bati", "mur"), vu(seg, "ciel", "sol"), B, W, g, champ, app)
            R.update(accord=[round(av, 2), round(ap, 2)], pose=[round(float(v), 1) for v in p], t_cale=round(time.time() - t, 1))
            pt = np.asarray(im.resize((l // 2, h // 2), Image.BOX)); bas = np.zeros(seg.shape, bool); bas[int(seg.shape[0] * 0.52):] = True
            if g == "tour":
                bas[int(seg.shape[0] * 0.80):] = False         # toit de la voiture
            R["route"], R["trottoir"] = dominante(pt[vu(seg, "route") & bas]), dominante(pt[vu(seg, "trottoir") & bas], 2)
            if ap < 0.35:
                raise ValueError("recalage douteux")
            P = (x + p[0], y + p[1], zc + p[4], cap + p[2], g, champ, p[3], p[5]); ph = Photo(A, *P); ps = Photo(np.stack([cv2.resize(vu(seg, c).astype(np.uint8) * 255, (im.width, im.height), interpolation=cv2.INTER_LINEAR) for c in ("bati", "mur", "cloture")], -1), *P)
            Z_ = rendu(ph, B, W, 512, 512 * im.height // im.width); nb = np.bincount(Z_.ravel(), minlength=len(W) + 1)[1:]; n = 0
            for i in np.argsort(-nb)[:16]:
                kb, a, b = W[i]; q = B[kb]; Lg = float(np.hypot(*(b - a)))
                if nb[i] < 500 or Lg < 2.5 or q["leger"] or q["aire"] < 25 or n >= (10 if g == "tour" else 5):
                    continue
                mi = (a + b) / 2 - ph.p[:2]; nn = np.array([b[1] - a[1], a[0] - b[0]]) / Lg; dist = float(-(mi @ nn)); s = min(max(0, float((ph.p[:2] - a) @ (b - a)) / Lg), Lg); pr = a + (b - a) * s / Lg - ph.p[:2]; dm = float(np.hypot(*pr))
                if dist < 1.5 or dm > 24 or dist / max(dm, 0.1) < 0.35 and dist < 4:
                    continue
                inc = math.degrees(math.acos(min(1, dist / max(0.1, float(np.hypot(*mi))))))
                L0 = min(Lg, 14.0); s0 = min(max(0, s - L0 / 2), Lg - L0); a2, b2 = a + (b - a) * s0 / Lg, a + (b - a) * (s0 + L0) / Lg; z0, z1 = q["z"] - 0.2, min(q["zt"] + 0.3, q["z"] + 12)
                I, ok = ph.facade(a2, b2, z0, z1, PPM); Z, _ = ps.facade(a2, b2, z0, z1, PPM); mb, mu, cl = (Z[..., c] > 127 for c in range(3)); ht = np.linspace(z1 - z0, 0, I.shape[0])[:, None] * np.ones((1, I.shape[1])) - 0.2
                # devant ce mur, un bâtiment plus proche ? on ne garde que la partie que le rendu donne à cette façade
                D = np.zeros((*I.shape[:2], 3)); u = (np.arange(I.shape[1]) + .5) / I.shape[1]; D[..., :2] = a2 + (b2 - a2) * u[None, :, None] - ph.p[:2]; D[..., 2] = z0 + ht + 0.2 - ph.p[2]; cx, cy, _ = ph.pixel(D[::8, ::8]); m0 = Z_[np.clip(cy * Z_.shape[0] / im.height, 0, Z_.shape[0] - 1).astype(int), np.clip(np.mod(cx, im.width) * 512 / im.width, 0, 511).astype(int)] == i + 1
                ok &= cv2.resize(m0.astype(np.uint8), (I.shape[1], I.shape[0]), interpolation=cv2.INTER_NEAREST) > 0; mm = ok & (mb | mu & (ht > 2.2)); part = float(mm.mean())
                if part < 0.22 or mm.sum() < 1500:
                    continue
                haut = mm & (ht > 0.9) & (ht < z1 - z0 - 0.8); pied = mm & mb & (ht > 0.05) & (ht < 0.7); T = dominante(I[haut])
                if not T:
                    continue
                f = dict(n=n, cleabs=q["cleabs"], cx=round(q["x"], 1), cy=round(q["y"], 1), fx=round(float(a2[0] + b2[0]) / 2, 1), fy=round(float(a2[1] + b2[1]) / 2, 1), cap_mur=round(math.degrees(math.atan2(nn[0], nn[1])) % 360, 1), dist=round(dm, 1), incidence=round(inc), longueur=round(Lg, 1), hauteur=round(q["zt"] - q["z"], 1), part=round(part, 2), pixels=int(nb[i]), teintes=T, pied=dominante(I[pied], 2), grain=grain(I, haut),
                         brule=round(float((I[haut].max(1) >= 252).mean()), 2), clot=round(float(((cl | mu) & ok & (ht < 1.8)).sum() / max(1, (ok & (ht < 1.8)).sum())), 2), aire=round(q["aire"]), h=q["h"], etages=q["etages"], usage=q["usage"], nature=q["nature"], logements=q["logements"], murs=q["murs"], annee=q["annee"], z=round(q["z"]))
                R["facades"].append(f); Image.fromarray(I).save(f"{S}/vues/{pid}_{n}.jpg", quality=82); n += 1
        except Exception as ex:
            R["echec"] = f"{type(ex).__name__} {ex}"[:120]
        R["t"] = round(time.time() - t, 1); sortie.put(R)
    sortie.put(None)


if __name__ == "__main__":
    S, vues, pano, gpkg = sys.argv[1:5]; k, n = map(int, sys.argv[5].split("/")); os.makedirs(f"{S}/vues", exist_ok=True); deja = set(open(sys.argv[6]).read().split()) if len(sys.argv) > 6 else set(); t0 = time.time(); limite = float(os.environ.get("MINUTES", 300)) * 60
    cache = os.environ.get("DESSEIN", ""); L = json.load(open(cache)) if os.path.exists(cache) else dessein(vues, pano, gpkg)
    if cache and not os.path.exists(cache):
        json.dump(L, open(cache, "w")); sys.exit("liste écrite")
    print(len(L), "photos au total", dict(collections.Counter(q[9] for q in L)), flush=True); json.dump([[q[0], q[9]] for q in L], open(f"{S}/choix.json", "w")) if k == 0 else None
    if os.environ.get("SEULES"):                               # essai sur une liste de photos (couleurs_paires.txt : bâtiments vus par deux appareils ou deux jours différents)
        veut = set(open(os.environ["SEULES"]).read().split()); L = [q for q in L if q[0] in veut]
    L = [q for q in L[k::n][int(os.environ.get("SAUTE", 0)):] if q[0] not in deja][:int(os.environ.get("MAX", 10 ** 6))]; print(len(L), "pour cette machine", flush=True)
    c = mp.get_context("spawn"); NW = int(os.environ.get("OUVRIERS", 4)); E, F = c.Queue(NW * 2), c.Queue(); W = [c.Process(target=ouvrier, args=(E, F, gpkg, S)) for _ in range(NW)]; [w.start() for w in W]
    import threading
    perdues = []

    def fournit():
        for q in L:
            if time.time() - t0 > limite:
                break
            b = lit(q[8]); E.put((q, b)) if b else perdues.append(q[0])
        for _ in W:
            E.put(None)
    threading.Thread(target=fournit, daemon=True).start(); fin = fait = nf = 0
    with open(f"{S}/facades_{k}.jsonl", "w") as o:
        while fin < NW:
            r = F.get()
            if r is None:
                fin += 1; continue
            o.write(json.dumps(r, ensure_ascii=False) + "\n"); o.flush(); fait += 1; nf += len(r["facades"])
            if fait % 25 == 0:
                print(f"{fait}/{len(L)} photos, {nf} façades, {time.time() - t0:.0f} s, {(time.time() - t0) / fait:.1f} s par photo, dernière : seg {r.get('t_seg')} calage {r.get('t_cale')} tout {r['t']}, perdues {len(perdues)}", flush=True)
    print("fini", fait, "photos,", nf, "façades,", len(perdues), "photos non servies,", round(time.time() - t0), "s")
