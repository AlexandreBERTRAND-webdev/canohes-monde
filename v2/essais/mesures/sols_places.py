"""Places de parking lues sur l'orthophoto IGN 20 cm : direction des traits, largeur d'une place, rangées. Essai et mesure contre les places dessinées une par une dans OpenStreetMap.
Usage : sols_places.py dessine <parkings.geojson> <sortie.jpg> x y            (le parking qui contient ou touche le point)
        sols_places.py note <parkings.geojson> <osm_sols.geojson> <sortie.json> [nombre maximal]"""
import collections, json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sols_outils import *
import shapely
from rasterio import features
from rasterio.transform import from_origin
from scipy import ndimage as ndi
from shapely.geometry import Point, LineString, box
from shapely.strtree import STRtree
R = 0.2


def traits(rvb):
    """Traits clairs et fins (moins de 60 cm), quelle que soit la clarté de l'enrobé."""
    g = rvb.astype(np.float32).mean(-1)
    t = g - ndi.grey_opening(g, size=(5, 5))
    loc = np.sqrt(ndi.uniform_filter(t * t, 41)) + 2
    return np.clip(t / loc, 0, 3)


def tourne(P, a, o):
    c, s = math.cos(a), math.sin(a)
    return (P - o) @ np.array([[c, -s], [s, c]])


def lit(g, rvb, x0, y1):
    """g : polygone du parking. Rend None ou dict(a = direction des traits, l = largeur d'une place, rangs = [(t0, t1, s0, s1, phase)], places)."""
    T = traits(rvb); n, m = T.shape
    M = features.rasterize([(g.buffer(-0.4) if g.buffer(-0.4).area > 0 else g, 1)], out_shape=T.shape, transform=from_origin(x0, y1, R, R), fill=0, dtype="uint8") > 0
    if M.sum() * R * R < 80:
        return None
    T = np.where(M, T, 0)
    o = np.array([g.centroid.x, g.centroid.y]); rr, cc = np.nonzero(M)
    P = np.column_stack([x0 + (cc + 0.5) * R, y1 - (rr + 0.5) * R])
    D = max(np.hypot(*(P - o).T).max(), 8); k = int(2 * D / R) + 2
    # pour chaque direction : image tournée (traits en colonnes), moyenne sur 4 m le long du trait, puis part périodique (2,2 à 3 m) en travers
    def tournee(a, ordre=1):
        s, t = np.meshgrid((np.arange(k) - k / 2) * R, (np.arange(k) - k / 2) * R)                 # s en travers des traits, t le long
        X, Y = o[0] + s * math.sin(a) + t * math.cos(a), o[1] - s * math.cos(a) + t * math.sin(a)
        c = [(y1 - Y) / R - 0.5, (X - x0) / R - 0.5]
        return ndi.map_coordinates(T, c, order=ordre, cval=0), ndi.map_coordinates(M.astype(np.float32), c, order=0, cval=0)
    def note(a):
        I, W = tournee(a)
        L = ndi.uniform_filter1d(I, 21, axis=0) - 0.5 * (np.roll(ndi.uniform_filter1d(I, 21, axis=0), 5, 1) + np.roll(ndi.uniform_filter1d(I, 21, axis=0), -5, 1))
        L = L[::10] * W[::10]
        F = np.abs(np.fft.rfft(L, n=2048, axis=1)) ** 2; f = np.fft.rfftfreq(2048, R)
        b = (f > 1 / 3.0) & (f < 1 / 2.15); p = F[:, b].sum(0)
        j = int(p.argmax()); fond = np.median(F[:, (f > 0.15) & (f < 1.2)].sum(0)) + 1e-6
        return p[j] / W.sum() , 1 / f[b][j], p[j] / fond
    A = np.radians(np.arange(0, 180, 3)); N = [note(a) for a in A]
    i = int(np.argmax([q[0] for q in N])); fin = np.radians(np.degrees(A[i]) + np.arange(-3, 3.5, 0.5)); N2 = [note(a) for a in fin]; j = int(np.argmax([q[0] for q in N2]))
    a, (score, l, net) = float(fin[j]) % math.pi, N2[j]
    # rangées : bandes de 5 m où le peigne de pas l répond
    I, W = tournee(a); L = ndi.uniform_filter1d(I, 21, axis=0) - 0.5 * sum(np.roll(ndi.uniform_filter1d(I, 21, axis=0), d, 1) for d in (-5, 5))
    s = (np.arange(k) - k / 2) * R; e = np.exp(2j * np.pi * s / l)
    fen = int(15 / R); re = ndi.uniform_filter1d((L * e.real), fen, axis=1), ndi.uniform_filter1d((L * e.imag), fen, axis=1)
    C = np.hypot(*re); C = np.where(W > 0, C, 0)
    seuil = max(0.045, 0.35 * np.percentile(C[W > 0], 99))
    prof = np.where(C > seuil, C, 0).sum(1); rangs, libre = [], np.ones(k, bool)
    while True:
        p = np.where(libre, ndi.gaussian_filter1d(prof, 3), 0); q = int(p.argmax())
        if p[q] < 0.04 * prof.max() + 1e-9 or p[q] * R < 0.25 or len(rangs) > 60:
            break
        libre[max(0, q - int(4.6 / R)):q + int(4.6 / R)] = False
        rangs.append(q)
    places = []
    for q in rangs:
        ok = C[q] > seuil; ph = np.angle((L[q - 2:q + 3] * e.conj()).sum())
        lab, nb = ndi.label(ndi.binary_closing(ok, iterations=int(4 / R)))
        for v in range(1, nb + 1):
            c = np.nonzero(lab == v)[0]
            if len(c) * R < 5:
                continue
            d = (ph * -l / (2 * math.pi)) % l
            for u in np.arange(math.ceil((s[c[0]] - 1 - d) / l), math.floor((s[c[-1]] + 1 - d) / l)):
                places.append((d + u * l, d + (u + 1) * l, s[q] - 2.5, s[q] + 2.5))
    def coin(ss, t):
        return (o[0] + ss * math.sin(a) + t * math.cos(a), o[1] - ss * math.cos(a) + t * math.sin(a))
    Q = [shapely.Polygon([coin(s0, t0), coin(s1, t0), coin(s1, t1), coin(s0, t1)]) for s0, s1, t0, t1 in places]
    gb = g.buffer(0.5); Q = [q for q in Q if gb.contains(q)]
    return dict(a=a, l=float(l), score=float(score), net=float(net), places=Q)


