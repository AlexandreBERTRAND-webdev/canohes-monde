"""Couleur vraie des murs du département, d'après les photos de rue Panoramax (mesurées, jamais utilisées comme texture).

  python couleurs_murs.py <communs>                          lancé par communs.py : étalonne le relevé et écrit <communs>/couleurs_murs.npz (couleur propre des bâtiments vus)
  python couleurs_murs.py table <dossier> [<dossier>...]     range les facades_*.jsonl de couleurs_photos_b.py dans releves/teintes_*.csv.gz (à la main, après un nouveau relevé)
  python couleurs_murs.py matieres <empreintes_*.npz>       ajoute la matière vue (pierre ou enduit) à la table, après « table » (essais/mesures/matieres_lot.sh fait les empreintes)
  python couleurs_murs.py palettes                           refait v2/generateur/donnees66/palettes_murs.json (territoire, classe, matière -> teintes et fréquences)
  python couleurs_murs.py verifie [sortie.json]              étalonnage par bâtiments vus deux fois, puis essai sur des bâtiments mis de côté
  HORS=1 dans l'environnement : le quart des bâtiments mis de côté (hors()) n'entre ni dans les palettes ni dans la table ; sert à mesurer le jeu sur des maisons jamais vues (essais/mesures/hors_lot.sh)
  HORS=juge : sans les photos du face à face ni celles du même passage ; sert à noter le jeu sur des photos qu'il n'a jamais vues

Étalonnage. La photo donne la couleur du mur multipliée par la lumière et par les réglages de l'appareil. En logarithme de R/G et de B/G, cela s'ajoute :
  mur lu = mur vrai + décalage de l'appareil + part * (chaussée lue - chaussée vraie - décalage) + ombre (seulement quand on ne voit pas de chaussée à l'ombre)
La chaussée est la mire : un enrobé vieilli est presque neutre (ENROBE). La part et l'effet de l'ombre sont appris sur les bâtiments vus sur plusieurs photos, appareil par appareil quand ils sont assez nombreux.
Certains appareils (voitures de l'IGN) n'ont pas le même décalage dans les gris moyens et dans les blancs : la peinture blanche de la chaussée donne le second (PEINTURE).
La clarté d'un mur suit d'abord sa teinte (CLARTE : un mur rouge est sombre, un mur crème est clair), puis ce que les photos en disent : sur une même photo, à lumière égale, de combien il est plus clair ou plus sombre
que les autres murs de sa teinte. Rien n'est tiré au hasard.
Ce que toutes les façades d'une même promenade ont de trop en commun vient encore de l'appareil et du ciel : c'est ôté (Releve._passages).
Une photo dont la position reste incertaine de plusieurs mètres (« flou ») renseigne peu sur une maison mitoyenne étroite : son poids baisse d'autant."""
import collections, csv, glob, gzip, json, math, os, sys, zlib
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
REL = os.path.join(ICI, "releves"); DON = os.path.join(ICI, "..", "generateur", "donnees66")
ENROBE = (0.040, -0.075)                                       # ln(R/G), ln(B/G) linéaires d'un enrobé vieilli : sRGB (103, 101, 97)
PEINTURE = (0.018, -0.052)                                     # les mêmes rapports pour la peinture blanche usée de la chaussée (Lab 85 ; -0,3 ; 3)
CLARTE = dict(a=(-25, 0, 4, 10, 14, 20, 26, 36), L=(64, 85, 84, 75, 68, 59, 54, 44))      # clarté d'un mur selon son rouge (a à L = 80) : moyenne des contrastes lus sur les photos de rue et de 143 façades de quai lues une à une
CLASSES = ("ancien", "moderne", "recent", "contemporain", "immeuble", "activite", "annexe")
MATIERES = ("enduit", "pierre")
GROUPES = dict(plaine="g_plaine", perpignan="g_plaine", balneaire="g_cote", cote_vermeille="g_cote", fenouilledes_agly="g_collines", aspres_alberes="g_collines", vallespir="g_montagne", conflent="g_montagne", cerdagne_capcir="g_montagne")
TERRITOIRES = tuple(GROUPES)
PASSAGE = ((0.045, 0.5, 0.2, 0.35, 1.8), (0.10, 0.4, 0.2, 0.15, 1.0))      # ln(R/G), ln(B/G) : écart-type d'une lecture, puis variances (en parts de la sienne) de la promenade, de la photo, du quartier et du bâtiment
TROUVE, FAUX = 0.83, 0.05                                      # empreintes : pierres trouvées, et enduits pris pour de la pierre (recompte à l'oeil de 120 vieilles façades tirées au hasard dans le relevé du 25/12/2026, 60 dites de pierre et 60 dites enduites)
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


def vraisemblable(t, bleu=None):
    """Teintes de mur (Lab à clarté 80) débarrassées du bleu du ciel. Regardées à l'oeil, 80 façades lues bleues ou mauves (b sous 3) sont blanches, crème ou grises à l'ombre, sauf les vrais roses (a au-dessus de 9)
    et trois murs bleutés : un b trop bas est ramené entre 2 et 6, le mauve qui va avec est ôté, un vert franc est celui d'un store ou d'un arbre. « bleu » : murs dont le bleu est sûr (Releve.bleu), laissés tels quels."""
    t = np.array(t, float); a, b = t[..., 1], t[..., 2]; w = np.clip((6 - b) / 6, 0, 1); s = np.clip((a - 6) / 5, 0, 1); s = s * s * (3 - 2 * s); g = np.zeros(a.shape, bool) if bleu is None else np.asarray(bleu, bool)
    t[..., 1] = np.where(g, a, np.where(a > 1.5, a - w * (1 - s) * (a - 1.5), np.where(a < -2, -2 + 0.2 * (a + 2), a))); t[..., 2] = np.where((b < 6) & ~g, 6 - 4 * (1 - np.exp(-np.clip(6 - b, 0, None) / 5)), b)
    return t


def clarte(ab):
    """Clarté la plus probable d'un mur d'après sa teinte (a, b à L = 80)."""
    a, b = np.asarray(ab, float)[..., 0], np.asarray(ab, float)[..., 1]; return np.clip(np.interp(a, CLARTE["a"], CLARTE["L"]) - 0.3 * np.clip(b - 26, 0, None) - 1.2 * np.clip(-4 - b, 0, None), 38, 92)


