"""Contrôle de ce que les blocs posent autour des magasins, sans dépendre des règles du générateur : distances mesurées à l'axe des voies livrées dans le bloc et aux bâtiments de la BD TOPO.
Usage : python -I v2/essais/mesures/magasins_sol.py <extrait de magasins_sol.mjs> <communs>
Compte : totems à moins de 50 cm d'une chaussée, sous un pont, dans un bâtiment ou dans une clôture ; pompes sur une voie ou dans un bâtiment ; stations sans pompe ; grandes enseignes sans aucune voiture garée à moins de 70 m devant ; voiture, mur ou clôture devant la porte."""
import collections, gzip, json, math, os, sys
from shapely.affinity import rotate
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.strtree import STRtree

S, com, N = json.load(open(sys.argv[1])), sys.argv[2], collections.Counter()
f = next(p for p in (os.path.join(com, q) for q in ("bdtopo_magasins.json.gz", "bat.json.gz")) if os.path.exists(p)); B = json.load(gzip.open(f, "rt")); B = B["batiments"] if isinstance(B, dict) else B
G = [shape(b["g"]).buffer(0) for b in B]; T = STRtree(G); M = collections.defaultdict(list)
for m in json.load(open(os.path.join(com, "magasins.json")))["magasins"]:
    M[f"{int(m['x'] // 2000)}_{int(m['y'] // 2000)}"].append(m)


def dit(sujet, *a):
    N[sujet] += 1; print(f"{sujet} |", *a)


def face(b, R, TR, x, y, n, portee, sujet, *a):
    """Mur ou clôture qui coupe la ligne droite de (x, y) à la première rue nommée dans la direction n."""
    S = LineString([(x + n[0] * 0.3, y + n[1] * 0.3), (x + n[0] * portee, y + n[1] * portee)]); d = min((S.project(Point(S.intersection(R[k][0]).coords[0])) - R[k][1]["l"] / 2 for k in TR.query(S, predicate="intersects") if R[k][1]["nom"] and S.intersection(R[k][0]).geom_type == "Point"), default=None)
    if d is None or d < 2: return
    N[sujet.split(" fermé")[0] + " face à une rue"] += 1; S = LineString([S.coords[0], S.interpolate(d).coords[0]])
    if any(abs(c[0] - x) + abs(c[1] - y) < 70 and S.intersects(LineString([c[:2], c[2:4]])) for c in b["clotures"]): dit(sujet, *a)


