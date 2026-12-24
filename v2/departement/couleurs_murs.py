"""Couleur vraie des murs du département, d'après les photos de rue Panoramax (mesurées, jamais utilisées comme texture).

  python couleurs_murs.py <communs>                          lancé par communs.py : étalonne le relevé et écrit <communs>/couleurs_murs.npz (couleur propre des bâtiments vus)
  python couleurs_murs.py table <dossier> [<dossier>...]     range les facades_*.jsonl de couleurs_photos.py dans releves/teintes_*.csv.gz (à la main, après un nouveau relevé)
  python couleurs_murs.py palettes                           refait v2/generateur/donnees66/palettes_murs.json (territoire, classe, matière -> teintes et fréquences)
  python couleurs_murs.py verifie [sortie.json]              étalonnage par bâtiments vus deux fois, puis essai sur des bâtiments mis de côté

Étalonnage. La photo donne la couleur du mur multipliée par la lumière et par les réglages de l'appareil. En logarithme de R/G et de B/G, cela s'ajoute :
  mur lu = mur vrai + décalage de l'appareil + part * (chaussée lue - chaussée vraie - décalage) + ombre (seulement quand on ne voit pas de chaussée à l'ombre)
La chaussée est la mire : un enrobé vieilli est presque neutre (ENROBE). La part et l'effet de l'ombre sont appris sur les bâtiments vus sur plusieurs photos, appareil par appareil quand ils sont assez nombreux.
La clarté ne vient que des murs au soleil, rapportée à celle de la chaussée au soleil ; un mur vu seulement à l'ombre n'a pas de clarté propre (il prend celle de sa teinte)."""
import collections, csv, glob, gzip, json, math, os, sys
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
REL = os.path.join(ICI, "releves"); DON = os.path.join(ICI, "..", "generateur", "donnees66")
ENROBE = (0.040, -0.075)                                       # ln(R/G), ln(B/G) linéaires d'un enrobé vieilli : sRGB (103, 101, 97)
RHO_ROUTE, RHO_BLANC = 0.15, 0.80                              # part de lumière renvoyée par un enrobé vieilli et par un mur blanc
CLASSES = ("ancien", "moderne", "recent", "contemporain", "immeuble", "activite", "annexe")
MATIERES = ("enduit", "pierre")
GROUPES = dict(plaine="plaine", perpignan="plaine", balneaire="cote", cote_vermeille="cote", fenouilledes_agly="collines", aspres_alberes="collines", vallespir="montagne", conflent="montagne", cerdagne_capcir="montagne")
TERRITOIRES = tuple(GROUPES)
GRAIN_PIERRE = 3.2                                             # rugosité vue au-delà de laquelle le mur est de pierre, de galets ou de brique apparente


# ---------- couleurs ----------
def _lin(c):
    c = np.asarray(c, float); return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4)


def _srgb(c):
    c = np.clip(np.asarray(c, float), 0, None); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


M = np.array([[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]]); BLANC = np.array([0.95047, 1.0, 1.08883]); MI = np.linalg.inv(M)


def lab2lin(L):
    L = np.asarray(L, float); fy = (L[..., 0] + 16) / 116; f = np.stack([fy + L[..., 1] / 500, fy, fy - L[..., 2] / 200], -1)
    return np.maximum((np.where(f > 6 / 29, f ** 3, 3 * (6 / 29) ** 2 * (f - 4 / 29)) * BLANC) @ MI.T, 1e-5)


def lin2lab(c):
    t = (np.asarray(c, float) @ M.T) / BLANC; f = np.where(t > (6 / 29) ** 3, np.cbrt(t), t / (3 * (6 / 29) ** 2) + 4 / 29)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def lab2srgb(L):
    return np.clip(_srgb(lab2lin(L)), 0, 1)


def srgb2lab(c):
    return lin2lab(_lin(c))


def chroma(L):
    """ln(R/G) et ln(B/G) en lumière linéaire."""
    c = lab2lin(L); return np.stack([np.log(c[..., 0] / c[..., 1]), np.log(c[..., 2] / c[..., 1])], -1)