# ---------- table du relevé ----------
CH_P = ("photo", "appareil", "auteur", "date", "x", "y", "territoire", "accord", "route", "route_ombre", "trottoir", "flou", "peinture", "juge")
CH_F = ("photo", "cle", "x", "y", "cap", "dist", "incidence", "part", "brule", "grain", "clot", "t1", "t2", "pied", "annee", "usage", "nature", "h", "aire", "logements", "murs", "z", "n", "point", "mitoyen", "longueur")


def _t(q):
    return " ".join(str(v) for v in q) if q else ""


def choisie(q):
    """Les deux teintes d'une façade, la plus probable pour le mur d'abord. Au-dessus de deux mètres de préférence : plus bas, une clôture ou un portail blanc cache souvent le mur."""
    def range_(T):
        haut = max(v[0] for v in T if v[3] > 0.1 or v is T[0]); return sorted(T, key=lambda v: -v[3] * min(1.0, max(0.15, (v[0] + 4) / max(24.0, 0.75 * haut))))      # un feuillage ou un porche sombre peut couvrir plus de façade que le mur
    H = q.get("hautes") or []; t = range_(H if H and H[0][3] > 0.2 else q["teintes"]); c = lambda v: math.hypot(v[1], v[2]) * 96 / (v[0] + 16)
    if len(t) > 1 and t[0][0] > 84 and c(t[0]) < 7 and c(t[1]) > 15 and t[1][0] > 62 and t[1][3] > 0.5 * t[0][3]:       # volets roulants ou stores blancs sur un mur de couleur franche (64 façades regardées : à parts voisines, c'est le mur)
        t[:2] = t[1], t[0]
    elif t[0][0] > 80 and c(t[0]) < 8:                         # clôture ou portail blanc devant un mur ocre ou orange : les nuances du mur, ensemble, tiennent autant de place (73 façades regardées ; un rouge de tuile ou de porte ne compte pas)
        for T in (t, q["teintes"]):
            F = [v for v in T if v[0] > 68 and c(v) > 20 and 60 < math.degrees(math.atan2(v[2], v[1])) < 83]; b = max(v[3] for v in T)
            if F and sum(v[3] for v in T if v[0] > 60 and c(v) > 18 and 60 < math.degrees(math.atan2(v[2], v[1])) < 83) > 0.5 * b:
                f = max(F, key=lambda v: v[3]); return [f] + [v for v in t if v != f][:2]
    return t


def du_juge():
    """Photos du face à face."""
    with open(os.path.join(ICI, "..", "essais", "mesures", "face_a_face_lieux.json"), encoding="utf-8") as f:
        return {e["panoramax"] for e in json.load(f) if "panoramax" in e}


def table(dossiers):
    import datetime
    P, F, vus, D, juge = [], [], set(), [], du_juge(); heure = lambda r: datetime.datetime.fromisoformat(r["date"][:19]).timestamp()
    for d in dossiers:
        for f in sorted(glob.glob(os.path.join(d, "**", "facades_*.jsonl"), recursive=True)):
            D += [json.loads(l) for l in open(f, encoding="utf-8")]
    passage = collections.defaultdict(list)
    for r in D:
        if r["photo"] in juge:
            passage[r.get("suite") or r["photo"]].append(heure(r))
    for r in D:
        if r["photo"] in vus or not r["facades"]:
            continue
        vus.add(r["photo"]); k = len(P); rt = sorted((t for t in r.get("route") or [] if t[3] > 0.1), key=lambda t: -t[0]); deux = len(rt) > 1 and rt[0][0] - rt[-1][0] > 14     # chaussée au soleil et chaussée à l'ombre
        rt = rt if deux else sorted(rt, key=lambda t: -t[3])[:1]; meme = r["photo"] in juge or any(abs(heure(r) - h) < 60 for h in passage.get(r.get("suite"), []))
        P.append([r["photo"], r["appareil"] or "", (r["auteur"] or "").split("@")[0], r["date"], r["x"], r["y"], r["territoire"], r.get("recouvre", r["accord"][1]), _t(rt[0]) if rt else "", _t(rt[-1]) if deux else "", _t(r["trottoir"][0]) if r.get("trottoir") else "", r.get("flou", ""), _t(r.get("peinture")), int(meme)])
        for q in r["facades"]:
            t = choisie(q)
            F.append([k, "".join(c for c in q["cleabs"] if c.isdigit()), q.get("fx", q["cx"]), q.get("fy", q["cy"]), q["cap_mur"], q["dist"], q["incidence"], q["part"], q["brule"], q["grain"] or "", q["clot"], _t(t[0]), _t(t[1]) if len(t) > 1 else "",
                      _t(q["pied"][0]) if q["pied"] else "", q["annee"] or "", q["usage"] or "", q["nature"] or "", q["h"] or q["hauteur"], q["aire"], q["logements"] or "", str(q["murs"] or "")[:1], q["z"], q["n"], int("fx" in q), q.get("mitoyen", ""), q["longueur"]])
    os.makedirs(REL, exist_ok=True)
    _range("teintes_photos", CH_P, P); _range("teintes_facades", CH_F, F)
    print(len(P), "photos, dont", sum(p[-1] for p in P), "prises au même passage que celles du juge,", len(F), "façades,", len({f[1] for f in F}), "bâtiments")