V = [Point(v[:2]) for b in S.values() for v in b["voitures"]]; TV = STRtree(V)          # un parking peut être de l'autre côté du bord du bloc
for nom, b in S.items():
    R = [(LineString(list(zip(r["p"][::3], r["p"][1::3]))), r) for r in b["routes"] if len(r["p"]) > 3 and r["niv"] >= 0 and r["n"] != 5]; TR = STRtree([r[0] for r in R])
    def route(g, marge=0.0):                                       # la voie la plus proche si elle est à moins de `marge` : (distance au bord, nom ou classe, niveau)
        L = [(round(R[i][0].distance(g) - R[i][1]["l"] / 2, 2), R[i][1]["nom"] or R[i][1]["n"], R[i][1]["niv"]) for i in TR.query(g.buffer(14))]; q = min(L, key=lambda v: v[0], default=None); return q if q and q[0] < marge else None
    dans = lambda g: any(G[i].intersects(g) for i in T.query(g)); auvents = [rotate(box(s[0] - s[4] / 2, s[1] - s[5] / 2, s[0] + s[4] / 2, s[1] + s[5] / 2), s[3], use_radians=True) for s in b["stations"]]
    for x, y, z, cap, h, l, noms, gaz in b["totems"]:
        g = LineString([(x - math.sin(cap) * s * l / 2, y + math.cos(cap) * s * l / 2) for s in (-1, 1)]); N["totems"] += 1; q = route(g, 0.5)
        if q: dit("totem à moins de 50 cm d'une voie", nom, [a[0] for a in noms], round(x, 1), round(y, 1), q)
        if any(abs(c[0] - x) + abs(c[1] - y) < 20 and LineString([c[:2], c[2:4]]).distance(g) < 0.35 for c in b["clotures"]): dit("totem dans un mur ou une clôture", nom, [a[0] for a in noms], round(x, 1), round(y, 1))
        if dans(g): dit("totem dans un bâtiment", nom, [a[0] for a in noms], round(x, 1), round(y, 1))
    for s, au in zip(b["stations"], auvents):
        x, y, z, cap, l, g, h = s[:7]; N["stations"] += 1; I = s[10] if len(s) > 10 else [[((i + 0.5) / n - 0.5) * (l if h else 12), d] for n in [max(1, min(6, round((l if h else 12) / 7)))] for d in ([-g / 4, g / 4] if g > 15 else [0]) for i in range(n)]
        N["pompes"] += len(I)
        c = min((R[k] for k in TR.query(Point(x, y), predicate="dwithin", distance=45) if R[k][1]["nom"]), key=lambda r: r[0].distance(Point(x, y)), default=None)
        if c: p = c[0].interpolate(c[0].project(Point(x, y))); d = math.hypot(p.x - x, p.y - y) or 1; face(b, R, TR, x, y, ((p.x - x) / d, (p.y - y) / d), 45, "station fermée par un mur ou une clôture côté rue", nom, s[9], round(x), round(y))
        if not I: dit("station sans pompe", nom, s[9], round(x), round(y))
        for a, d, *_ in I:
            P = Point(x + math.cos(cap) * a - math.sin(cap) * d, y + math.sin(cap) * a + math.cos(cap) * d); q = route(P)
            if q: dit("pompe sur une voie", nom, s[9], round(P.x, 1), round(P.y, 1), q)
            if any(G[k].contains(P) and G[k].intersection(au).area < 0.6 * G[k].area for k in T.query(P)): dit("pompe dans un bâtiment", nom, s[9], round(P.x, 1), round(P.y, 1))
    for m in M[nom]:
        if not m["entree"] or m["nature"] != "magasin" or m["forme"] not in ("boite", "cellule") or m["aire"] < 350: continue
        if any(math.hypot(q[0] - m["x"], q[1] - m["y"]) < 1 for q in b["rue"]): N["magasins au pied d'un immeuble, non contrôlés ici"] += 1; continue
        ax, ay, bx, by = m["entree"]; w = math.hypot(bx - ax, by - ay); t = ((bx - ax) / w, (by - ay) / w); n = (t[1], -t[0]); cx, cy = (ax + bx) / 2, (ay + by) / 2; e = min(w, 8) / 2; N["magasins de plus de 350 m2"] += 1
        carre = lambda d0, d1: Polygon([(cx + t[0] * s * e + n[0] * d, cy + t[1] * s * e + n[1] * d) for s, d in ((-1, d0), (1, d0), (1, d1), (-1, d1))]); c = sum((V[i].x - cx) * n[0] + (V[i].y - cy) * n[1] > 0 for i in TV.query(Point(cx, cy).buffer(70), predicate="intersects"))
        if m["enseigne"]:
            N["grandes enseignes en façade"] += 1; N["grandes enseignes avec au moins 4 voitures devant"] += c > 3
            if not c: dit("grande enseigne sans voiture devant", nom, m["nom"], m["id"], m["aire"], "m2, parking", m["parking"], round(cx), round(cy))
        if any(carre(0.3, 4).contains(V[i]) for i in TV.query(carre(0.3, 4))): dit("voiture devant la porte (moins de 4 m)", nom, m["nom"], m["id"], round(cx), round(cy))
        q = [c for c in b["clotures"] if abs(c[0] - cx) + abs(c[1] - cy) < 60 and carre(0.3, 14).intersects(LineString([c[:2], c[2:4]]))]
        if q: dit("mur ou clôture devant la porte (moins de 14 m)", nom, m["nom"], m["id"], m["enseigne"], round(cx), round(cy), [(c[4], c[5]) for c in q[:3]])
        face(b, R, TR, cx, cy, n, 45, "magasin fermé par un mur ou une clôture entre sa porte et la rue (45 m)", nom, m["nom"], m["id"], round(cx), round(cy))
print(len(S), "blocs ;", dict(N))