def teinte(uv, clarte=80.0):
    """Lab de clarté donnée ayant les rapports uv."""
    uv = np.asarray(uv, float); c = np.stack([np.exp(uv[..., 0]), np.ones(uv.shape[:-1]), np.exp(uv[..., 1])], -1); Y = c @ M[1]; y = ((np.asarray(clarte, float) + 16) / 116) ** 3
    return lin2lab(c * (y / Y)[..., None])


# ---------- table du relevé ----------
CH_P = ("photo", "appareil", "auteur", "date", "x", "y", "territoire", "accord", "route", "route_ombre", "trottoir")
CH_F = ("photo", "cle", "x", "y", "cap", "dist", "incidence", "part", "brule", "grain", "clot", "t1", "t2", "pied", "annee", "usage", "nature", "h", "aire", "logements", "murs", "z", "n")


def _t(q):
    return " ".join(str(v) for v in q) if q else ""


def table(dossiers):
    P, F, vus = [], [], set()
    for d in dossiers:
        for f in sorted(glob.glob(os.path.join(d, "**", "facades_*.jsonl"), recursive=True)):
            for l in open(f, encoding="utf-8"):
                r = json.loads(l)
                if r["photo"] in vus or not r["facades"]:
                    continue
                vus.add(r["photo"]); k = len(P); rt = sorted((t for t in r.get("route") or [] if t[3] > 0.1), key=lambda t: -t[0]); deux = len(rt) > 1 and rt[0][0] - rt[-1][0] > 14     # chaussée au soleil et chaussée à l'ombre
                rt = rt if deux else sorted(rt, key=lambda t: -t[3])[:1]
                P.append([r["photo"], r["appareil"] or "", (r["auteur"] or "").split("@")[0], r["date"], r["x"], r["y"], r["territoire"], r["accord"][1], _t(rt[0]) if rt else "", _t(rt[-1]) if deux else "", _t(r["trottoir"][0]) if r.get("trottoir") else ""])
                for q in r["facades"]:
                    haut = max(v[0] for v in q["teintes"] if v[3] > 0.1 or v is q["teintes"][0]); t = sorted(q["teintes"], key=lambda v: -v[3] * min(1.0, max(0.15, (v[0] + 4) / max(24.0, 0.75 * haut))))      # un feuillage ou un porche sombre peut couvrir plus de façade que le mur
                    F.append([k, "".join(c for c in q["cleabs"] if c.isdigit()), q["cx"], q["cy"], q["cap_mur"], q["dist"], q["incidence"], q["part"], q["brule"], q["grain"] or "", q["clot"], _t(t[0]), _t(t[1]) if len(t) > 1 else "",
                              _t(q["pied"][0]) if q["pied"] else "", q["annee"] or "", q["usage"] or "", q["nature"] or "", q["h"] or q["hauteur"], q["aire"], q["logements"] or "", str(q["murs"] or "")[:1], q["z"], q["n"]])
    os.makedirs(REL, exist_ok=True)
    for nom, ch, L in (("teintes_photos", CH_P, P), ("teintes_facades", CH_F, F)):
        with gzip.GzipFile(os.path.join(REL, nom + ".csv.gz"), "wb", mtime=0) as g:
            g.write("\n".join([";".join(ch)] + [";".join(str(v).replace(";", ",") for v in l) for l in L]).encode())
    print(len(P), "photos,", len(F), "façades,", len({f[1] for f in F}), "bâtiments")


def _lit(nom):
    with gzip.open(os.path.join(REL, nom + ".csv.gz"), "rt", encoding="utf-8") as f:
        return list(csv.DictReader(f, delimiter=";"))


def _f(s, d=np.nan):
    try:
        return float(s)
    except (TypeError, ValueError):
        return d


def _v(s, n=5):
    q = [float(v) for v in s.split()] if s else []; return (q + [np.nan] * n)[:n]