def matieres(empreintes):
    """Ajoute à la table la probabilité que la façade soit en pierre, en galets ou en brique apparente, apprise sur les façades regardées une à une (releves/matieres.csv, empreintes gardées dans matieres_empreintes.npz :
    elles viennent d'un relevé précédent) à partir des empreintes de matieres_photos.py."""
    from scipy.optimize import minimize
    D = [np.load(f) for f in empreintes]; J = np.load(os.path.join(REL, "matieres_empreintes.npz")); d = {k: np.concatenate([q[k] for q in D]) for k in ("cle", "entiere", "mur")}; n = {str(c): i for i, c in enumerate(d["cle"])}
    X = lambda q: np.concatenate([q["entiere"], 1.5 * q["mur"]], 1).astype(float); Z = X(d); m0 = Z.mean(0); Z = Z - m0; e0 = Z.std(); Z /= e0; nj = {str(c): i for i, c in enumerate(J["cle"])}
    with open(os.path.join(REL, "matieres.csv"), encoding="utf-8") as f:
        V = [(nj[l["facade"]], l["matiere"] == "pierre") for l in csv.DictReader(f, delimiter=";") if l["facade"] in nj]
    Zj = (X(J) - m0) / e0
    k, y = np.array([v[0] for v in V]), np.array([float(v[1]) for v in V]); A = np.column_stack([Zj[k], np.ones(len(k))]); q = np.where(y > 0, 0.5 / y.mean(), 0.5 / (1 - y.mean())); L2 = 40.0

    def apprend(g):
        def f(w):
            m = A[g] @ w; p = 1 / (1 + np.exp(-np.clip(m, -30, 30))); return float((q[g] * (np.logaddexp(0, m) - y[g] * m)).sum() + L2 * w[:-1] @ w[:-1] / 2), A[g].T @ (q[g] * (p - y[g])) + L2 * np.append(w[:-1], 0)
        return minimize(f, np.zeros(A.shape[1]), jac=True, method="L-BFGS-B", options=dict(maxiter=300)).x
    pli = np.random.default_rng(5).permutation(len(k)) % 8; m = np.zeros(len(k))
    for j in range(8):
        m[pli == j] = A[pli == j] @ apprend(pli != j)
    a, b = m[y > 0], m[y == 0]; print(f"{len(k)} façades étiquetées, {int(y.sum())} en pierre ; sur les plis mis de côté : aire sous la courbe {float((a[:, None] > b[None]).mean()):.3f}, pierres trouvées {float((a > 0).mean()):.2f}, enduits pris pour de la pierre {float((b > 0).mean()):.2f}")
    p = 1 / (1 + np.exp(-(np.column_stack([Z, np.ones(len(Z))]) @ apprend(np.ones(len(k), bool))))); P, F = _lit("teintes_photos"), _lit("teintes_facades"); vu = 0
    for f in F:
        i = n.get(f"{P[int(f['photo'])]['photo']}_{f['n']}"); f["pierre"] = "" if i is None else round(float(p[i]), 2); vu += i is not None
    _range("teintes_facades", list(CH_F) + ["pierre"], [[f[c] for c in (*CH_F, "pierre")] for f in F]); print(vu, "façades sur", len(F))


