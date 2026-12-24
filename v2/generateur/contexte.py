"""Contexte d'un bloc de 2 km : données, relief, photo, accumulateurs de maillage.
Coordonnées locales au bloc (x est, y nord, mètres), z = altitude NGF absolue. Voir v2/CONTRAT.md."""
import json, math, os, sys, time
import numpy as np
import shapely
from shapely.geometry import shape, box
from scipy import ndimage as ndi

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(ICI))
COTE = 2000                                                    # côté du bloc, en m
MARGE = 150                                                    # marge de données autour du bloc, en m
PAS = 5.0                                                      # pas de la grille de relief finale
N = int(COTE / PAS) + 1
NT = 4                                                         # 4 x 4 tuiles de 500 m
TS = COTE / NT
T0 = time.time()


def journal(*a):
    print(f"[{time.time() - T0:6.1f}s]", *a, flush=True)


def lineaire(col):
    return np.clip(np.asarray(col, float), 0, 1)


class Ctx:
    def __init__(self, donnees, communs, ix, iy):
        self.D, self.COM, self.ix, self.iy = donnees, communs, int(ix), int(iy)
        self.COTE, self.MARGE, self.PAS, self.N, self.NT, self.TS = COTE, MARGE, PAS, N, NT, TS
        self.XO, self.YO = self.ix * COTE, self.iy * COTE
        self.cadre = box(0, 0, COTE, COTE)                      # le bloc
        self.cadre_m = box(-MARGE, -MARGE, COTE + MARGE, COTE + MARGE)
        self.rng = np.random.default_rng(self.ix * 100003 + self.iy)
        self.journal = journal
        self._couches = {}
        self.acc = {}                                           # couche -> (i, j) -> listes
        self.meta = {}                                          # clés ajoutées au JSON du bloc
        self.binaires = {}                                      # clé -> tableau numpy à ranger dans d.bin (la clé du JSON recevra sa référence)
        self.leger = {}                                         # contenu de l.bin
        self.occ = np.zeros((COTE, COTE), bool)                 # obstacles, 1 m, ligne 0 = nord
        self.sol = np.zeros((COTE // 2, COTE // 2), np.uint8)   # nature du sol, 2 m, ligne 0 = nord
        self._charge_rasters()

    # ---- données vecteur ----
    def couche(self, nom, commun=False):
        """Objets de la couche `nom` (fichier <nom>.geojson du bloc, ou des données communes) qui touchent le bloc et sa marge :
        liste de (géométrie shapely en coordonnées locales, propriétés). Liste vide si la couche n'existe pas."""
        cle = (nom, commun)
        if cle not in self._couches:
            f = os.path.join(self.COM if commun else self.D, nom + ".geojson")
            res = []
            if os.path.exists(f):
                for o in json.load(open(f)).get("features", []):
                    if not o.get("geometry"):
                        continue
                    try:
                        g = shapely.transform(shape(o["geometry"]), lambda c: c - np.array([self.XO, self.YO, 0.0])[: c.shape[1]], include_z=shape(o["geometry"]).has_z)
                    except Exception:
                        continue
                    if g.is_empty or not g.intersects(self.cadre_m):
                        continue
                    res.append((g, o.get("properties") or {}))
            self._couches[cle] = res
        return self._couches[cle]

    def reel(self, p):
        """Ce que les fichiers publics savent du bâtiment BD TOPO de propriétés p (voir reels.py), ou None."""
        import reels
        self._reels = getattr(self, "_reels", None) or reels.Tables(self.COM)
        return self._reels.reel(p)

    def parcelle_publique(self, idu):
        """Groupe du propriétaire d'une parcelle publique (1 État, 2 Région, 3 Département, 4 Commune, 9 établissement public), 0 si elle est privée ou inconnue."""
        self.reel({})
        g = self._reels.parcelle(idu)
        return g if g != 5 else 0

    def dedans(self, x, y):
        """Le point appartient à ce bloc (bord ouest et sud inclus)."""
        return 0 <= x < COTE and 0 <= y < COTE

    def alea(self, x, y, sel=0):
        """Générateur aléatoire tiré des coordonnées absolues : même résultat des deux côtés d'un bord."""
        return np.random.default_rng([int(round((x + self.XO) * 10)) & 0xFFFFFFFF, int(round((y + self.YO) * 10)) & 0xFFFFFFFF, sel])

    # ---- rasters ----
    def _charge_rasters(self):
        m = MARGE
        self.mnt = np.load(os.path.join(self.D, "v_mnt.npy")).astype(np.float32)          # 1 m, marge comprise, ligne 0 = nord
        self.mns = np.load(os.path.join(self.D, "v_mns.npy")).astype(np.float32)          # 0,5 m, marge comprise
        assert self.mnt.shape == (COTE + 2 * m,) * 2, self.mnt.shape
        assert self.mns.shape == (2 * (COTE + 2 * m),) * 2, self.mns.shape
        self.mnt[~np.isfinite(self.mnt) | (self.mnt < -50)] = 0.0
        self.mns[~np.isfinite(self.mns) | (self.mns < -50)] = 0.0
        self.mnh = np.clip(self.mns - np.repeat(np.repeat(self.mnt, 2, 0), 2, 1), 0, None)  # hauteur du sursol, 0,5 m (relief d'origine : un tablier n'est pas un arbre)
        import relief_ponts
        n, pire = relief_ponts.corrige(self)
        if n:
            journal(f"relief remis sous {n} ponts, jusqu'à {pire:.1f} m plus bas")
        self.mnt_s = ndi.gaussian_filter(self.mnt, 1.5)
        p = os.path.join(self.D, "v_photo.npy")
        self.photo = np.load(p) if os.path.exists(p) else np.full((COTE + 2 * m, COTE + 2 * m, 3), 128, np.uint8)  # 1 m, marge comprise
        xs = np.arange(N) * PAS
        self.gx, self.gy = np.meshgrid(xs, xs)
        P = np.column_stack([self.gx.ravel(), self.gy.ravel()])
        self.Z = self.zsol(P).reshape(N, N)                      # relief final, modifié par les modules dans preparer()

    def _ech(self, a, P, res, ordre=1):
        """Échantillonne le raster `a` (marge comprise, ligne 0 = nord, `res` m par pixel) aux points locaux P (n, 2)."""
        P = np.atleast_2d(np.asarray(P, float))
        r = (COTE + MARGE - P[:, 1]) / res - 0.5
        c = (P[:, 0] + MARGE) / res - 0.5
        return ndi.map_coordinates(a, [np.clip(r, 0, a.shape[0] - 1), np.clip(c, 0, a.shape[1] - 1)], order=ordre, mode="nearest")

    def zsol(self, P):
        """Altitude du terrain naturel (LiDAR, lissée sur 1,5 m) aux points locaux P (n, 2). Valable dans la marge."""
        return self._ech(self.mnt_s, P, 1.0)

    def zsurf(self, P):
        """Altitude de la surface laser (toits, arbres, tabliers de ponts)."""
        return self._ech(self.mns, P, 0.5)

    def z(self, P):
        """Altitude du relief FINAL affiché (grille de 5 m, après aplanissement). Même interpolation que le jeu : bilinéaire."""
        P = np.atleast_2d(np.asarray(P, float))
        return ndi.map_coordinates(self.Z, [np.clip(P[:, 1] / PAS, 0, N - 1), np.clip(P[:, 0] / PAS, 0, N - 1)], order=1, mode="nearest")

    def z1(self, x, y):
        return float(self.z([[x, y]])[0])

    def hobj(self, x, y, k=1):
        """Hauteur médiane du sursol autour du point (fenêtre de 2k+1 pixels de 0,5 m)."""
        r, c = int((COTE + MARGE - y) * 2), int((x + MARGE) * 2)
        w = self.mnh[max(0, r - k):r + k + 1, max(0, c - k):c + k + 1]
        return float(np.median(w)) if w.size else 0.0

    def teinte(self, x, y, k=1):
        """Couleur moyenne de la photo (0..1) dans une fenêtre de 2k+1 m."""
        r, c = int(COTE + MARGE - y), int(x + MARGE)
        w = self.photo[max(0, r - k):r + k + 1, max(0, c - k):c + k + 1]
        return w.reshape(-1, 3).mean(axis=0) / 255.0 if w.size else np.array([0.5, 0.5, 0.5])

    # ---- maillages ----
    def ajoute(self, couche, tri, col=None, uv=None, sty=None, ancre=None):
        """Ajoute des triangles à une couche. tri (n, 3, 3) en local (x, y, z). col : (3,), (n, 3) ou (n, 3, 3), 0..1 sRGB.
        uv : (n, 3, 2). sty : entier, (n,) ou (n, 3). ancre (x, y) : range tout le lot dans une seule tuile (objet entier)."""
        tri = np.asarray(tri, np.float64).reshape(-1, 3, 3)
        n = len(tri)
        if not n:
            return
        if col is not None:
            col = np.asarray(col, np.float32)
            col = np.broadcast_to(col, (n, 3, 3)) if col.ndim == 1 else np.broadcast_to(col[:, None, :], (n, 3, 3)) if col.ndim == 2 else col.reshape(n, 3, 3)
        if uv is not None:
            uv = np.asarray(uv, np.float32).reshape(n, 3, 2)
        if sty is not None:
            sty = np.asarray(sty)
            sty = np.broadcast_to(sty, (n, 3)) if sty.ndim == 0 else np.broadcast_to(sty[:, None], (n, 3)) if sty.ndim == 1 else sty.reshape(n, 3)
        if ancre is not None:
            ti = np.full(n, min(NT - 1, max(0, int(ancre[0] // TS)))); tj = np.full(n, min(NT - 1, max(0, int(ancre[1] // TS))))
        else:
            ti = np.clip((tri[:, :, 0].mean(1) // TS).astype(int), 0, NT - 1); tj = np.clip((tri[:, :, 1].mean(1) // TS).astype(int), 0, NT - 1)
        d = self.acc.setdefault(couche, {})
        for k in np.unique(ti * NT + tj):
            m = (ti * NT + tj) == k
            t = d.setdefault((int(k // NT), int(k % NT)), dict(pos=[], col=[], uv=[], sty=[]))
            t["pos"].append(tri[m])
            t["col"].append(np.ones((m.sum(), 3, 3), np.float32) if col is None else col[m])
            t["uv"].append(None if uv is None else uv[m])
            t["sty"].append(None if sty is None else sty[m])

    def plateau(self, geom):
        """Masque booléen 1 m (ligne 0 = nord) des pixels du bloc couverts par une géométrie ou une liste de géométries."""
        from rasterio import features
        from rasterio.transform import from_origin
        gs = [g for g in (geom if isinstance(geom, (list, tuple)) else [geom]) if g is not None and not g.is_empty]
        if not gs:
            return np.zeros((COTE, COTE), bool)
        return features.rasterize([(g, 1) for g in gs], out_shape=(COTE, COTE), transform=from_origin(0, COTE, 1, 1), fill=0, dtype="uint8") > 0

    def peint_sol(self, geom, classe, partout=False):
        """Écrit une nature de sol (2 m par pixel) sous une géométrie ou une liste de géométries."""
        from rasterio import features
        from rasterio.transform import from_origin
        gs = [g for g in (geom if isinstance(geom, (list, tuple)) else [geom]) if g is not None and not g.is_empty]
        if gs:
            m = features.rasterize([(g, 1) for g in gs], out_shape=self.sol.shape, transform=from_origin(0, COTE, 2, 2), fill=0, dtype="uint8", all_touched=partout) > 0
            self.sol[m] = classe


# ---- formes simples ----
def boite(c, s, cap=0.0):
    """Parallélépipède centré en c (x, y, z), dimensions s (long, large, haut), tourné de cap. Renvoie (12, 3, 3)."""
    x, y, z = np.array(s, float) / 2
    v = np.array([[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]])
    f = np.array([[0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7], [4, 5, 6], [4, 6, 7], [0, 2, 1], [0, 3, 2]])
    ca, sa = math.cos(cap), math.sin(cap)
    v[:, :2] = v[:, :2] @ np.array([[ca, sa], [-sa, ca]])
    return (v + np.asarray(c, float))[f]


def cylindre(x, y, z0, z1, r0, r1, n=8, chapeau=True):
    a = np.linspace(0, 2 * np.pi, n + 1)
    b = np.column_stack([x + r0 * np.cos(a), y + r0 * np.sin(a), np.full(n + 1, z0)])
    h = np.column_stack([x + r1 * np.cos(a), y + r1 * np.sin(a), np.full(n + 1, z1)])
    t = [np.stack([b[:-1], b[1:], h[1:]], 1), np.stack([b[:-1], h[1:], h[:-1]], 1)]
    if chapeau and r1 > 1e-3:
        t.append(np.stack([np.tile([x, y, z1], (n, 1)), h[:-1], h[1:]], 1))
    return np.concatenate(t)


def quads(a, b, c, d):
    """Quadrilatères a-b-c-d (tableaux (n, 3)) en triangles (2n, 3, 3)."""
    return np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])


def triangule(poly):
    """Triangule un polygone shapely (trous compris) : (n, 3, 2), sens trigonométrique."""
    import mapbox_earcut as earcut
    from shapely.geometry.polygon import orient
    res = []
    for q in (poly.geoms if hasattr(poly, "geoms") else [poly]):
        if q.geom_type != "Polygon" or q.is_empty or q.area < 1e-3:
            continue
        q = orient(q, 1.0)
        an = [np.asarray(q.exterior.coords)[:-1, :2]] + [np.asarray(h.coords)[:-1, :2] for h in q.interiors]
        P = np.vstack(an)
        F = earcut.triangulate_float64(P, np.cumsum([len(a) for a in an]).astype(np.uint32)).reshape(-1, 3)
        T = P[F]
        s = (T[:, 1, 0] - T[:, 0, 0]) * (T[:, 2, 1] - T[:, 0, 1]) - (T[:, 1, 1] - T[:, 0, 1]) * (T[:, 2, 0] - T[:, 0, 0])
        T[s < 0] = T[s < 0][:, ::-1]
        res.append(T)
    return np.concatenate(res) if res else np.zeros((0, 3, 2))


def hexa(h):
    return np.array([int(h[k:k + 2], 16) / 255 for k in (1, 3, 5)])