def soleil(date, lat=42.6, lon=2.6):
    """Hauteur et cap du soleil (degrés) à la date UTC, à un degré près."""
    import datetime
    t = datetime.datetime.fromisoformat(date[:19]); j = t.timetuple().tm_yday + (t.hour + t.minute / 60) / 24; g = 2 * math.pi * (j - 1) / 365
    dec = 0.006918 - 0.399912 * math.cos(g) + 0.070257 * math.sin(g) - 0.006758 * math.cos(2 * g) + 0.000907 * math.sin(2 * g); eq = 229.18 * (0.000075 + 0.001868 * math.cos(g) - 0.032077 * math.sin(g) - 0.014615 * math.cos(2 * g) - 0.040849 * math.sin(2 * g))
    H = math.radians((t.hour * 60 + t.minute + eq + 4 * lon) / 4 - 180); la = math.radians(lat); s = math.sin(la) * math.sin(dec) + math.cos(la) * math.cos(dec) * math.cos(H); el = math.asin(s)
    return math.degrees(el), math.degrees(math.atan2(-math.sin(H), math.tan(dec) * math.cos(la) - math.sin(la) * math.cos(H))) % 360


def classe(annee, usage, nature, h, aire, logements):
    """Classe d'un bâtiment d'après la BD TOPO : les mêmes que celles du générateur (batiments_couleurs.classe). None si l'âge manque."""
    if usage in ("Industriel", "Commercial et services", "Agricole") and aire > 240 or "Industriel" in nature or nature == "Serre":
        return "activite" if not annee or annee >= 1949 else "ancien"
    if usage in ("Annexe",) and aire < 75:
        return "annexe"
    if not annee:
        return None
    if annee >= 1949 and (logements >= 6 and h > 6.5 or h > 8.2 and aire > 170):
        return "immeuble"
    return "ancien" if annee < 1949 else "moderne" if annee < 1990 else "recent" if annee < 2012 else "contemporain"


