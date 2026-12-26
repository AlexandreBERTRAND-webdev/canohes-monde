"""Bords de route : tire des points là où deux cartes du sol se contredisent (ou au hasard dans le goudron des bords de route), en fait des planches à juger à l'oeil, puis note les cartes.
tire : sols_bords.py tire <variantes> <sortie> <graine> <points au hasard> <points qui changent> [--bandes N] ix_iy ...     (<variantes> : sortie de « sols_banc.py variantes »)
note : sols_bords.py note <variantes> <points.json> <jugements.txt> [carte ...]      jugements : « numéro lettre » par ligne ; b bitume, c clair maçonné, g gravier, t terre, h herbe, a arbre, ? illisible
Un point : [bloc, x, y, groupe] ; groupe r = goudron de bord de route au hasard, d = pixel qui change, e = bande étroite entre deux chaussées."""
import collections, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sols_outils import *
from scipy import ndimage as ndi
DUR = {10: "bitume", 9: "clair", 18: "clair", 19: "clair", 7: "clair", 8: "clair"}


def cartes(V):
    return sorted(d for d in os.listdir(V) if os.path.isdir(f"{V}/{d}") and d != "voirie" and d != "base")


lit = lambda V, v, b: np.fromfile(f"{V}/{v}/{b}.sol", np.uint8).reshape(1000, 1000)


def zones(V, b, noms):
    """(libre, goudron de bord de route, pixels de goudron qui changent, bandes étroites) d'un bloc."""
    z = np.load(f"{V}/{b}.npz"); vo = lit(V, "voirie", b); s = lit(V, "base", b); libre = np.isin(vo, (0, 16)) & ~z["bati"] & (z["parking"] == 0); voie = vo == 10; d = ndi.distance_transform_edt(~voie) * 2
    r = libre & (s == 10) & (d <= 20); c = np.zeros(s.shape, bool)
    for v in noms:
        c |= (lit(V, v, b) == 10) != (s == 10)
    p = ndi.distance_transform_edt(~voie) <= 3; f = ndi.distance_transform_edt(p) > 3                                   # fermeture de 6 pixels : moins de 12 m entre deux chaussées
    return libre, r, c & libre, f & libre


def planche(P, sortie, V=300, NC=6, NL=4):
    for q in range(0, len(P), NC * NL):
        o = Image.new("RGB", (NC * (V + 4), NL * (V + 4)), "white")
        for k, (b, x, y, g) in enumerate(P[q:q + NC * NL]):
            im = image(x - 20, y - 20, 40, 200).resize((V, V), Image.LANCZOS); t = ImageDraw.Draw(im); m = V // 2
            for i, j in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                t.line([(m + i * 7, m + j * 7), (m + i * 20, m + j * 20)], fill=(255, 0, 0), width=2)
            t.rectangle([0, 0, 40, 14], fill="white"); t.text((3, 1), f"{q + k} {g}", fill="black"); o.paste(im, ((k % NC) * (V + 4), (k // NC) * (V + 4)))
        o.save(f"{sortie}/planche_{q // (NC * NL):02d}.jpg", quality=88)


if __name__ == "__main__":
    if sys.argv[1] == "tire":
        A = sys.argv[2:]; nb = int(A.pop(A.index("--bandes") + 1)) if "--bandes" in A else 0; A = [a for a in A if a != "--bandes"]; V, S, graine, nr, nc, *B = A; os.makedirs(S, exist_ok=True); rng = np.random.default_rng(int(graine)); T = {k: [] for k in "rde"}
        for i, b in enumerate(B):
            ix, iy = map(int, b.split("_")); l, r, c, f = zones(V, b, cartes(V)); print(b, "goudron de bord de route", r.sum() * 4, "m2 ; qui change", c.sum() * 4, "; bandes étroites", f.sum() * 4)
            for k, m in (("r", r), ("d", c), ("e", f)):
                y, x = np.nonzero(m); T[k].append(np.column_stack([np.full(len(x), i), ix * 2000 + x * 2 + 1, iy * 2000 + 2000 - y * 2 - 1]))
        P = []
        for k, n in (("r", int(nr)), ("d", int(nc)), ("e", nb)):
            Q = np.concatenate(T[k]); P += [[B[int(i)], float(x), float(y), k] for i, x, y in Q[rng.choice(len(Q), min(n, len(Q)), replace=False)]]
        json.dump(P, open(S + "/points.json", "w")); planche(P, S)
    else:
        V, f, j, *C = sys.argv[2:]; P = json.load(open(f)); J = dict(l.split()[:2] for l in open(j) if l.strip()); C = C or ["base", *cartes(V)]
        VR = {"b": "bitume", "c": "clair", "g": "clair", "t": "tendre", "h": "tendre", "a": "tendre"}
        for v in C:
            M = collections.Counter()
            for k, (b, x, y, g) in enumerate(P):
                if J.get(str(k)) in VR and os.path.exists(f"{V}/{v}/{b}.sol"):
                    ix, iy = map(int, b.split("_")); M[g, VR[J[str(k)]], DUR.get(int(lit(V, v, b)[int((iy * 2000 + 2000 - y) // 2), int((x - ix * 2000) // 2)]), "tendre")] += 1
            print(f"{v:32s}", " | ".join(f"{g} : juste {sum(n for (h, a, c), n in M.items() if h == g and a == c):3d}/{sum(n for (h, a, c), n in M.items() if h == g)}, bitume vrai gardé {M[g, 'bitume', 'bitume']}/{sum(M[g, 'bitume', c] for c in ('bitume', 'clair', 'tendre'))}, tendre goudronné {M[g, 'tendre', 'bitume']}/{sum(M[g, 'tendre', c] for c in ('bitume', 'clair', 'tendre'))}, clair goudronné {M[g, 'clair', 'bitume']}/{sum(M[g, 'clair', c] for c in ('bitume', 'clair', 'tendre'))}" for g in "rde" if any(h == g for h, _, _ in M)))