def _range(nom, ch, L):
    with gzip.GzipFile(os.path.join(REL, nom + ".csv.gz"), "wb", mtime=0) as g:
        g.write("\n".join([";".join(ch)] + [";".join(str(v).replace(";", ",") for v in l) for l in L]).encode())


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
        self.photo = np.array([int(f["photo"]) for f in F]); self.cle = np.array([int(f["cle"]) for f in F], np.uint64); self.x, self.y, self.cap, self.dist, self.inc, self.part, self.brule, self.grain, self.h, self.aire, self.z, self.clot = (c(k) for k in ("x", "y", "cap", "dist", "incidence", "part", "brule", "grain", "h", "aire", "z", "clot"))
        self.t1, self.t2, self.pied = (np.array([_v(f[k]) for f in F]) for k in ("t1", "t2", "pied")); self.annee = np.array([int(_f(f["annee"], 0)) for f in F]); self.murs = np.array([f["murs"] for f in F])
        self.usage, self.nature, self.logements = [f["usage"] for f in F], [f["nature"] for f in F], np.array([_f(f["logements"], 0) for f in F]); self.pierre = np.array([_f(f.get("pierre")) for f in F]); self.point = np.array([f.get("point") == "1" for f in F])      # x, y : point de la façade, sinon centre du bâtiment
        self.mitoyen, self.longueur, self.flou = np.array([_f(f.get("mitoyen"), 0) for f in F]), np.array([_f(f.get("longueur"), 10) for f in F]), np.array([_f(p.get("flou"), 2.5) for p in P]); self.peinture = np.array([_v(p.get("peinture") or "") for p in P]); self.juge = np.array([p.get("juge") == "1" for p in P])[self.photo]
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
        # second point d'étalonnage : la peinture de la chaussée. Entre les deux, le décalage suit la clarté lue
        plus = np.zeros_like(y); self.blanc = np.zeros((na, 4)); q = chroma(np.nan_to_num(self.peinture[:, :3], nan=80.0)); clair = np.isfinite(self.peinture[:, 0]) & (self.peinture[:, 0] < 97) & (self.peinture[:, 3] > 80) & sur
        for a in range(na):
            k = clair & (self.app_p == a)
            if k.sum() >= 25:
                l0, l1 = np.median(self.route[k, 0]), np.median(self.peinture[k, 0]); d1 = np.median(q[k] - r[k], 0) - np.array(PEINTURE) + E; f = self.app == a; self.blanc[a] = l0, l1, *d1; plus[f] = np.clip((self.t1[f, :1] - l0) / max(l1 - l0, 8), 0, 1.15) * d1
        y = y - plus; self.plus = plus
        w = (ref - E - D[self.app]).clip(-0.5, 0.5); ombre = self.ombre * ~noir; ok = (self.t1[:, 3] > 0.12) & (self.brule < 0.6) & (self.t1[:, 0] > 8)
        poids = ok * np.sqrt(np.clip(self.t1[:, 3], 0, 1)) * np.clip((self.accord - 0.48) / 0.2, 0.05, 1) * np.clip(12 / np.maximum(self.dist, 6), 0.4, 1) * np.where(self.brule > 0.25, 0.5, 1.0) * np.where(self.t1[:, 0] < 12, 0.05, np.where(self.t1[:, 0] < 20, 0.5, 1.0)) + 1e-6      # presque noir : une palissade, un bord d'image
        f = self.flou[self.photo]; self.sure = np.where(self.mitoyen > 0, np.array([math.erf(l / 2 / max(v, 0.3) / math.sqrt(2)) for l, v in zip(self.longueur, f)]), 1.0); poids = poids * self.sure ** 2      # chances que ce mur soit le bon, entre deux maisons accolées
        poids = poids * np.exp(-(np.maximum(np.abs(np.where(sur[self.photo][:, None], r[self.photo] - E - D[self.app], 0)).max(1) - 0.15, 0) / 0.2) ** 2)      # photo à la dominante folle (chaussée turquoise ou violette) : elle ne compte presque plus
        # deux sources pour la part de la chaussée et l'effet de l'ombre : les bâtiments vus sur plusieurs photos (un même mur doit donner une même couleur),
        # et l'ensemble des façades d'un territoire (les murs au soleil et les murs à l'ombre y sont en moyenne les mêmes : ce qui les sépare vient de la lumière)
        _, b = np.unique(self.cle, return_inverse=True); deux = np.bincount(b)[b] > 1; self.b = b
        uv = np.zeros_like(y); self.beta = []; self.gamma = []; self.D = D; ter = np.eye(len(TERRITOIRES))[[TERRITOIRES.index(t) for t in self.ter]]; o = ombre[:, None]
        for v in range(2):
            z = y[:, v] - D[self.app, v]; A = np.concatenate([w[:, v:v + 1], o, np.eye(na)[self.app] * o], 1); q = poids * deux; moy = lambda M_: (np.stack([np.bincount(b, M_[:, j] * q) for j in range(M_.shape[1])], 1) / (np.bincount(b, q)[:, None] + 1e-9))[b]
            P_ = np.concatenate([A, np.eye(na)[self.app]], 1); P_ = np.concatenate([P_ - moy(P_), 0 * ter], 1); G_ = np.concatenate([A, np.zeros((len(z), na)), ter], 1); X = np.concatenate([P_, G_]); Z = np.concatenate([z - moy(z[:, None])[:, 0], z]); Q0 = np.concatenate([q / 0.06 ** 2, poids / 0.15 ** 2]); sc = np.concatenate([np.full(len(z), 0.06), np.full(len(z), 0.15)])
            reg = np.diag([200.0, 200.0] + [300.0] * na + [500.0] * na + [1.0] * len(TERRITOIRES)); rob = np.ones(len(Z))
            for tour in range(10):                             # moindres carrés robustes : les paires mal recalées et les murs très colorés ne comptent presque plus (tolérance large d'abord : un appareil mal étalonné n'est pas une erreur)
                Q = (Q0 * rob)[:, None]; th = np.linalg.solve((X * Q).T @ X + reg, (X * Q).T @ Z); e = Z - X @ th; rob = 1 / (1 + (e / sc / max(1, 4 - tour)) ** 2)
            g = th[1] + th[2:2 + na]; d_ = th[2 + na:2 + 2 * na]; uv[:, v] = z - w[:, v] * th[0] - ombre * g[self.app] - d_[self.app]; self.beta.append(float(th[0])); self.gamma.append(g); D[:, v] += d_
        wp = np.where(sur[:, None], r - E - D[self.app_p], 0).clip(-0.5, 0.5); self.balance = -(D[self.app_p] + wp * np.array(self.beta))              # par photo : ce qu'il faut ajouter à ln(R/G) et ln(B/G) d'un mur au soleil
        uv -= (e := self._passages(uv, poids, dit))[self.photo]; self.balance -= e
        self.uv, self.poids = uv, poids; self.gain = -np.stack([w[:, v] * self.beta[v] + self.gamma[v][self.app] * ombre + D[self.app, v] for v in range(2)], 1) - plus - e[self.photo]     # à ajouter aux rapports lus sur la photo
        if dit:
            dit("part de la chaussée", [round(v, 2) for v in self.beta])
            for a in range(na):
                k = self.app == a; dit(f"  {self.noms[a][:44]:44s} {k.sum():6d} façades, décalage {D[a, 0]:+.3f} {D[a, 1]:+.3f}, ombre {self.gamma[0][a]:+.3f} {self.gamma[1][a]:+.3f}")
        t = teinte(uv)[:, 1:]; brut = ab80(self.t1); c = np.hypot(*t.T); self.bleu = (self.cos > 0.15) & (t[:, 1] < -5) & (t[:, 0] < 4) & (brut[:, 1] < -5) & (self.t1[:, 3] > 0.2) & ((c > 17) & (self.t1[:, 0] > 40) | (c > 8) & (self.t1[:, 0] > 62))      # vraies façades bleues : au soleil, et bleues déjà sur la photo
        o = np.argsort(self.photo, kind="stable")                  # à l'ombre, le ciel bleuit tous les murs : une façade bleue l'est nettement plus que ses voisines de la même photo
        for j in np.split(o, np.nonzero(np.diff(self.photo[o]))[0] + 1):
            j = j[(self.cos[j] <= 0.15) & (self.t1[j, 0] > 22) & (self.t1[j, 3] > 0.2)]
            for i in j if len(j) > 2 else ():
                v = j[self.cle[j] != self.cle[i]]
                if len(v) > 1 and brut[i, 1] < -20 and brut[i, 1] - np.median(brut[v, 1]) < -14 and t[i, 1] < -15 and t[i, 0] < 5 and self.sure[i] > 0.5:
                    self.bleu[i] = True
        self._clarte(dit); return uv, poids

    def _passages(self, uv, poids, dit):
        """Ce qui reste du réglage de l'appareil, photo par photo (rapports à ôter) : la balance des blancs automatique et le ciel donnent à toutes les façades d'une même promenade le même voile. Deux maisons voisines
        vues le même jour se ressemblent trois fois plus que vues deux jours différents ; ce surplus est celui de l'appareil. Moindres carrés creux et robustes :
        teinte = territoire et âge + promenade (dix minutes) + photo + quartier (250 m) + bâtiment + reste, chaque part à sa variance mesurée (en parts de celle du reste : PASSAGE)."""
        import scipy.sparse as sp, scipy.sparse.linalg as sl
        g = lambda c: np.unique(np.array(c), return_inverse=True)[1]; s = g([p["auteur"] + p["date"][:15] for p in self.P]); E = np.zeros((len(self.P), 2)); k = np.nonzero(poids > 0.03)[0]
        if len(k) < 300:
            return E
        L = (g([f"{t}|{c}|{m > 0.5}" for t, c, m in zip(self.ter, self.classe, np.nan_to_num(self.pierre))]), s[self.photo], self.photo, g([f"{int(x // 250)}_{int(y // 250)}" for x, y in zip(self.x, self.y)]), g(self.cle)); n = [int(q.max()) + 1 for q in L]; n[2] = len(self.P); N = len(k); un, rg = np.ones(N), np.arange(N)
        A = sp.hstack([sp.csr_matrix((un, (rg, q[k])), shape=(N, m)) for q, m in zip(L, n)]).tocsr(); o = np.cumsum([0, *n]); w = np.minimum(1, poids[k] / 0.5)
        for v, (sig, *parts) in enumerate(PASSAGE):
            reg = sp.diags(np.concatenate([np.full(m, 1 / (r * sig ** 2)) for m, r in zip(n, (100, *parts))])); rob = np.ones(N)
            for _ in range(5):
                W = sp.diags(rob * w / sig ** 2); th = sl.spsolve((A.T @ W @ A + reg).tocsc(), A.T @ W @ uv[k, v]); rob = 1 / (1 + ((uv[k, v] - A @ th) / (2.2 * sig)) ** 2)
            E[:, v] = th[o[1]:o[2]][s] + th[o[2]:o[3]]
        if dit:
            dit("voile des promenades, écart-type de ln(R/G) et ln(B/G)", E.std(0).round(3).tolist())
        return E

    def _clarte(self, dit):
        """Ce que chaque photo dit de la clarté d'un mur, une fois ôté ce qui vient de sa teinte, de la photo, de l'appareil et du soleil (self.ecart, en logarithme de lumière). Moindres carrés creux et robustes :
        lumière lue = photo + appareil + chaussée + soleil + contraste x clarté de la teinte + bâtiment + reste."""
        import scipy.sparse as sp, scipy.sparse.linalg as sl
        lum = lambda L: 3 * np.log((np.clip(L, 1, 100) + 16) / 116); self.ecart = np.full(len(self.cle), np.nan); j = np.nonzero((self.poids > 0.03) & (self.t1[:, 0] > 10) & (self.t1[:, 3] > 0.12) & (self.brule < 0.75))[0]; self.sB, self.sE = 0.2, 0.3
        if len(j) < 300:
            return
        ab = vraisemblable(teinte(self.uv[j]), self.bleu[j])[:, 1:]; y, g = lum(self.t1[j, 0]), lum(clarte(ab)); ph, ap = self.photo[j], self.app[j]; u, b = np.unique(self.cle[j], return_inverse=True); np_, na, nb, N = len(self.P), len(self.noms), len(u), len(j); un = np.ones(N); rg = np.arange(N)
        rt = self.route[:, 0]; ok = np.isfinite(rt) & (rt > 15); lr = np.where(ok, lum(np.nan_to_num(rt, nan=50.0)) - np.median(lum(rt[ok])), 0); so = (self.cos[j] > 0.12).astype(float); fixe = np.column_stack([g, so, so * np.clip(self.cos[j], 0, 1), lr[ph]]); nf = fixe.shape[1]
        A = sp.hstack([sp.csr_matrix(fixe), sp.csr_matrix((un, (rg, ap)), shape=(N, na)), sp.csr_matrix((un, (rg, ph)), shape=(N, np_)), sp.csr_matrix((un, (rg, b)), shape=(N, nb))]).tocsr(); R = sp.diags(np.concatenate([np.full(nf + na, 1e-2), np.full(np_, 1 / 0.35 ** 2), np.full(nb, 1 / 0.2 ** 2)])); rob = np.ones(N)
        for _ in range(8):
            W = sp.diags(rob / 0.28 ** 2); th = sl.spsolve((A.T @ W @ A + R).tocsc(), A.T @ W @ y); e = y - A @ th; rob = 1 / (1 + (e / 0.42) ** 2)
        k = max(1.0, float(th[0])); self.ecart[j] = np.clip((e + th[nf + na + np_:][b]) / k, -1.2, 1.2)
        # part vraie d'un écart : ce que deux jours différents ont en commun (le même jour, le soleil éclaire le mur de la même façon : la ressemblance ne prouve rien)
        o = np.argsort(b, kind="stable"); jo = np.array([p["date"][:10] for p in self.P])[ph[o]]; x = np.clip(self.ecart[j][o], -0.8, 0.8); L = []
        for q in range(1, 6):
            m = (b[o][q:] == b[o][:-q]) & (jo[q:] != jo[:-q]); L.append(x[q:][m] * x[:-q][m])
        L = np.concatenate(L); c = float(L.mean()) if len(L) > 50 else 0.03; v = float(np.mean(x ** 2)); self.sB, self.sE = math.sqrt(max(c, 0.01)), math.sqrt(max(v - c, 0.02))
        if dit:
            dit(f"clarté : {N} façades, contraste {th[0]:.2f}, soleil {th[1]:+.2f} {th[2]:+.2f}, chaussée {th[3]:.2f}, écart propre {self.sB:.2f}, bruit d'une lecture {self.sE:.2f} ({len(L)} paires de jours différents)")

    def batiments(self, garde=None):
        """Un enregistrement par bâtiment : clé, x, y, territoire, classe, matière, uv (2), clarté, sûreté, nombre de vues, écart du soubassement, part de chance que le mur soit de pierre (nan si on ne sait pas), vrai bleu."""
        k = np.arange(len(self.cle)) if garde is None else np.nonzero(garde)[0]; k = k[self.poids[k] > 1e-3]; o = k[np.argsort(self.cle[k], kind="stable")]; u, d = np.unique(self.cle[o], return_index=True); R = []
        for j in np.split(o, d[1:]):
            p = self.poids[j] * np.where(self.ombre[j] > 0, 0.6, 1.0); m = np.array([_mediane(self.uv[j, v], p) for v in range(2)]); g = self.grain[j][np.isfinite(self.grain[j])]; i = j[np.argmax(p)]; bleu = bool(p[self.bleu[j]].sum() > 0.5 * p.sum())
            if bleu:
                q = self.bleu[j]; m = np.array([_mediane(self.uv[j, v][q], p[q]) for v in range(2)])
            ab = vraisemblable(teinte(m), bleu)[1:]; f = np.isfinite(self.ecart[j]); n = len({self.P[self.photo[q]]["date"][:10] for q in j[f]}); s2 = (1.5 * self.sB) ** 2 if np.hypot(*ab) < 9 else self.sB ** 2      # un mur sans couleur peut être blanc ou gris
            L = 3 * math.log((float(clarte(ab)) + 16) / 116) + (n * s2 / (n * s2 + self.sE ** 2) * float((p[f] * self.ecart[j][f]).sum() / p[f].sum()) if f.any() else 0); L = min(93.0 - 0.3 * max(0.0, float(np.hypot(*ab)) - 12), max(35.0, 116 * math.exp(L / 3) - 16))      # un enduit de couleur n'est jamais aussi clair qu'un blanc
            pied = [chroma(self.pied[q, :3]) - chroma(self.t1[q, :3]) for q in j if np.isfinite(self.pied[q, 0]) and self.pied[q, 3] > 0.3 and not self.clot[q] > 0.25]      # derrière une clôture, le pied du mur ne se voit pas
            R.append((int(self.cle[i]), self.x[i], self.y[i], self.ter[i], self.classe[i], _matiere(self.pierre[j], p, g), m[0], m[1], L, float(p.sum()), len(j), float(np.hypot(*np.median(pied, 0))) if pied else np.nan, _pierre(self.pierre[j], p), bleu))
        return R