class Releve:
    """Le relevé en tableaux, une ligne par façade vue."""

    def __init__(self, communs=None):
        P, F = _lit("teintes_photos"), _lit("teintes_facades"); self.P = P; n = len(F); c = lambda k: np.array([_f(f[k]) for f in F])
        self.photo = np.array([int(f["photo"]) for f in F]); self.cle = np.array([int(f["cle"]) for f in F], np.uint64); self.x, self.y, self.cap, self.dist, self.inc, self.part, self.brule, self.grain, self.h, self.aire, self.z = (c(k) for k in ("x", "y", "cap", "dist", "incidence", "part", "brule", "grain", "h", "aire", "z"))
        self.t1, self.t2, self.pied = (np.array([_v(f[k]) for f in F]) for k in ("t1", "t2", "pied")); self.annee = np.array([int(_f(f["annee"], 0)) for f in F]); self.murs = np.array([f["murs"] for f in F])
        self.usage, self.nature, self.logements = [f["usage"] for f in F], [f["nature"] for f in F], np.array([_f(f["logements"], 0) for f in F])
        if communs and os.path.exists(os.path.join(communs, "batiments_reels.npz")):          # l'âge manque dans la BD TOPO : fichiers fonciers et diagnostics
            T = np.load(os.path.join(communs, "batiments_reels.npz")); k = np.clip(np.searchsorted(T["cle"], self.cle), 0, len(T["cle"]) - 1); ok = (T["cle"][k] == self.cle) & (self.annee == 0); self.annee[ok] = T["annee"][k][ok]
        self.classe = np.array([classe(a, u, q, h, s, l) or "" for a, u, q, h, s, l in zip(self.annee, self.usage, self.nature, self.h, self.aire, self.logements)])
        self.ter = np.array([P[p]["territoire"] for p in self.photo]); self.accord = np.array([_f(P[p]["accord"]) for p in self.photo])
        app = [f"{p['appareil']}|{p['auteur']}" for p in P]; nb = collections.Counter(app[p] for p in self.photo); self.noms = [a for a, k in nb.most_common() if k >= 60] + ["autres"]; self.app_p = np.array([self.noms.index(a) if a in self.noms else len(self.noms) - 1 for a in app])
        self.app = self.app_p[self.photo]; self.route, self.route2 = (np.array([_v(p[k]) for p in P]) for k in ("route", "route_ombre")); S = np.array([soleil(p["date"]) if len(p["date"]) > 15 else (np.nan, np.nan) for p in P]); self.haut = S[:, 0]
        el, az = np.radians(S[self.photo, 0]), np.radians(S[self.photo, 1]); self.cos = np.nan_to_num(np.cos(el) * np.cos(az - np.radians(self.cap)))       # éclairement direct du mur
        self.cos[~(self.haut[self.photo] > 4)] = 0

    # ---------- étalonnage ----------
    def etalonne(self, dit=print):
        """Rapports vrais uv de chaque façade (n, 2), poids, et de quoi dire ce que l'étalonnage vaut."""
        E = np.array(ENROBE); y = chroma(self.t1[:, :3]); na = len(self.noms); D = np.zeros((na, 2)); mire = lambda q: np.isfinite(q[:, 0]) & (q[:, 0] > 8) & (q[:, 0] < 93) & (np.hypot(q[:, 1], q[:, 2]) * 96 / (q[:, 0] + 16) < 26) & (q[:, 3] > 0.1)
        sur, sur2 = mire(self.route), mire(self.route2); r, r2 = (chroma(np.nan_to_num(q[:, :3], nan=50.0)) for q in (self.route, self.route2))
        for a in range(na):
            k = sur & (self.app_p == a); D[a] = np.median(r[k], 0) - E if k.sum() >= 12 else 0
        self.ombre = np.where(self.cos > 0.12, 0.0, 1.0); noir = (self.ombre > 0) & sur2[self.photo]; ref = np.where(noir[:, None], r2[self.photo], np.where(sur[self.photo][:, None], r[self.photo], E + D[self.app]))     # un mur à l'ombre se compare à la chaussée à l'ombre
        w = (ref - E - D[self.app]).clip(-0.5, 0.5); ombre = self.ombre * ~noir; ok = (self.t1[:, 3] > 0.12) & (self.brule < 0.6) & (self.t1[:, 0] > 8)
        poids = ok * np.sqrt(np.clip(self.t1[:, 3], 0, 1)) * np.clip((self.accord - 0.48) / 0.2, 0.05, 1) * np.clip(12 / np.maximum(self.dist, 6), 0.4, 1) * np.where(self.brule > 0.25, 0.5, 1.0) * np.where(self.t1[:, 0] < 20, 0.5, 1.0) + 1e-6
        # bâtiments vus sur plusieurs photos : un même mur doit donner une même couleur
        _, b = np.unique(self.cle, return_inverse=True); deux = np.bincount(b)[b] > 1; self.b = b
        uv = np.zeros_like(y); self.beta = []; self.gamma = []; self.D = D
        for v in range(2):
            z = y[:, v] - D[self.app, v]; X = np.concatenate([w[:, v:v + 1], np.eye(na)[self.app] * ombre[:, None], np.eye(na)[self.app]], 1); q = poids * deux; moy = lambda A: (np.stack([np.bincount(b, A[:, j] * q) for j in range(A.shape[1])], 1) / (np.bincount(b, q)[:, None] + 1e-9))[b]
            Xd, zd = X - moy(X), z - moy(z[:, None])[:, 0]; rob = np.ones(len(z)); reg = np.diag([2.0] + [4.0] * na + [8.0] * na)
            for _ in range(6):                                 # moindres carrés robustes : les paires mal recalées ne comptent presque plus
                Q = (q * rob)[:, None]; th = np.linalg.solve((Xd * Q).T @ Xd + reg, (Xd * Q).T @ zd); e = zd - Xd @ th; rob = 1 / (1 + (e / 0.06) ** 2)
            uv[:, v] = z - X @ th; self.beta.append(float(th[0])); self.gamma.append(th[1:1 + na]); D[:, v] += th[1 + na:]
        wp = np.where(sur[:, None], r - E - D[self.app_p], 0).clip(-0.5, 0.5); self.balance = -(D[self.app_p] + wp * np.array(self.beta))              # par photo : ce qu'il faut ajouter à ln(R/G) et ln(B/G) d'un mur au soleil
        self.uv, self.poids = uv, poids; self.gain = -np.stack([w[:, v] * self.beta[v] + self.gamma[v][self.app] * ombre + D[self.app, v] for v in range(2)], 1)     # à ajouter aux rapports lus sur la photo
        if dit:
            dit("part de la chaussée", [round(v, 2) for v in self.beta])
            for a in range(na):
                k = self.app == a; dit(f"  {self.noms[a][:44]:44s} {k.sum():6d} façades, décalage {D[a, 0]:+.3f} {D[a, 1]:+.3f}, ombre {self.gamma[0][a]:+.3f} {self.gamma[1][a]:+.3f}")
        self._clarte(sur, dit); return uv, poids

    def _clarte(self, sur, dit):
        """Clarté propre : lumière du mur rapportée à celle de la chaussée, toutes deux au soleil."""
        Y = lambda L: ((np.clip(L, 1, 100) + 16) / 116) ** 3; s = np.sin(np.radians(np.clip(self.haut, 4, 80)))[self.photo]; self.L = np.full(len(self.cle), np.nan)
        k = sur[self.photo] & (self.cos > 0.2) & (self.t1[:, 0] > 35) & (self.route[self.photo, 0] > 22) & (self.brule < 0.4); Em, Er = 0.80 * np.maximum(self.cos, 0) + 0.10, 0.80 * s + 0.20     # soleil direct + ciel (un mur en voit la moitié)
        q = np.log(Y(self.t1[:, 0]) / Y(self.route[self.photo, 0]) * Er / Em)
        # chaussée à l'ombre d'une maison alors que le mur est au soleil : rapport trop grand, écarté
        k &= np.isfinite(q) & (q < math.log(14)) & (q > 0)
        if k.sum() < 50:
            return
        h = np.quantile(q[k], 0.97); pente = math.log(RHO_BLANC / RHO_ROUTE) / max(h, 0.5); rho = RHO_ROUTE * np.exp(np.minimum(q, h) * min(pente, 1.0)); self.L[k] = (116 * np.cbrt(rho) - 16)[k]
        if dit:
            dit(f"clarté : {k.sum()} façades au soleil, rapport au blanc {h:.2f}, pente {pente:.2f}, clarté médiane {np.median(self.L[k]):.0f}")

    def batiments(self, garde=None):
        """Un enregistrement par bâtiment : clé, x, y, territoire, classe, matière, uv, clarté (nan si jamais vue au soleil), sûreté, nombre de vues."""
        k = np.arange(len(self.cle)) if garde is None else np.nonzero(garde)[0]; k = k[self.poids[k] > 1e-3]; o = k[np.argsort(self.cle[k], kind="stable")]; u, d = np.unique(self.cle[o], return_index=True); R = []
        for j in np.split(o, d[1:]):
            p = self.poids[j] * np.where(self.ombre[j] > 0, 0.6, 1.0); m = np.array([_mediane(self.uv[j, v], p) for v in range(2)]); L = self.L[j]; f = np.isfinite(L); g = self.grain[j][np.isfinite(self.grain[j])]; i = j[np.argmax(p)]
            pied = [chroma(self.pied[q, :3]) - chroma(self.t1[q, :3]) for q in j if np.isfinite(self.pied[q, 0]) and self.pied[q, 3] > 0.3]
            R.append((int(self.cle[i]), self.x[i], self.y[i], self.ter[i], self.classe[i], "pierre" if len(g) and np.median(g) > GRAIN_PIERRE else "enduit", m[0], m[1], float(np.median(L[f])) if f.any() else np.nan, float(p.sum()), len(j), float(np.hypot(*np.median(pied, 0))) if pied else np.nan))
        return R


