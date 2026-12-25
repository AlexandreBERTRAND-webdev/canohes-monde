"""Contrôle des parkings de blocs livrés : python parkings_controle.py <parkings.geojson> <dossier de parkings_extrait.mjs> [bloc...] [--sortie f.json]
Une ligne par défaut trouvé, puis les totaux : sol en dur ou souple contre parkings_matiere.json, pente, voitures sur une chaussée ou mal posées, ombrières (poteau sur la rue, l'une dans l'autre), clôtures dans un parking, piscines dans un parking, poids."""
import collections, glob, json, math, os, sys
import numpy as np, shapely
from rasterio import features
from rasterio.transform import from_origin
from shapely import affinity
from shapely.geometry import LineString, shape

ICI = os.path.dirname(os.path.abspath(__file__)); BIT, DURS = (10,), (10, 18, 19)
PLAINE = [(b, t) for t, L in {"plaine": "343_3086 348_3092 334_3087 344_3092 345_3092 344_3085 344_3087 339_3088", "perpignan": "345_3088 347_3087 345_3087 345_3090 345_3089", "littoral": "350_3089 350_3080 351_3093 351_3083 351_3092 351_3087 351_3086", "côte rocheuse": "353_3079 355_3076 356_3075 356_3074 354_3079",
          "vallespir": "339_3077 336_3076 328_3072 344_3075 340_3077 342_3079", "conflent": "326_3084 323_3082 324_3080 325_3083 325_3084", "cerdagne capcir": "310_3077 306_3074 311_3082 307_3078 313_3077 312_3076 311_3084 297_3080 309_3081", "fenouillèdes": "329_3095 337_3093 329_3094 328_3096 336_3092",
          "aspres albères": "339_3085 339_3080 347_3079 346_3083 348_3083 348_3079 339_3084 343_3078"}.items() for b in L.split()]


def rect(x, y, c, L, l):
    return affinity.rotate(shapely.box(x - L / 2, y - l / 2, x + L / 2, y + l / 2), c, origin=(x, y), use_radians=True)