def _pierre(pierre, poids):
    k = np.isfinite(pierre); return float((pierre[k] * poids[k]).sum() / poids[k].sum()) if k.any() else np.nan


def _matiere(pierre, poids, grain):
    """Matière d'un mur : l'avis des empreintes (commande « matieres »), sinon le grain de la façade."""
    q = _pierre(pierre, poids)
    if np.isfinite(q):
        return "pierre" if q > 0.5 else "enduit"
    return "pierre" if len(grain) and np.median(grain) > GRAIN_PIERRE else "enduit"


def hors(cle):
    """Un quart des bâtiments, toujours les mêmes, mis de côté pour les essais."""
    return (int(cle) * 2654435761 >> 7) % 4 == 0


def retenus(X):
    """Les bâtiments vus qui servent au jeu ; moins ceux que HORS met de côté."""
    h = os.environ.get("HORS", ""); return X.batiments(~X.juge) if h == "juge" else [r for r in X.batiments() if not (h == "1" and hors(r[0]))]


def _mediane(v, p):
    """Médiane pondérée, prise entre deux valeurs s'il le faut : avec deux avis contraires, la médiane « basse » donnait toujours raison au moins rouge et au plus jaune (d'un jour à l'autre : 5,4 d'écart, 5,0 ainsi)."""
    o = np.argsort(v); q = p[o]; c = np.cumsum(q); return float(np.interp(c[-1] / 2, c - q / 2, v[o]))