def _mediane(v, p):
    o = np.argsort(v); c = np.cumsum(p[o]); return float(v[o][np.searchsorted(c, c[-1] / 2)])


def commons():
    """Façades de Collioure, Banyuls et Port-Vendres lues sur des photos de Wikimedia Commons (releves/teintes_commons.csv) : Panoramax n'y a presque pas de photos. Même forme que Releve.batiments()."""
    with open(os.path.join(REL, "teintes_commons.csv"), encoding="utf-8") as f:
        L = list(csv.DictReader(f, delimiter=";"))
    uv = chroma(np.array([[80.0, float(l["a80"]), float(l["b80"])] for l in L])); return [(0, 0.0, 0.0, "cote_vermeille", "ancien", "enduit", u[0], u[1], np.nan, 0.5, 1, np.nan) for u, l in zip(uv, L) if float(l["L"]) > 30]


def volets_comptes():
    """releves/volets.csv : façades regardées une à une. Une ligne par territoire et classe : façades vues, façades à volets battants, couleurs des volets, couleurs des portes et fenêtres (nom:nombre)."""
    V, n = {}, 0
    with open(os.path.join(REL, "volets.csv"), encoding="utf-8") as f:
        for l in csv.DictReader(f, delimiter=";"):
            c = lambda k: {q.split(":")[0].strip(): int(q.split(":")[1]) for q in l[k].split(",") if q.strip()}; m = int(l["facades"]); n += m
            for z in (l["territoire"], GROUPES[l["territoire"]], "tout"):
                for k in (l["classe"], "toutes"):
                    o = V.setdefault(z, {}).setdefault(k, [0, 0, {}, {}]); o[0] += m; o[1] += int(l["battants"])
                    for d, e in ((o[2], c("volets")), (o[3], c("menuiseries"))):
                        for a, b in e.items():
                            d[a] = d.get(a, 0) + b
    print("volets comptés sur", n, "façades"); return {z: {k: dict(vues=o[0], part_battants=round(o[1] / o[0], 2), battants=o[2], menuiseries=o[3]) for k, o in d.items() if o[0] >= 12 and o[3]} for z, d in V.items()}


