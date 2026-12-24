"""Couleur des murs, des volets et des menuiseries de chaque bâtiment, d'après le relevé des photos de rue (v2/departement/couleurs_murs.py).

couleur(b, ctx) -> Couleur(mur, soubassement, volets, menuiseries, source, arriere)
  mur           couleur sRGB (0 à 1) à mettre dans b.col : la teinte vraie, corrigée de la courbe de rendu du jeu (ECRAN)
  soubassement  True si le pied du mur est d'une autre teinte
  volets        nom d'une couleur de S["volets"] (styles/batiments.json) : celle des volets battants, si la maison en a (les façades en décident ; la part vue sur les photos est dans palettes_murs.json, « part_battants »)
  menuiseries   nom de la couleur des portes et fenêtres
  arriere       couleur sRGB des pignons et des murs de derrière (matière b.mur2)
  source        « releve » : ce bâtiment a été vu ; « voisin » : teinte d'une maison du même âge vue à côté ; « palette » : tirée des fréquences du territoire ; None : rien à dire (église, fort)
matiere(b, ctx, pays) -> (mur, mur2) : pierre ou enduit, quand une photo le montre.
Ne touche pas au hasard de b.r : les autres tirages du bâtiment ne changent pas."""
import collections, json, os
import numpy as np
from contexte import RACINE

DON = os.path.join(os.path.dirname(os.path.abspath(__file__)), "donnees66"); DEP = os.path.join(RACINE, "v2", "departement")
Couleur = collections.namedtuple("Couleur", "mur soubassement volets menuiseries source arriere")
TER = {c: t for t, L in json.load(open(os.path.join(DEP, "territoires_communes.json"), encoding="utf-8")).items() if t[0] != "_" for c in L}
P = json.load(open(os.path.join(DON, "palettes_murs.json"), encoding="utf-8"))
GROUPES = P["groupes"]
CLASSES = ("ancien", "moderne", "recent", "contemporain", "immeuble", "activite", "annexe")      # même ordre que dans couleurs_murs.py
ANCIENS = ("ville_ancien", "mas", "montagne_ancien", "grange", "grange_plaine")
PIERRES = ("pierre", "cayrou", "brique")
MATIERES = ("enduit", "pierre")                                # même ordre que dans couleurs_murs.py
RIEN = Couleur(None, None, None, None, None, None)
SEUIL_PIERRE = 35, 65                                          # chances sur cent que le mur soit nu : en dessous il est enduit, au-dessus il est de pierre
CLARTE_PIERRE = dict(plaine=70, cote=60, cerdagne=61, conflent=66, vallespir=62, fenouilledes=71)      # un mur nu est plus sombre qu'un enduit : 5 points en plaine, 16 en Cerdagne (photos au soleil, rapport à la chaussée)
RAYON = 220                                                    # m : maisons vues qui renseignent sur leurs voisines


# ---------- Lab ----------
M = np.array([[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]]); BLANC = np.array([0.95047, 1.0, 1.08883]); MI = np.linalg.inv(M)