def commons():
    """Façades des quais et des rues de Port-Vendres, Collioure, Banyuls et Cerbère, toutes lues, une à une, sur des photos de Wikimedia Commons (releves/teintes_commons.csv) : Panoramax n'y a presque pas de photos. Même forme que Releve.batiments()."""
    with open(os.path.join(REL, "teintes_commons.csv"), encoding="utf-8") as f:
        L = list(csv.DictReader(f, delimiter=";"))
    ab = np.array([[float(l["a80"]), float(l["b80"])] for l in L]); uv = chroma(np.column_stack([np.full(len(L), 80.0), ab])); return [(0, 0.0, 0.0, "cote_vermeille", "ancien", "enduit", u[0], u[1], float(l["L"]) if l["L"] else float(clarte(c)), 0.5, 1, np.nan, np.nan, c[1] < -5) for u, c, l in zip(uv, ab, L)]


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
    print("volets comptés sur", n, "façades"); S = {}
    # peu de façades par territoire et par âge : chaque compte est complété par les autres âges du territoire, puis, pour une petite part, par tout le département
    for t in TERRITOIRES:
        for k in ("ancien", "moderne", "recent", "contemporain", "immeuble", "toutes"):
            d, v = [0.0, 0.0, {}, {}], 0
            for z, c, poids in ((t, k, 1.0), (t, "toutes", 0.5), ("tout", k, 0.15), ("tout", "toutes", 0.05)):
                o = V.get(z, {}).get(c)
                if o and not (c == k == "toutes" and poids in (0.5, 0.05)):
                    v += o[0] if (z, c) == (t, k) else 0; d[0] += poids * o[0]; d[1] += poids * o[1]
                    for e, f in zip(d[2:], o[2:]):
                        for a, q in f.items():
                            e[a] = e.get(a, 0) + poids * q
            S.setdefault(t, {})[k] = dict(vues=v, part_battants=round(d[1] / d[0], 2), battants={a: round(q, 2) for a, q in sorted(d[2].items(), key=lambda q: -q[1])}, menuiseries={a: round(q, 2) for a, q in sorted(d[3].items(), key=lambda q: -q[1])})
    return S


def ab80(L):
    L = np.asarray(L, float); return L[..., 1:3] * (96 / (L[..., :1] + 16))


def teintes_murs(R):
    """Lab de chaque bâtiment : teinte vraisemblable et clarté."""
    t = vraisemblable(teinte(np.array([(r[6], r[7]) for r in R])), [r[13] for r in R]); L = np.array([r[8] for r in R], float); k = (L + 16) / 96
    return np.column_stack([L, t[:, 1] * k, t[:, 2] * k])


# ---------- palettes ----------
def _debruit(v, bruit):
    """La même série de valeurs, avec l'éventail qu'elle aurait sans le bruit de lecture."""
    m = np.median(v); q = (1.4826 * np.median(abs(v - m))) ** 2 + 1e-6; return m + (v - m) * math.sqrt(max(0.3, 1 - bruit ** 2 / q))


def debruite(lab, w, bruit):
    e = 96 / (lab[:, :1] + 16); q = ab80(lab); m = np.array([_mediane(q[:, j], w) for j in range(2)]); v = np.array([(1.4826 * _mediane(abs(q[:, j] - m[j]), w)) ** 2 for j in range(2)]) + 1e-6
    q = m + (q - m) * np.sqrt(np.clip(1 - np.array(bruit) ** 2 / v, 0.3, 1)); q[:, 1] = np.maximum(q[:, 1], -2.0); return np.column_stack([lab[:, 0], q / e])


def parts_pierre(R):
    """Part des vieilles façades vues que les empreintes disent de pierre, par territoire, et fiabilité des empreintes (batiments_couleurs.part_pierre)."""
    L = [(r[3], r[12]) for r in R if r[4] == "ancien" and np.isfinite(r[12]) and r[9] > 0.2]; S = {t: [p > 0.5 for u, p in L if t in (u, "tout")] for t in (*TERRITOIRES, "tout")}; m = float(np.mean(S["tout"]))
    return dict(parts={t: round((sum(v) + 20 * m) / (len(v) + 20), 3) for t, v in S.items()}, vues={t: len(v) for t, v in S.items()}, trouve=TROUVE, faux=FAUX)