def ab80(L):
    L = np.asarray(L, float); return L[..., 1:3] * (96 / (L[..., :1] + 16))


def clarte_de(uv, R):
    """Clarté la plus probable d'un mur d'après sa teinte : les murs colorés sont plus sombres que les murs pâles."""
    A = np.array([(r[6], r[7], r[8]) for r in R if np.isfinite(r[8])]); from numpy.linalg import lstsq
    if len(A) < 60:
        return lambda u: np.full(np.asarray(u).shape[:-1], 78.0)
    X = lambda u: np.stack([np.ones(len(u)), u[:, 0], u[:, 1], u[:, 0] ** 2, u[:, 1] ** 2], 1); t = lstsq(X(A[:, :2]), A[:, 2], rcond=None)[0]
    return lambda u: np.clip(X(np.atleast_2d(u)) @ t, 45, 92)


# ---------- palettes ----------
def groupes_de(lab, n, graine=1):
    """n teintes représentatives (des murs vrais, pas des moyennes) et leur part, par k-médoïdes."""
    q = np.column_stack([ab80(lab), 0.45 * lab[:, 0]]); r = np.random.default_rng(graine); n = min(n, len(q)); c = [int(np.argmin(((q - np.median(q, 0)) ** 2).sum(1)))]
    while len(c) < n:
        d = np.min(((q[:, None] - q[c][None]) ** 2).sum(-1), 1); c.append(int(r.choice(len(q), p=d / d.sum())) if d.sum() > 0 else int(r.integers(len(q))))
    m = q[c]
    for _ in range(25):
        a = ((q[:, None] - m[None]) ** 2).sum(-1).argmin(1); m = np.array([np.median(q[a == j], 0) if (a == j).any() else m[j] for j in range(n)])
    a = ((q[:, None] - m[None]) ** 2).sum(-1).argmin(1); S = []
    for j in range(n):
        k = np.nonzero(a == j)[0]
        if len(k):
            i = k[np.argmin(((q[k] - m[j]) ** 2).sum(1))]; S.append([round(len(k) / len(q), 4), *(round(float(v), 1) for v in lab[i])])
    return sorted(S, reverse=True)


