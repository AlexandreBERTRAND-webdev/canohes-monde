"""Relevé des teintes de façade sur les photos de rue Panoramax, première étape : photos, classes et cartes de position. À lancer sur GitHub par couleurs_lot.sh ; la suite est dans couleurs_photos_b.py.
Usage : python couleurs_photos_a.py <sortie> <vues.parquet> <pano66.parquet> <BD TOPO .gpkg> <part/parts>
1. choix des photos (le même sur toutes les machines) : celles du relevé précédent (releves/teintes_photos.csv.gz), puis, territoire par territoire, celles qui montrent le plus de bâtiments jamais lus.
   Les photos du juge (face_a_face_lieux.json) et leurs voisines de la même suite sont ajoutées à la fin, pour connaître leur position ; elles sont marquées dans le relevé et le jeu qui passe
   devant le juge est calculé sans elles (HORS=juge dans couleurs_murs.py) ;
2. une prise de vue (suite) reste entière sur une machine ; un seul téléchargement à la fois par machine, quatre calculs en parallèle ;
3. pour chaque photo : classes (photo_classes.py), puis note de recouvrement entre les bâtiments de la BD TOPO et l'image pour 81 positions autour du GPS (2 m, jusqu'à 8 m), avec la distance de chaque position à la rue.
   Une photo seule se trompe souvent de maison dans une rue de façades accolées (GPS à 3 ou 5 m) : c'est la suite des photos qui dit où est la voiture (couleurs_photos_b.py).
Sorties : ph/<photo>.jpg (jetées à la fin du relevé), cl/<photo>.png (classes), cartes_<part>.jsonl (fiche et note des positions)."""
import collections, gzip, csv, hashlib, io, json, math, multiprocessing as mp, os, sys, threading, time, urllib.error, urllib.request
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI); V2 = os.path.join(ICI, "..", "..")
SUPPLEMENT = dict(plaine=900, perpignan=450, balneaire=350, vallespir=250, conflent=350, fenouilledes_agly=350, aspres_alberes=300, cerdagne_capcir=250, cote_vermeille=300)
CODES = ("autre", "bati", "mur", "ciel", "cloture", "route", "trottoir", "sol")
UA = {"User-Agent": "mesure-batiments/1.0"}