def charge(g):
    x0, y0, x1, y1 = g.bounds; x0, y0 = math.floor(x0 - 3), math.floor(y0 - 3); c = min(math.ceil(max(x1 - x0, y1 - y0) + 3), 480)
    return np.asarray(image(x0, y0, c, int(c / R))), x0, y0 + c, c


def ecart(a, b, mod=math.pi):
    d = abs(a - b) % mod
    return math.degrees(min(d, mod - d))


if __name__ == "__main__":
    pk = geojson(sys.argv[2])
    if sys.argv[1] == "dessine":
        p = Point(float(sys.argv[4]), float(sys.argv[5])); g = min((g for g, _ in pk), key=lambda g: g.distance(p))
        rvb, x0, y1, c = charge(g); r = lit(g, rvb, x0, y1); print({k: (round(v, 3) if k != "places" else len(v)) for k, v in r.items()}, "direction", round(math.degrees(r["a"])), "surface", round(g.area))
        im = Image.fromarray(rvb).resize((1000, 1000), Image.LANCZOS); b = im.copy()
        contours(b, r["places"], x0, y1 - c, c, (255, 230, 0), 1); contours(b, [g], x0, y1 - c, c)
        cote_a_cote([im, b]).save(sys.argv[3], quality=88)
    else:
        osm = geojson(sys.argv[3]); S = [g for g, p in osm if p.get("amenity") == "parking_space" and p["genre"] == "surface" and 8 < g.area < 20]
        ar = STRtree(S); rng = np.random.default_rng(3); res = []
        cand = []
        for i, (g, p) in enumerate(pk):
            q = [S[k] for k in ar.query(g, predicate="intersects")]
            cap = str(p.get("capacite") or "")
            if len(q) >= 8 or cap.isdigit() and int(cap) >= 15:
                cand.append((g, p, q, int(cap) if cap.isdigit() else None))
        print(len(cand), "parkings avec places dessinées ou nombre de places connu dans OpenStreetMap")
        for n in rng.permutation(len(cand))[: int(sys.argv[5]) if len(sys.argv) > 5 else 200]:
            g, p, q, cap = cand[n]
            if g.area > 60000:
                continue
            try:
                rvb, x0, y1, c = charge(g); r = lit(g, rvb, x0, y1)
            except Exception as e:
                print("raté", e); continue
            if r is None:
                continue
            d = dict(aire=round(g.area), a=round(math.degrees(r["a"]), 1), l=round(r["l"], 2), net=round(r["net"], 1), lues=len(r["places"]), capacite=cap, dessinees=len(q), x=round(g.centroid.x), y=round(g.centroid.y))
            if len(q) >= 8:
                an = []
                for t in q:
                    C = np.asarray(shapely.minimum_rotated_rectangle(t).exterior.coords)[:4]; e = [C[1] - C[0], C[2] - C[1]]; v = max(e, key=lambda z: np.hypot(*z)); an.append(math.atan2(v[1], v[0]))
                z = np.exp(2j * np.array(an)).mean(); d["osm"] = round(math.degrees(np.angle(z) / 2) % 180, 1); d["accord"] = round(abs(z), 2); d["ecart"] = round(ecart(r["a"], np.angle(z) / 2), 1)
            res.append(d)
        json.dump(res, open(sys.argv[4], "w"))
        A = [d for d in res if d.get("accord", 0) > 0.9]
        print(len(res), "parkings lus ;", len(A), "avec une direction sûre dans OpenStreetMap")
        for nom, X in (("tous", A), ("signal net (> 8)", [d for d in A if d["net"] > 8]), ("signal net (> 15)", [d for d in A if d["net"] > 15])):
            if X:
                e = np.array([d["ecart"] for d in X]); print(f"  direction, {nom} : {len(X)} parkings, juste à 5 degrés près {100 * (e < 5).mean():.0f} %, à angle droit {100 * (abs(e - 90) < 5).mean():.0f} %, largeur médiane {np.median([d['l'] for d in X]):.2f} m")
        B = [d for d in res if d["capacite"]]
        if B:
            q = np.array([d["lues"] / d["capacite"] for d in B]); print(f"  nombre de places : {len(B)} parkings, places lues / capacité OSM : médiane {np.median(q):.2f}, entre 0,6 et 1,4 pour {100 * ((q > .6) & (q < 1.4)).mean():.0f} %")