def fait_palettes(R, mini=45, n=14):
    """{territoire: {classe: {matiere: [[part, L, a, b], ...]}}}, avec les rangs plus larges (« groupe », « tout ») où l'on se replie quand un territoire a trop peu de murs vus."""
    f = clarte_de(None, R); uv = np.array([(r[6], r[7]) for r in R]); L = np.array([r[8] for r in R]); L = np.where(np.isfinite(L), L, f(uv)); lab = teinte(uv, L); P, N = {}, {}
    ter, cl, ma = (np.array([r[k] for r in R]) for k in (3, 4, 5)); gr = np.array([GROUPES[t] for t in ter])
    for ou, zones in ((ter, TERRITOIRES), (gr, sorted(set(GROUPES.values()))), (np.full(len(R), "tout"), ("tout",))):
        for z in zones:
            for c in CLASSES + ("",):
                for m in MATIERES:
                    k = (ou == z) & ((cl == c) | (c == "")) & (ma == m)
                    if k.sum() >= (mini if m == "enduit" else 25):
                        P.setdefault(z, {}).setdefault(c or "toutes", {})[m] = groupes_de(lab[k], n if k.sum() > 150 else 10); N.setdefault(z, {}).setdefault(c or "toutes", {})[m] = int(k.sum())
    return P, N


def choisit(P, ter, c, m):
    """La palette la plus proche de la demande : territoire puis groupe puis département ; à chaque rang la classe, puis toutes."""
    for z in (ter, GROUPES.get(ter), "tout"):
        for k in (c, "toutes"):
            q = P.get(z, {}).get(k, {}).get(m)
            if q and (k == c or z == "tout" or z == ter and c in ("annexe",)):
                return q
    return P["tout"]["toutes"]["enduit"]


# ---------- essai sur des bâtiments mis de côté ----------
def verifie(sortie=None, communs=None):
    X = Releve(communs); X.etalonne(); brut = teinte(chroma(X.t1[:, :3])); vrai = teinte(X.uv); ok = X.poids > 0.15; o = np.argsort(X.cle, kind="stable"); d = [[], [], [], []]
    for j in np.split(o, np.nonzero(np.diff(X.cle[o]))[0] + 1):
        j = j[ok[j]]
        for a in range(len(j)):
            for b in range(a + 1, min(len(j), a + 4)):
                if X.photo[j[a]] != X.photo[j[b]]:
                    k = 0 if X.app[j[a]] == X.app[j[b]] else 2; d[k].append(np.hypot(*(brut[j[a], 1:] - brut[j[b], 1:]))); d[k + 1].append(np.hypot(*(vrai[j[a], 1:] - vrai[j[b], 1:])))
    S = dict(paires_meme_appareil=len(d[0]), brut=_m(d[0]), etalonne=_m(d[1]), paires_deux_appareils=len(d[2]), brut2=_m(d[2]), etalonne2=_m(d[3])); print(json.dumps(S))
    R = X.batiments(); r = np.random.default_rng(7); dehors = np.array([(q[0] * 2654435761 >> 7) % 4 == 0 for q in R]); A, B = [q for q, k in zip(R, dehors) if not k], [q for q, k in zip(R, dehors) if k]; P, N = fait_palettes(A); T = {}
    from scipy.spatial import cKDTree
    arbres = {}
    for c in CLASSES:
        k = [i for i, q in enumerate(A) if q[4] == c]
        if k:
            arbres[c] = (cKDTree([(A[i][1], A[i][2]) for i in k]), k)
    f = clarte_de(None, A)
    for q in B:
        if q[9] < 0.4 or not q[4]:
            continue
        v = teinte(np.array([q[6], q[7]]))[1:]; L = choisit(P, q[3], q[4], q[5]); p = np.array([l[0] for l in L]); e = np.array([ab80(np.array(l[1:])) for l in L]); tir = e[r.choice(len(L), p=p / p.sum())]; med = np.array([_mediane(e[:, j], p) for j in range(2)])
        ligne = [np.hypot(*(v - tir)), np.hypot(*(v - med)), np.hypot(*(v - (med + 0.6 * (tir - med))))]
        t, ks = arbres[q[4]]; dd, ii = t.query((q[1], q[2]), k=min(6, len(ks)), distance_upper_bound=250); vo = [A[ks[i]] for i, w in zip(np.atleast_1d(ii), np.atleast_1d(dd)) if np.isfinite(w)]
        if len(vo) >= 2:
            c = teinte(np.array([[w[6], w[7]] for w in vo]))[:, 1:]; ligne += [np.hypot(*(v - c[r.integers(len(c))])), np.hypot(*(v - np.median(c, 0)))]
        T.setdefault(q[3], []).append(ligne + [np.nan] * (5 - len(ligne)))
    S["mis_de_cote"] = {t: dict(n=len(L), tirage=_m([l[0] for l in L]), mediane=_m([l[1] for l in L]), resserre=_m([l[2] for l in L]), avec_voisins=int(np.isfinite([l[3] for l in L]).sum()), voisin=_m([l[3] for l in L]), voisins_mediane=_m([l[4] for l in L])) for t, L in T.items()}
    for t, l in S["mis_de_cote"].items():
        print(t, json.dumps(l))
    if sortie:
        json.dump(S, open(sortie, "w"), indent=1)