def dessein(vues, pano, gpkg):
    import duckdb, pyogrio, shapely, heapq
    from pyproj import Transformer
    ter = {c: t for t, L in json.load(open(os.path.join(V2, "departement", "territoires_communes.json"))).items() if t[0] != "_" for c in L}
    juge = {e["panoramax"] for e in json.load(open(os.path.join(ICI, "face_a_face_lieux.json"), encoding="utf-8")) if "panoramax" in e}
    rel = lambda n: csv.DictReader(gzip.open(os.path.join(V2, "departement", "releves", n + ".csv.gz"), "rt", encoding="utf-8"), delimiter=";")
    garde = {p["photo"]: p["territoire"] for p in rel("teintes_photos") if p["photo"] not in juge}; vu = {f["cle"] for f in rel("teintes_facades")}
    m, _, g, v = pyogrio.raw.read(gpkg, layer="commune", columns=["code_insee"]); T = shapely.STRtree(g := shapely.force_2d(shapely.from_wkb(g))); insee = [str(c) for c in v[0]]
    C = duckdb.connect(); C.execute("SET memory_limit='900MB'; SET threads=2"); h = lambda s: hashlib.md5(s.encode()).hexdigest()
    R = C.execute(f"SELECT cleabs, photo, x, y FROM read_parquet('{vues}') WHERE dist BETWEEN 3.5 AND 20 AND incidence < 58 AND largeur >= 9 AND hauteur >= 2.8 ORDER BY 1, 2").fetchall(); num = lambda c: str(int("".join(q for q in c if q.isdigit())))
    R = [r for r in R if num(r[0]) not in vu and "".join(q for q in r[0] if q.isdigit()) not in vu and r[1] not in juge]; B = {r[0]: r for r in R}; ids = sorted(B)
    i, j = T.query(shapely.points([B[k][2] for k in ids], [B[k][3] for k in ids]), predicate="intersects"); ou = {ids[a]: ter.get(insee[b]) for a, b in zip(i, j)}; ph = collections.defaultdict(set)
    for r in R:
        if ou.get(r[0]) and r[1] not in garde:
            ph[r[1]].add(r[0])
    for t in SUPPLEMENT:                                       # le plus de bâtiments nouveaux d'abord
        P = {p: s2 for p, s in ph.items() if (s2 := {b for b in s if ou[b] == t})}; tas = [(-len(s), h(p), p) for p, s in P.items()]; heapq.heapify(tas); n, fait = 0, set()
        while tas and n < SUPPLEMENT[t]:
            k, e, p = heapq.heappop(tas); neuf = len(P[p] - fait)
            if neuf and neuf < -k:
                heapq.heappush(tas, (-neuf, e, p))
            elif neuf:
                garde[p] = t; fait |= P[p]; n += 1
        print(t, len(P), "photos possibles,", n, "ajoutées,", len(fait), "bâtiments nouveaux", flush=True)
    P = C.execute(f"SELECT id, suite, epoch(date) FROM read_parquet('{pano}') WHERE suite IN (SELECT suite FROM read_parquet('{pano}') WHERE id IN (SELECT unnest(?)))", [sorted(juge)]).fetchall(); lieu = {e["panoramax"]: e.get("territoire") for e in json.load(open(os.path.join(ICI, "face_a_face_lieux.json"), encoding="utf-8")) if "panoramax" in e}; n = len(garde)
    for p, s, t in [r for r in P if r[0] in juge]:             # la photo du juge et les trois d'avant et d'après
        L = sorted((r for r in P if r[1] == s and abs(r[2] - t) < 20), key=lambda r: r[2]); i = [r[0] for r in L].index(p)
        for r in L[max(0, i - 3):i + 4]:
            garde.setdefault(r[0], lieu[p])
    print("juge :", len(juge), "photos,", len(garde) - n, "ajoutées avec leurs voisines", flush=True)
    F = C.execute(f"SELECT id, lon, lat, cap, angle, appareil, auteur, strftime(date, '%Y-%m-%dT%H:%M:%S.%g'), sd, suite, epoch(date) FROM read_parquet('{pano}') WHERE id IN (SELECT unnest(?))", [list(garde)]).fetchall()
    X = Transformer.from_crs(4326, 2154, always_xy=True); S = collections.defaultdict(list)
    for r in sorted(F, key=lambda r: (r[9] or r[0], r[10])):
        x, y = X.transform(r[1], r[2]); q = dict(photo=r[0], x=round(x, 2), y=round(y, 2), cap=r[3], angle=r[4], appareil=r[5], auteur=r[6], date=r[7], sd=r[8], suite=r[9] or r[0], t=round(r[10], 1), territoire=garde[r[0]]); L = S[q["suite"]]
        L.append(q)
    M = []                                                     # morceaux de suite, coupés aux pauses de plus de deux minutes
    for L in S.values():
        d = [0] + [k for k in range(1, len(L)) if L[k]["t"] - L[k - 1]["t"] > 120] + [len(L)]; M += [L[a:b] for a, b in zip(d, d[1:])]
    return sorted(M, key=lambda L: (-len(L), h(L[0]["photo"])))


def lit(u):
    for k in range(6):
        time.sleep(0.2 if not k else 6 * 2 ** k)
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90).read()
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if getattr(e, "code", 0) in (403, 404, 410) or k == 5:
                return None