def groupes_de(lab, n, graine=1, poids=None):
    """n teintes représentatives (des murs vrais, pas des moyennes) et leur part, par k-médoïdes."""
    w = np.ones(len(lab)) if poids is None else np.asarray(poids, float)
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
            i = k[np.argmin(((q[k] - m[j]) ** 2).sum(1))]; S.append([round(float(w[k].sum() / w.sum()), 4), *(round(float(v), 1) for v in lab[i])])
    return sorted(S, reverse=True)


def fait_palettes(R, mini=45, n=14, bruit=(0, 0)):
    """« bruit » : écart-type d'une lecture (a, b à L = 80). L'éventail lu sur les photos est plus large que le vrai : chaque écart à la médiane est réduit d'autant. {territoire: {classe: {matiere: [[part, L, a, b], ...]}}}, avec les rangs plus larges (« groupe », « tout ») où l'on se replie quand un territoire a trop peu de murs vus."""
    lab = teintes_murs(R); P, N = {}, {}
    ter, cl, ma = (np.array([r[k] for r in R]) for k in (3, 4, 5)); gr = np.array([GROUPES[t] for t in ter]); w = np.clip([r[9] for r in R], 0.1, 1.0)
    for ou, zones in ((ter, TERRITOIRES), (gr, sorted(set(GROUPES.values()))), (np.full(len(R), "tout"), ("tout",))):
        for z in zones:
            for c in CLASSES + ("",):
                for m in MATIERES:
                    k = (ou == z) & ((cl == c) | (c == "")) & (ma == m)
                    if k.sum() >= (mini if m == "enduit" else 25):
                        P.setdefault(z, {}).setdefault(c or "toutes", {})[m] = groupes_de(debruite(lab[k], w[k], bruit), n if k.sum() > 150 else 10, poids=w[k]); N.setdefault(z, {}).setdefault(c or "toutes", {})[m] = int(k.sum())
    return P, N


# ---------- essai sur des bâtiments mis de côté ----------
def paires(X, uv):
    """Écarts (a, b à L = 80) entre deux photos d'un même bâtiment : même appareil, puis deux appareils."""
    v = vraisemblable(teinte(uv), X.bleu)[:, 1:]; ok = X.poids > 0.15; o = np.argsort(X.cle, kind="stable"); d = ([], [])
    for j in np.split(o, np.nonzero(np.diff(X.cle[o]))[0] + 1):
        j = j[ok[j]]
        for a in range(len(j)):
            for b in range(a + 1, min(len(j), a + 4)):
                if X.photo[j[a]] != X.photo[j[b]] and abs((X.cap[j[a]] - X.cap[j[b]] + 180) % 360 - 180) < 40:      # la même façade
                    d[int(X.app[j[a]] != X.app[j[b]])].append(v[j[a]] - v[j[b]])
    return [np.array(q).reshape(-1, 2) for q in d]


def bruit(X):
    """Écart-type d'une lecture, d'après les façades vues deux fois."""
    q = np.concatenate(paires(X, X.uv)); return tuple(1.4826 * np.median(abs(q), 0) / math.sqrt(2)) if len(q) > 25 else (4.0, 5.0)


class _Faux:
    """Ce que batiments_couleurs.couleur() lit d'un bâtiment du générateur."""
    def __init__(self, r, insee):
        self.type = {"ancien": "ville_ancien", "moderne": "villa", "recent": "pavillon", "contemporain": "contemporain", "immeuble": "immeuble", "activite": "hangar", "annexe": "annexe"}[r[4]]; self.epoque = r[4]; self.mur = self.mur2 = r[5]; self.graine = int(r[0]) % 2 ** 31; self.insee, self.p, self.x, self.y = insee, dict(cleabs=str(r[0])), r[1], r[2]