def main():
    a = sys.argv[1:]; sortie = a.pop(a.index("--sortie") + 1) if "--sortie" in a else None; a = [v for v in a if v != "--sortie"]
    pk = [(shapely.make_valid(shapely.force_2d(shape(o["geometry"]))), o["properties"]["id"]) for o in json.load(open(a[0]))["features"]]; AP = shapely.STRtree([g for g, _ in pk]); D = a[1]
    m = json.load(open(os.path.join(ICI, "..", "..", "generateur", "donnees66", "parkings_matiere.json"))); mou = {k for k, v in m["matiere"].items() if v > 1}; connus = set(m["matiere"]); mixte = set(m.get("zones", {})); T = collections.defaultdict(collections.Counter); terr = dict(PLAINE); R = {}
    for b in a[2:] or sorted(os.path.basename(f)[:-5] for f in glob.glob(D + "/*_*.json")):
        o = json.load(open(f"{D}/{b}.json")); X0, Y0 = (int(v) * 2000 for v in b.split("_")); t = T[terr.get(b, "autre")]; S = T["TOTAL"]; dit = lambda *q: print(b, *q)
        sol = np.fromfile(f"{D}/{b}.sol", np.uint8).reshape(1000, 1000); ids = [int(i) for i in AP.query(shapely.box(X0, Y0, X0 + 2000, Y0 + 2000), predicate="intersects")]; M = features.rasterize([(pk[i][0], k + 1) for k, i in enumerate(ids)], out_shape=sol.shape, transform=from_origin(X0, Y0 + 2000, 2, 2), fill=0, dtype="uint16") if ids else np.zeros_like(sol)
        for k, i in enumerate(ids):                                 # matière au sol
            z = M == k + 1; n = int(z.sum()); q = pk[i][1]
            if n < 15 or q in mixte or q not in connus:           # moitié-moitié, ou jamais jugé
                S["parkings non jugés"] += n >= 15; continue
            d = float(np.isin(sol[z], DURS).mean()); R[q] = [b, n * 4, round(d, 2)]
            for c in (t, S):
                if q in mou:
                    c["mou m2"] += n * 4; c["mou en dur m2"] += n * 4 * d; c["mous"] += 1; c["mous en dur"] += d > 0.5
                else:
                    c["dur m2"] += n * 4; c["dur en dur m2"] += n * 4 * d
                    if n >= 125:
                        c["durs > 500 m2"] += 1; c["durs > 500 m2 sous la moitié"] += d < 0.5
            if n >= 125 and (d > 0.5) == (q in mou):
                dit("matière", q, "souple" if q in mou else "dur", f"dessiné à {100 * d:.0f} % en dur")
        P = np.array(o["pk"]).reshape(-1, 14) if o["pk"] else np.zeros((0, 14)); V = np.array(o["voitures"], float).reshape(-1, 5); U = shapely.Polygon(); surf = None
        if len(P):
            Q = P[:, :9].reshape(-1, 3, 3); N = np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]); aire = np.hypot(np.hypot(N[:, 0], N[:, 1]), N[:, 2]) / 2; pente = np.hypot(N[:, 0], N[:, 1]) / np.maximum(np.abs(N[:, 2]), 1e-6); Tr = shapely.polygons(Q[:, :, :2] + [X0, Y0]); AT = shapely.STRtree(Tr); U = shapely.union_all(shapely.set_precision(Tr, 0.01)); surf = (Q, N, AT)
            c = Q.mean(1)[:, :2] + [X0, Y0]; i, j = AP.query(shapely.points(c), predicate="intersects"); k = np.full(len(Q), -1); k[i] = j
            for q in np.unique(k[k >= 0]):                          # pente
                z = (k == q) & (aire > 0.2); s = aire[z].sum()
                if s < 300:
                    continue
                r = aire[z & (pente > 0.2)].sum() / s; w = aire[z & (pente > 0.12)].sum() / s
                for C in (t, S):
                    C["parkings > 300 m2"] += 1; C["raides (20 % de la surface à plus de 20 %)"] += r > 0.2; C["20 % de la surface à plus de 12 %"] += w > 0.2
                if r > 0.1:
                    dit("pente", pk[q][1], f"{100 * r:.0f} % de {s:.0f} m2 à plus de 20 % de pente")
        routes = [(LineString(p[:, :2] + [X0, Y0]), r["l"]) for r in o["routes"] if r["niv"] == 0 and len(p := np.array(r["p"], float).reshape(-1, 3)) > 1]; ch = [g.buffer(max(0.5, l / 2 - 0.4), cap_style="flat") for g, l in routes]; AR = shapely.STRtree(ch); ecarts, plat = [], []
        for x, y, z, cap, _ in V:                                   # voitures : sur une chaussée, roues au sol
            r = rect(X0 + x, Y0 + y, cap, 4.0, 1.6); p = shapely.Point(X0 + x, Y0 + y); dans = len(AP.query(p, predicate="intersects")) > 0; k = max(AR.query(r), key=lambda k: ch[k].intersection(r).area, default=None)
            for C in (t, S):
                C["voitures"] += 1
            if dans and k is not None and ch[k].intersection(r).area > 0.5 * r.area:
                for C in (t, S):
                    C["voitures sur l'allée"] += 1
                dit("voiture sur l'allée", round(X0 + x, 1), round(Y0 + y, 1), f"à {routes[k][0].distance(p):.1f} m de l'axe")
            if surf is None:
                continue
            e = []
            for du, dv in ((1.35, 0), (-1.35, 0), (0, 0.75), (0, -0.75)):      # sol sous les essieux et sous les deux flancs, comme garees.js
                w = shapely.Point(X0 + x + du * math.cos(cap) - dv * math.sin(cap), Y0 + y + du * math.sin(cap) + dv * math.cos(cap)); j = surf[2].query(w, predicate="intersects")
                if len(j):
                    q, n = surf[0][j[0]], surf[1][j[0]]; e.append(q[0][2] - (n[0] * (w.x - X0 - q[0][0]) + n[1] * (w.y - Y0 - q[0][1])) / n[2])
            if len(e) == 4:
                plat.append(max(abs(v - z) for v in e)); m = sum(e) / 4; ecarts.append(max(abs(m + sg * (e[k] - e[k + 1]) / 2 - e[k + (sg < 0)]) for k in (0, 2) for sg in (1, -1)))
        G = np.array([rect(X0 + x, Y0 + y, cap, 4.2, 1.7) for x, y, _, cap, _ in V], dtype=object); mord = 0
        if len(G):                                                  # deux voitures l'une dans l'autre
            i, j = shapely.STRtree(G).query(G, predicate="intersects"); k = i < j; mord = int((shapely.area(shapely.intersection(G[i[k]], G[j[k]])) > 0.3).sum())
        for C in (t, S):
            C["voitures l'une dans l'autre"] += mord; C["voitures vérifiées"] += len(ecarts); C["roue à plus de 15 cm du sol, voiture à plat"] += sum(v > 0.15 for v in plat); C["roue à plus de 15 cm du sol, voiture penchée"] += sum(v > 0.15 for v in ecarts)
        rue = shapely.union_all(ch) if ch else U; om = []           # ombrières
        for g, L in o["objets"].items():
            for x, y, z, cap, p in np.array(L, float).reshape(-1, 5) if g.startswith("ombriere") else ():
                om.append(rect(X0 + x, Y0 + y, cap, 5.0, math.floor(p))); la = math.floor(p); w = (X0 + x, Y0 + y); v = (-math.sin(cap) * la * 0.42, math.cos(cap) * la * 0.42)
                pieds = [w] if g == "ombriere" else [(w[0] - v[0], w[1] - v[1]), (w[0] + v[0], w[1] + v[1])] if g == "ombriere_portique" else []
                for C in (t, S):
                    C[g] += 1; C["poteaux sur l'allée"] += (f := any(rue.contains(shapely.Point(q)) for q in pieds))
                if f:
                    dit("poteau sur l'allée", g, round(w[0], 1), round(w[1], 1))
        if om:
            A = shapely.STRtree(om); n = sum(om[k].intersection(q).area > 1.5 for i, q in enumerate(om) for k in A.query(q) if k > i)
            for C in (t, S):
                C["ombrières l'une dans l'autre"] += n
        if o.get("clot") and len(P):                                # clôtures à plus d'un mètre du bord d'un parking dessiné
            c = np.array(o["clot"], float).reshape(-1, 4) / 30 - 20; g = np.array(o["clotg"]).reshape(-1, 4); s = shapely.linestrings(np.stack([c[:, :2], c[:, 2:]], 1) + [X0, Y0]); L = shapely.length(shapely.intersection(s, U.buffer(0.3).buffer(-1.3)))
            for C in (t, S):
                C["clôtures dans un parking, m"] += float(L.sum())
            if L.sum() > 20:
                i = int(L.argmax()); dit("clôtures dans un parking", f"{L.sum():.0f} m, la plus longue {L[i]:.0f} m", shapely.centroid(s[i]).wkt, "genres", dict(collections.Counter(g[L > 1, 0].tolist())))
        B = np.unique(np.round(np.array(o.get("bassins") or np.zeros((0, 2)))), axis=0) + [X0, Y0]
        if len(B):
            i, j = AP.query(shapely.points(B), predicate="intersects"); n = len({pk[k][1] for k in j if pk[k][0].buffer(-1).intersects(shapely.multipoints(B[i[j == k]]))})
            for C in (t, S):
                C["parkings avec une piscine"] += n
            if n:
                dit("piscine dans un parking", sorted({pk[k][1] for k in j}))
        for C in (t, S):
            C["blocs"] += 1; C["octets"] += sum(o["poids"].values()); C["triangles chaussée"] += o["tri"].get("chaussee", 0); C["surface dessinée m2"] += float(aire.sum()) if len(P) else 0
    for n, c in T.items():
        d = {k: round(float(v), 1) for k, v in c.items()}
        print(f"\n== {n} : {c['blocs']} blocs ; parkings durs en dur {100 * c['dur en dur m2'] / max(1, c['dur m2']):.1f} % de {c['dur m2'] / 1e4:.1f} ha ; {c['durs > 500 m2 sous la moitié']} sur {c['durs > 500 m2']} de plus de 500 m2 sous la moitié ; parkings souples dessinés en dur {100 * c['mou en dur m2'] / max(1, c['mou m2']):.1f} % de {c['mou m2'] / 1e4:.1f} ha ; {c['octets'] / 1e6 / max(1, c['blocs']):.2f} Mo par bloc")
        print("   ", {k: v for k, v in d.items() if (not k.endswith("m2") or k.startswith("parkings")) and k not in ("blocs", "octets")})
    if sortie:
        json.dump(R, open(sortie, "w"))


if __name__ == "__main__":
    main()