def ouvrier(entree, sortie, gpkg, S):
    import cv2
    from PIL import Image
    from photo_classes import Classes
    from photo_geometrie import cap_centre, optique
    from photo_recalage import carte, murs, recale, routes
    cv2.setNumThreads(1); C = Classes("upernet"); C.torch.set_num_threads(1)
    while (e := entree.get()) is not None:
        q, octets = e; t = time.time(); R = {k: v for k, v in q.items() if k != "sd"}
        try:
            im = Image.open(io.BytesIO(octets)).convert("RGB"); g, champ = optique(q["appareil"], q["angle"], q["auteur"]); cap = q["cap"]; cap = cap_centre(cap if cap is not None and cap == cap else 0, q["auteur"]); seg = C(im, g == "tour"); m = np.zeros(seg.shape, np.uint8)
            for k in ("sol", "trottoir", "route", "cloture", "ciel", "mur", "bati"):
                m[C.masque(seg, k)] = CODES.index(k)
            Image.fromarray(m).save(f"{S}/cl/{q['photo']}.png", optimize=True); open(f"{S}/ph/{q['photo']}.jpg", "wb").write(octets); R.update(taille=im.size, genre=g, champ=champ, cap0=cap, t_seg=round(time.time() - t, 1)); B, W = murs(gpkg, q["x"], q["y"], 50)
            if not W:
                raise ValueError("aucun mur")
            plein, vide = np.isin(m, (1, 2)), np.isin(m, (3, 5, 6, 7)); taille = (im.height, im.width); p, zc, av, ap = recale(taille, q["x"], q["y"], cap, plein, vide, B, W, g, champ); N, K = carte(taille, q["x"], q["y"], cap, plein, vide, B, W, g, champ, p, zc)
            R.update(pose=[round(float(v), 2) for v in p], zc=round(float(zc), 2), accord=[round(av, 3), round(ap, 3)], note=[[round(float(v), 3) for v in l] for l in N], dcap=[[round(float(v), 1) for v in l] for l in K], rue=[[round(float(v), 1) for v in l] for l in routes(gpkg, q["x"], q["y"], B)])
        except Exception as x:
            R["echec"] = f"{type(x).__name__} {x}"[:120]
        R["s"] = round(time.time() - t, 1); sortie.put(R)
    sortie.put(None)


if __name__ == "__main__":
    S, vues, pano, gpkg = sys.argv[1:5]; k, n = map(int, sys.argv[5].split("/")); [os.makedirs(f"{S}/{d}", exist_ok=True) for d in ("ph", "cl")]; t0 = time.time(); limite = float(os.environ.get("MINUTES", 290)) * 60
    M = dessein(vues, pano, gpkg); L = [[] for _ in range(n)]
    for m in M:                                                # les morceaux les plus longs d'abord, chacun à la machine la moins chargée
        min(L, key=len).extend(m)
    print(sum(map(len, L)), "photos,", len(M), "morceaux de suite,", list(map(len, L)), "par machine", flush=True); L = L[k][:int(os.environ.get("MAX", 10 ** 6))]
    c = mp.get_context("spawn"); NW = 4; E, F = c.Queue(NW * 2), c.Queue(); W = [c.Process(target=ouvrier, args=(E, F, gpkg, S)) for _ in range(NW)]; [w.start() for w in W]; perdues = []

    def fournit():
        for q in L:
            if time.time() - t0 > limite:
                break
            b = lit(q["sd"]); E.put((q, b)) if b else perdues.append(q["photo"])
        for _ in W:
            E.put(None)
    threading.Thread(target=fournit, daemon=True).start(); fin = fait = 0
    with open(f"{S}/cartes_{k}.jsonl", "w") as o:
        while fin < NW:
            r = F.get()
            if r is None:
                fin += 1; continue
            o.write(json.dumps(r, ensure_ascii=False) + "\n"); o.flush(); fait += 1
            if fait % 25 == 0:
                print(f"{fait}/{len(L)} photos, {time.time() - t0:.0f} s, dernière : classes {r.get('t_seg')} tout {r['s']} {r.get('echec', '')}, perdues {len(perdues)}", flush=True)
    print("fini", fait, "photos,", len(perdues), "non servies,", round(time.time() - t0), "s")
