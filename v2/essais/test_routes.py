"""Contrôle chiffré des routes d'un ou plusieurs blocs calculés. Usage : python v2/essais/test_routes.py <dossier des blocs> [ix_iy ...]

Mesure, pour chaque bloc :
- la régularité des profils : variation de pente par mètre, et secousse ressentie à la vitesse de la route ;
- l'écart entre la hauteur donnée au jeu (meta.routes, dévers compris) et la chaussée dessinée, sur toute la largeur ;
- le terrain qui perce la chaussée, ou qui laisse un vide au bord ;
- la pente la plus forte du réseau roulable (les escaliers n'en font pas partie) ;
- l'écart entre blocs voisins le long de leur bord commun (tracé, hauteur, relief).
Sort en erreur (code 1) si un seuil est dépassé."""
import gzip, json, os, struct, sys
import numpy as np
from scipy.spatial import cKDTree

TYPES = {"i8": "i1", "u8": "u1", "i16": "<i2", "u16": "<u2", "i32": "<i4", "u32": "<u4", "f32": "<f4"}
C = 2000.0


class Bloc:
    def __init__(self, dossier, nom):
        brut = gzip.decompress(open(os.path.join(dossier, nom, "d.bin"), "rb").read())
        n = struct.unpack("<I", brut[:4])[0]
        self.nom, self.j = nom, json.loads(brut[4:4 + n])
        self.base = brut[4 + n + (-(4 + n) % 4):]
        t = self.j["ter"]
        self.Z = t["z0"] + t["dz"] * self.tab(t["h"]).astype(float).reshape(t["n"], t["n"])
        self.routes = [dict(r, P=np.array(r["p"], float).reshape(-1, 3), dv=np.array(r.get("dv", [0] * (len(r["p"]) // 3)), float) / 1000) for r in self.j["routes"]]

    def tab(self, r):
        return np.frombuffer(self.base, TYPES[r[2]], r[1], r[0])

    def triangles(self, couche):
        """Triangles d'une couche en coordonnées locales (x, y, z)."""
        out = []
        for t in self.j["tuiles"].values():
            if couche in t:
                p = self.tab(t[couche]["pos"]).reshape(-1, 3) / 65535 * np.array(t[couche]["e"]) + np.array(t[couche]["o"])
                out.append(np.column_stack([p[:, 0], -p[:, 2], p[:, 1]]).reshape(-1, 3, 3))
        return np.concatenate(out) if out else np.zeros((0, 3, 3))

    def sol(self, Q):
        """Hauteur du terrain dessiné (deux triangles par maille)."""
        f = np.clip(Q / 5.0, 0, 399.99999); i, j = f[:, 0].astype(int), f[:, 1].astype(int); u, v = f[:, 0] - i, f[:, 1] - j; Z = self.Z
        a, b, c, d = Z[j, i], Z[j, i + 1], Z[j + 1, i + 1], Z[j + 1, i]
        return np.where(u > v, a + (b - a) * u + (c - b) * v, a + (c - d) * u + (d - a) * v)


class Surface:
    """Hauteur d'une nappe de triangles, par recherche des triangles proches."""

    def __init__(self, T):
        self.T = T; self.r = np.sqrt(((T[:, :, :2] - T[:, :, :2].mean(1, keepdims=True)) ** 2).sum(2)).max(1)
        self.lots = []
        for lo, hi in ((0, 4), (4, 12), (12, 40), (40, 1e9)):
            k = np.flatnonzero((self.r >= lo) & (self.r < hi))
            if len(k):
                self.lots.append((k, cKDTree(T[k, :, :2].mean(1)), self.r[k].max()))

    def z(self, Q, zref, tol=1.5):
        """Hauteur la plus proche de zref parmi les triangles qui contiennent chaque point ; NaN sinon."""
        res = np.full(len(Q), np.nan); ec = np.full(len(Q), tol)
        for k, arbre, r in self.lots:
            m = cKDTree(Q).sparse_distance_matrix(arbre, r + 0.01, output_type="ndarray")
            i, t = m["i"], k[m["j"]]
            a, b, c = self.T[t, 0], self.T[t, 1], self.T[t, 2]
            d = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
            d = np.where(np.abs(d) < 1e-9, 1e-9, d); q = Q[i] - a[:, :2]
            u = (q[:, 0] * (c[:, 1] - a[:, 1]) - q[:, 1] * (c[:, 0] - a[:, 0])) / d; v = ((b[:, 0] - a[:, 0]) * q[:, 1] - (b[:, 1] - a[:, 1]) * q[:, 0]) / d
            ok = (u > -1e-3) & (v > -1e-3) & (u + v < 1.001)
            i, z = i[ok], (a[:, 2] + u * (b[:, 2] - a[:, 2]) + v * (c[:, 2] - a[:, 2]))[ok]
            e = np.abs(z - zref[i])
            for p in np.argsort(-e):
                if e[p] < ec[i[p]]:
                    ec[i[p]] = e[p]; res[i[p]] = z[p]
        return res


def profils(b):
    """Variation de pente (par mètre) et accélération verticale à la vitesse de la route, lissées sur 6 m (empattement et suspension)."""
    k, g, pentes = [], [], []
    for r in b.routes:
        P = r["P"]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))]
        if s[-1] < 12 or r["n"] == 5:
            continue
        t = np.arange(0, s[-1], 1.0); z = np.interp(t, s, P[:, 2])
        z = np.convolve(np.pad(z, 3, mode="reflect", reflect_type="odd"), np.ones(7) / 7, "valid")
        c = np.abs(np.gradient(np.gradient(z)))[3:-3]
        if len(c):
            k.append(c); g.append(c * (min(r["v"], 130) / 3.6) ** 2 / 9.81); pentes.append(np.abs(np.gradient(z)))
    k, g, p = map(np.concatenate, (k, g, pentes))
    return dict(courbure_p99=np.percentile(k, 99), courbure_max=k.max(), secousse_p99_g=np.percentile(g, 99), secousse_max_g=g.max(), pente_p99=np.percentile(p, 99), pente_max=p.max())


def surface(b):
    """Compare hauteur du jeu et chaussée dessinée, puis chaussée et terrain."""
    S = Surface(b.triangles("chaussee"))
    Q, z, niv = [], [], []
    for r in b.routes:
        P = r["P"]; T = np.gradient(P[:, :2], axis=0); T /= np.hypot(*T.T)[:, None] + 1e-9; N = np.column_stack([-T[:, 1], T[:, 0]])
        for A, B, na, nb, da, db in zip(P[:-1], P[1:], N[:-1], N[1:], r["dv"][:-1], r["dv"][1:]):
            L = np.hypot(*(B - A)[:2])
            for u in np.linspace(0.02, 0.98, max(1, min(8, int(L / 6)))):
                for f in (-0.85, -0.4, 0, 0.4, 0.85):
                    lat = f * r["l"] / 2; n = na * (1 - u) + nb * u
                    Q.append(A[:2] * (1 - u) + B[:2] * u + n * lat); z.append(A[2] * (1 - u) + B[2] * u + lat * (da * (1 - u) + db * u)); niv.append(r["niv"])
    Q, z, niv = np.array(Q), np.array(z), np.array(niv)
    ok = ((Q > 0.05) & (Q < C - 0.05)).all(1); Q, z, niv = Q[ok], z[ok], niv[ok]
    d = S.z(Q, z); e = np.abs(d - z); trou = np.isnan(d)
    sol = b.sol(Q); m = (niv == 0) & ~trou
    perce = (sol - d)[m]
    return dict(points=len(Q), sans_chaussee_pct=100 * trou.mean(), ecart_median=np.nanmedian(e), ecart_p99=np.nanpercentile(e, 99), ecart_max=np.nanmax(e),
                perce_pct=100 * (perce > -0.005).mean(), perce_max=perce.max(), sous_chaussee_median=-np.median(perce)), Q[~trou][np.argsort(-e[~trou])[:4]], Q[m][np.argsort(-perce)[:4]]


def bord(a, b, axe):
    """Écarts entre deux blocs voisins : b au nord (axe 1) ou à l'est (axe 0) de a."""
    o = 1 - axe
    def bouts(bl, lim):
        tout, sur = [], []
        for r in bl.routes:
            for q, noeud in ((r["P"][0], r["a"]), (r["P"][-1], r["b"])):
                x = float(str(noeud).split(",")[axe]) - (bl.j["bloc"][axe] * C + lim)
                if abs(q[axe] - lim) < 0.02:
                    tout.append([q[o], q[2], r["l"]]); sur.append(abs(x) > 1.5)   # un carrefour posé sur le bord n'a pas forcément de suite en face
        return np.array(tout), np.array(sur, bool)
    (A, sa), (B, sb) = bouts(a, C), bouts(b, 0.0)
    if not len(A) or not len(B):
        return dict(passages=0)
    e = []
    for M, sm, N in ((A, sa, B), (B, sb, A)):
        _, i = cKDTree(N[:, :2] * [1, 0.3]).query(M[:, :2] * [1, 0.3]); e.append(np.abs(M - N[i])[sm])
    e = np.concatenate(e)
    za, zb = (a.Z[-1], b.Z[0]) if axe == 1 else (a.Z[:, -1], b.Z[:, 0])
    return dict(passages=int(sa.sum()), en_face=int(sb.sum()), ecart_lateral_max=e[:, 0].max(), ecart_hauteur_max=e[:, 1].max(), largeur_max=e[:, 2].max(),
                relief_max=np.abs(za - zb).max(), relief_p99=np.percentile(np.abs(za - zb), 99))


def main():
    dossier = sys.argv[1]; noms = sys.argv[2:] or sorted(d for d in os.listdir(dossier) if os.path.exists(os.path.join(dossier, d, "d.bin")))
    B = {n: Bloc(dossier, n) for n in noms}; rate = []
    dit = lambda d: ", ".join(f"{k} {v:.3f}" if isinstance(v, float) else f"{k} {v}" for k, v in d.items())
    for n, b in B.items():
        if not b.routes:
            print(n, "sans route"); continue
        p = profils(b); s, pires, perces = surface(b)
        print(f"{n} profils : {dit(p)}\n{n} surface : {dit(s)}\n   pires écarts {pires.round(0).tolist()} ; terrain le plus haut {perces.round(0).tolist()}")
        if p["courbure_max"] > 0.03: rate.append(f"{n} courbure")
        if p["pente_max"] > 0.40: rate.append(f"{n} pente")            # au-delà, la rue doit être un escalier (meta.escaliers), hors du réseau
        if s["ecart_p99"] > 0.05: rate.append(f"{n} écart surface")
        if s["perce_pct"] > 0.2: rate.append(f"{n} terrain")
    for n, a in B.items():
        ix, iy = map(int, n.split("_"))
        for axe, v in ((0, f"{ix + 1}_{iy}"), (1, f"{ix}_{iy + 1}")):
            if v in B:
                d = bord(a, B[v], axe); print(f"bord {n} / {v} : {dit(d)}")
                if d["passages"] and (d["ecart_hauteur_max"] > 0.05 or d["ecart_lateral_max"] > 0.05): rate.append(f"bord {n} {v}")
    print("SEUILS DÉPASSÉS : " + ", ".join(rate) if rate else "tous les seuils sont tenus")
    sys.exit(1 if rate else 0)


if __name__ == "__main__":
    main()