def verifie(sortie=None, communs=None):
    """1. deux photos d'un même bâtiment ; 2. bâtiments vus, jugés sur une photo qui n'a pas servi ; 3. bâtiments mis de côté : ce que le générateur leur donnerait (batiments_couleurs.couleur, sans eux ni dans la table ni dans les palettes)."""
    import tempfile, types
    sys.path.insert(0, os.path.join(ICI, "..", "generateur")); import batiments_couleurs as BC
    X = Releve(communs); X.etalonne(); e = lambda d: _m(np.hypot(d[:, 0], d[:, 1])) if len(d) else None; b0, b1 = paires(X, chroma(X.t1[:, :3])), paires(X, X.uv); br = bruit(X)
    S = dict(paires_meme_appareil=len(b0[0]), brut=e(b0[0]), etalonne=e(b1[0]), paires_deux_appareils=len(b0[1]), brut2=e(b0[1]), etalonne2=e(b1[1]), bruit_lecture=[round(float(v), 1) for v in br]); print(json.dumps(S))
    R = X.batiments(); P0 = BC.P; ter = {t: next(c for c, u in BC.TER.items() if u == t) for t in TERRITOIRES}; ctx0 = dict(XO=0.0, YO=0.0)

    def essai(table_, palettes_, B, **reglage):
        """Ce que le générateur donnerait aux bâtiments B en ne connaissant que « table_ » et ces palettes : écart médian par territoire, puis écart de la teinte moyenne des quartiers de 250 m et écart des éventails (rang par rang, une fois ôté le bruit de lecture)."""
        E, W, Q = {}, {}, collections.defaultdict(list); poids = BC.POIDS_PAYS; BC.POIDS_PAYS = reglage.pop("poids_pays", poids)
        with tempfile.TemporaryDirectory() as d:
            BC.P = dict(P0, murs=palettes_, ecran=dict(a0=0, ka=1, b0=0, kb=1), **reglage); ecrit(table_, d); ctx = types.SimpleNamespace(COM=d, **ctx0)
            for r in B:
                g = ab80(srgb2lab(np.array(BC.couleur(_Faux(r, ter[r[3]]), ctx).mur))); v = vraisemblable(teinte(np.array([r[6], r[7]])), r[13])[1:]
                Q[r[1] // 250, r[2] // 250].append(g - v)
                for t in (r[3], "tout"):
                    E.setdefault(t, []).append(float(np.hypot(*(g - v)))); W.setdefault(t, []).append((g, v))
        BC.P, BC.POIDS_PAYS = P0, poids; F = dict(quartiers=_m([np.hypot(*np.mean(q, 0)) for q in Q.values() if len(q) >= 6]))
        for t, L in W.items():
            if len(L) >= 15:
                G, V_ = (np.array([q[j] for q in L]) for j in (0, 1)); F[str(t)] = round(float(np.mean([np.mean(abs(np.sort(G[:, j]) - np.sort(_debruit(V_[:, j], br[j])))) for j in (0, 1)])), 1)
        return {t: (len(E[t]), _m(E[t])) for t in (*TERRITOIRES, "tout") if t in E}, F
    A, B = [r for r in R if not hors(r[0])], [r for r in R if hors(r[0]) and r[9] > 0.4 and r[4]]; P, _ = fait_palettes(A + commons(), bruit=br); S["mis_de_cote"] = {}
    for serre, poids in ((1.0, 1e9), (P0["serre"], 1e9), (P0["serre"], 8.0), (P0["serre"], 4.0), (P0["serre"], 2.0), (0.6, 4.0), (0.0, 4.0)):
        k = f"jamais vus : serre {serre}, poids de la palette {poids:g}"; S["mis_de_cote"][k] = essai(A, P, B, serre=serre, poids_pays=poids); print(k, "| maison par maison", S["mis_de_cote"][k][0], "| éventail", S["mis_de_cote"][k][1])
    # bâtiments vus deux jours différents (ou par deux appareils) : la table ne connaît qu'un des deux jours, l'autre juge
    j = np.array([zlib.crc32(f"{X.P[p]['date'][:10]}{X.app_p[p]}".encode()) % 2 for p in X.photo]); RA, RB = X.batiments(j == 0), X.batiments(j == 1); c = {r[0] for r in RA if r[9] > 0.3}; RB = [r for r in RB if r[0] in c and r[9] > 0.3 and r[4]]; S["vus_un_autre_jour"] = {}
    # clarté : celle que donne un jour contre celle que donne l'autre ; à côté, ce que vaudrait une clarté unique pour tous
    LA = {r[0]: r[8] for r in RA}; a, b = np.array([LA[r[0]] for r in RB]), np.array([r[8] for r in RB])
    S["clarte_un_autre_jour"] = dict(batiments=len(b), ecart=_m(abs(a - b)), correlation=round(float(np.corrcoef(a, b)[0, 1]), 2), clarte_unique=_m(abs(np.median(b) - b))); print("clarté, un jour contre l'autre", S["clarte_un_autre_jour"])
    for q in ((1.0, 0.0), (0.8, 0.0), tuple(P0["confiance"]), (0.6, 0.0), (0.4, 0.0), (0.2, 0.0), (0.0, 0.0)):
        k = f"vus un autre jour : confiance {q}"; S["vus_un_autre_jour"][k] = essai(RA, P, RB, confiance=q); print(k, "| maison par maison", S["vus_un_autre_jour"][k][0], "| éventail", S["vus_un_autre_jour"][k][1])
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


def ecrit(R, communs):
    """<communs>/couleurs_murs.npz, trié par clé : une teinte par bâtiment vu (une vraie façade bleue porte toujours la sienne), et son écart à la teinte médiane de sa palette (dev, a et b à L = 80), qui renseigne sur les maisons voisines."""
    sys.path.insert(0, os.path.join(ICI, "..", "generateur")); import batiments_couleurs as BC
    R = [r for r in R if r[9] > 0.2]; lab = teintes_murs(R); med = {}; dev = np.zeros((len(R), 2))
    for i, r in enumerate(R):
        q = (r[3], r[4] or "toutes", r[5])
        if q not in med:
            med[q] = ab80(BC.mediane(BC.palette(*q)))
        dev[i] = ab80(lab[i]) - med[q]
    o = np.argsort([r[0] for r in R])
    np.savez_compressed(os.path.join(communs, "couleurs_murs.npz"), cle=np.array([r[0] for r in R], np.uint64)[o], lab=np.round(lab[o] * 2).astype(np.int16), dev=np.clip(np.round(dev[o] * 4), -127, 127).astype(np.int8), x=np.array([r[1] for r in R], np.float32)[o], y=np.array([r[2] for r in R], np.float32)[o],
                        classe=np.array([CLASSES.index(r[4]) if r[4] else 255 for r in R], np.uint8)[o], matiere=np.array([MATIERES.index(r[5]) for r in R], np.uint8)[o], pierre=np.nan_to_num(np.array([r[12] for r in R]) * 100, nan=255).astype(np.uint8)[o], surete=np.clip([max(r[9] * 50, 15.5 if r[13] else 0) for r in R], 0, 255).astype(np.uint8)[o], pied=np.nan_to_num(np.clip(np.array([r[11] for r in R]) * 200, 0, 255)).astype(np.uint8)[o]); return len(R)


def principal(communs):
    if not os.path.exists(os.path.join(REL, "teintes_facades.csv.gz")):
        return print("pas de relevé : palettes seules")
    X = Releve(communs); X.etalonne(); R = retenus(X); print(ecrit(R, communs), "bâtiments vus, dont", sum(r[9] * 50 >= 15 for r in R), "assez bien pour porter leur propre couleur")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "table":
        table(a[1:])
    elif a[0] == "matieres":
        matieres(a[1:])
    elif a[0] == "palettes":
        X = Releve(a[1] if len(a) > 1 else None); X.etalonne(); R = retenus(X); P, N = fait_palettes(R + commons(), bruit=bruit(X)); f = os.path.join(DON, "palettes_murs.json"); J = json.load(open(f, encoding="utf-8")) if os.path.exists(f) else {}; J.update(murs=P, vus=N, pierre=parts_pierre(R), volets=volets_comptes(), groupes=GROUPES, _lisez_moi="Teintes des murs mesurées sur les photos de rue Panoramax (et Wikimedia Commons sur la Côte Vermeille) : murs[territoire][classe][matière] = [[part, L, a, b], ...], vus = nombre de murs ; pierre : part des vieilles façades sur rue sans enduit ; volets comptés à l'oeil (departement/releves/volets.csv) ; ecran : courbe de rendu du jeu (essais/mesures/couleurs_ecran.py). Refait par v2/departement/couleurs_murs.py palettes."); json.dump(J, open(f, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":")); print(os.path.getsize(f), "octets")
    elif a[0] == "balance":
        balance(*a[1:])
    elif a[0] == "verifie":
        verifie(*a[1:])
    else:
        principal(os.path.abspath(a[0]))