def _m(v):
    v = np.array(v, float); v = v[np.isfinite(v)]; return round(float(np.median(v)), 1) if len(v) else None


def balance(lieux, communs=None):
    """Ajoute à chaque lieu du face à face la correction de sa photo (« balance »), pour que la note compare des couleurs de mur et pas des réglages d'appareil."""
    X = Releve(communs); X.etalonne(None); n = {p["photo"]: k for k, p in enumerate(X.P)}; E = json.load(open(lieux, encoding="utf-8"))
    for e in E:
        if "panoramax" in e:
            a = f"{e.get('appareil')}|{e.get('auteur')}"; k = n.get(e["panoramax"]); v = X.balance[k] if k is not None else -X.D[X.noms.index(a)] if a in X.noms else [0, 0]; e["balance"] = [round(float(q), 3) for q in v]
    json.dump(E, open(lieux, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


def principal(communs):
    if not os.path.exists(os.path.join(REL, "teintes_facades.csv.gz")):
        return print("pas de relevé : palettes seules")
    X = Releve(communs); X.etalonne(); R = [r for r in X.batiments() if r[9] > 0.2]; uv = np.array([(r[6], r[7]) for r in R]); L = np.array([r[8] for r in R]); f = clarte_de(None, R)(uv); vue = np.isfinite(L); L = np.where(vue, 0.7 * np.nan_to_num(L) + 0.3 * f, f); lab = teinte(uv, L); o = np.argsort([r[0] for r in R])
    np.savez_compressed(os.path.join(communs, "couleurs_murs.npz"), cle=np.array([r[0] for r in R], np.uint64)[o], lab=np.round(lab[o] * 2).astype(np.int16), x=np.array([r[1] for r in R], np.float32)[o], y=np.array([r[2] for r in R], np.float32)[o],
                        classe=np.array([CLASSES.index(r[4]) if r[4] else 255 for r in R], np.uint8)[o], matiere=np.array([MATIERES.index(r[5]) for r in R], np.uint8)[o], surete=np.clip([r[9] * 50 for r in R], 0, 255).astype(np.uint8)[o], pied=np.nan_to_num(np.clip(np.array([r[11] for r in R]) * 200, 0, 255)).astype(np.uint8)[o])
    print(len(R), "bâtiments à couleur propre")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "table":
        table(a[1:])
    elif a[0] == "palettes":
        X = Releve(a[1] if len(a) > 1 else None); X.etalonne(); P, N = fait_palettes(X.batiments() + commons()); f = os.path.join(DON, "palettes_murs.json"); J = json.load(open(f, encoding="utf-8")) if os.path.exists(f) else {}; J.update(murs=P, vus=N, volets=volets_comptes(), groupes=GROUPES, _lisez_moi="Teintes des murs mesurées sur les photos de rue Panoramax (et Wikimedia Commons sur la Côte Vermeille) : murs[territoire][classe][matière] = [[part, L, a, b], ...], vus = nombre de murs ; volets comptés à l'oeil (departement/releves/volets.csv) ; ecran : courbe de rendu du jeu (essais/mesures/couleurs_ecran.py). Refait par v2/departement/couleurs_murs.py palettes."); json.dump(J, open(f, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":")); print(os.path.getsize(f), "octets")
    elif a[0] == "balance":
        balance(*a[1:])
    elif a[0] == "verifie":
        verifie(*a[1:])
    else:
        principal(os.path.abspath(a[0]))