def srgb(L):
    fy = (L[0] + 16) / 116; f = np.array([fy + L[1] / 500, fy, fy - L[2] / 200]); c = np.clip(MI @ (np.where(f > 6 / 29, f ** 3, 3 * (6 / 29) ** 2 * (f - 4 / 29)) * BLANC), 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def ecran(L):
    """Couleur à donner au jeu pour que le mur ait la teinte L à l'écran : la courbe de rendu réveille les teintes et dore les clairs. Coefficients mesurés sur des captures (couleurs_ecran.py)."""
    e = P["ecran"]; k = (L[0] + 16) / 96; a, b = L[1] / k, L[2] / k                              # à clarté 80
    return np.array([min(L[0], 90.0), (a - e["a0"]) / e["ka"] * k, (b - e["b0"]) / e["kb"] * k])


def classe(b):
    """Classe du relevé pour un bâtiment du jeu."""
    t = b.type
    if t in ("eglise", "fort", "abri", "serre"):
        return None
    if t in ("hangar", "commerce", "agricole"):
        return "activite"
    if t == "annexe":
        return "annexe"
    if t in ANCIENS or b.epoque == "ancien":
        return "ancien"
    if t in ("immeuble", "hlm"):
        return "immeuble"
    if t in ("public", "ecole"):                                # posés à part par les façades : la gamme des immeubles de leur âge
        return "immeuble"
    return {"villa": "moderne", "pavillon": "recent", "contemporain": "contemporain"}.get(t, b.epoque)


class Table:
    """Bâtiments vus de tout le département, lus une fois."""

    def __init__(self, communs):
        from scipy.spatial import cKDTree
        f = os.path.join(communs, "couleurs_murs.npz"); self.n = 0
        if os.path.exists(f):
            d = np.load(f); self.cle, self.lab, self.cl, self.ma, self.sur, self.pied = d["cle"], d["lab"] / 2.0, d["classe"], d["matiere"], d["surete"], d["pied"] / 200.0; self.n = len(self.cle); self.pierre = d["pierre"] if "pierre" in d else np.full(self.n, 255)
            self.arbre = {}
            for c in range(len(CLASSES)):
                k = np.nonzero((self.cl == c) & (self.sur >= 12))[0]
                if len(k):
                    self.arbre[CLASSES[c]] = (cKDTree(np.column_stack([d["x"][k], d["y"][k]]).astype(float)), k)

    def vu(self, cleabs):
        c = "".join(q for q in str(cleabs or "") if q.isdigit())
        if not self.n or not c:
            return None
        k = int(np.searchsorted(self.cle, np.uint64(int(c)))); return k if k < self.n and int(self.cle[k]) == int(c) else None

    def voisins(self, x, y, c, matiere):
        if not self.n or c not in self.arbre:
            return []
        t, k = self.arbre[c]; d, i = t.query((x, y), k=min(8, len(k)), distance_upper_bound=RAYON)
        return [int(k[j]) for j, e in zip(np.atleast_1d(i), np.atleast_1d(d)) if np.isfinite(e) and MATIERES[self.ma[k[j]]] == matiere]


def palette(ter, c, matiere):
    """La palette la plus proche de la demande : territoire, puis groupe de territoires, puis département ; classe, puis toutes classes."""
    m = P["murs"]
    for z in (ter, GROUPES.get(ter), "tout"):
        q = m.get(z, {}).get(c, {}).get(matiere)
        if q:
            return q
    for z in (ter, GROUPES.get(ter), "tout"):
        q = m.get(z, {}).get("toutes", {}).get(matiere)
        if q:
            return q
    return m["tout"]["toutes"]["enduit"]


def tire(T, r):
    p = np.array([t[0] for t in T], float); return T[int(r.choice(len(T), p=p / p.sum()))]


def volets(ter, c, r):
    """(volets, menuiseries) : couleurs comptées à l'oeil sur les façades redressées, par territoire et par âge."""
    V = P["volets"].get(ter); q = V and (V.get(c) or V["toutes"])
    if not q:
        return None, "blanc"
    L = [(p, n) for n, p in q["battants"].items()]; m = [(p, n) for n, p in q["menuiseries"].items()]; v = tire(L, r)[1] if L else None
    return v, tire(m, r)[1]


def mediane(T):
    """Teinte médiane d'une palette, chaque teinte comptant pour sa part."""
    p, q = np.array([t[0] for t in T]), np.array([t[1:] for t in T], float); m = []
    for j in range(3):
        o = np.argsort(q[:, j]); c = np.cumsum(p[o]) - p[o] / 2; m.append(np.interp(p.sum() / 2, c, q[o, j]))
    return np.array(m)


def nu(lab, matiere, b):
    """Un mur nu a la clarté de la pierre du pays, et jamais une teinte froide : galets, schiste, granit et brique tirent tous vers le brun."""
    if matiere not in PIERRES:
        return lab
    k = (lab[0] + 16) / 96; L = CLARTE_PIERRE.get(getattr(b, "pays", None), 66) + 0.8 * (lab[0] - 77); return np.array([L, *(np.maximum(lab[1:] / k, [2.0, 9.0]) * (L + 16) / 96)])


def table(ctx):
    if getattr(ctx, "_murs_vus", None) is None:
        ctx._murs_vus = Table(ctx.COM)
    return ctx._murs_vus


def matiere(b, ctx, pays):
    """(façade sur rue, arrières) d'un vieux bâtiment vu en rue : la pierre du pays là où la photo montre un mur nu, l'enduit là où elle montre un enduit. Sinon ce qui était déjà choisi."""
    T = table(ctx); k = T.vu(b.p.get("cleabs")) if b.epoque == "ancien" and b.type in ANCIENS + ("immeuble", "annexe", "public", "ecole") else None
    if k is None or T.sur[k] < 15 or T.pierre[k] == 255:
        return b.mur, b.mur2
    if T.pierre[k] >= SEUIL_PIERRE[1] and b.mur in ("enduit", "rustique"):
        return pays, pays
    if T.pierre[k] <= SEUIL_PIERRE[0] and b.mur in PIERRES:
        return "enduit", b.mur2
    return b.mur, b.mur2


def couleur(b, ctx):
    if getattr(b, "_couleur", None):
        return b._couleur
    c = classe(b)
    if c is None or b.mur == "bois":
        return RIEN
    T = table(ctx)
    r = np.random.default_rng([b.graine, 66]); ter = TER.get(b.insee or "", "plaine"); vol, men = volets(ter, c, r); k = T.vu(b.p.get("cleabs")); u, g, h = r.random(), r.normal(size=3), r.random(2)

    def mur(matiere, i):
        """Lab d'un mur de cette matière, et d'où il vient."""
        m = "pierre" if matiere in PIERRES else "enduit"
        pal = palette(ter, c, m); med = mediane(pal)
        if k is not None and T.sur[k] >= 15 and MATIERES[T.ma[k]] == m:      # vu en rue : sa teinte, un peu ramenée vers celle du pays quand il n'a été vu qu'une fois, de loin ou en partie
            c0, c1 = P["confiance"]; return nu(med + np.array([1.0, *[min(1.0, c0 + c1 * T.sur[k] / 255)] * 2]) * (T.lab[k] - med), matiere, b), "releve"
        V = T.voisins(b.x + ctx.XO, b.y + ctx.YO, c, m) if u < P["part_voisins"] else []
        if len(V) >= 2:                                        # une rue a sa gamme : la teinte d'une maison du même âge vue tout près
            lab, src = T.lab[V[int(h[i] * len(V))]], "voisin"
        else:
            p = np.cumsum([t[0] for t in pal]); lab, src = np.array(pal[int(np.searchsorted(p, h[i] * p[-1] * 0.9999))][1:], float), "palette"
        return nu(med + np.array([1.0, P["serre"], P["serre"]]) * (lab - med) + g * [3.5, 0.7, 1.3], matiere, b), src     # deux maisons ne sont jamais exactement de la même teinte
    lab, src = mur(b.mur, 0); col = srgb(ecran(lab)); mur2 = getattr(b, "mur2", b.mur)
    if mur2 == b.mur:
        dos = col
    elif mur2 in PIERRES:
        dos = srgb(ecran(mur(mur2, 1)[0]))
    elif mur2 == "bois":
        dos = getattr(b, "col2", col)
    else:                                                      # arrière au crépi plus gris et plus terne que la façade
        dos = 0.6 * (col if b.mur not in PIERRES else srgb(ecran(mur(mur2, 1)[0]))) + 0.4 * np.array([0.78, 0.72, 0.63])
    b._couleur = Couleur(col, bool(T.pied[k] > 0.12) if src == "releve" and T.pied[k] > 0 else None, vol, men, src, dos)
    return b._couleur


def annexes(ctx, L):
    """Un garage ou un appentis porte l'enduit et les menuiseries de la maison à laquelle il appartient : la plus proche à moins de 9 m, sauf s'il a été vu lui-même."""
    from shapely.strtree import STRtree
    G = [b for b in L if b.type == "annexe" and getattr(b, "_couleur", None) and b._couleur.source != "releve"]; H = [b for b in L if classe(b) not in (None, "annexe", "activite") and getattr(b, "_couleur", None)]
    if not G or not H:
        return
    T = STRtree([b.g for b in H])
    for b in G:
        j = T.query_nearest(b.g, max_distance=9, all_matches=False)
        if len(j) and b.mur not in PIERRES + ("bois",):
            m = H[int(j[0])]
            if m.mur in PIERRES:                               # maison de pierre, garage enduit : seulement les menuiseries
                b.volets = m.volets
            else:
                b.col, b.volets = m.col.copy(), m.volets; b.col2 = b.col; b._couleur = m._couleur._replace(source="maison")
