"""Couleur des murs, des volets et des menuiseries de chaque bâtiment, d'après le relevé des photos de rue (v2/departement/couleurs_murs.py).

couleur(b, ctx) -> Couleur(mur, soubassement, volets, menuiseries, source, arriere)
  mur           couleur sRGB (0 à 1) à mettre dans b.col : la teinte vraie, corrigée de la courbe de rendu du jeu (ECRAN)
  soubassement  True si le pied du mur est d'une autre teinte
  volets        nom d'une couleur de S["volets"] (styles/batiments.json) : celle des volets battants, si la maison en a (les façades en décident ; la part vue sur les photos est dans palettes_murs.json, « part_battants »)
  menuiseries   nom de la couleur des portes et fenêtres
  arriere       couleur sRGB des pignons et des murs de derrière (matière b.mur2)
  source        « releve » : ce bâtiment a été vu ; « voisin » : tirée des fréquences du territoire, décalée vers la gamme des maisons vues autour ; « palette » : fréquences seules ; None : rien à dire (église, fort)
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
SEUIL_PIERRE = 45, 55                                          # chances sur cent que le mur soit nu : en dessous il est enduit, au-dessus il est de pierre
CLARTE_PIERRE = dict(plaine=70, cote=60, cerdagne=61, conflent=66, vallespir=62, fenouilledes=71)      # un mur nu est plus sombre qu'un enduit : 5 points en plaine, 16 en Cerdagne (photos au soleil, rapport à la chaussée)
RAYON, POIDS_PAYS = 120.0, 12.0                               # m : portée d'une maison vue sur la teinte de ses voisines ; poids de la palette du pays, en maisons vues (réglés sur des maisons mises de côté : couleurs_murs.py verifie)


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
            d = np.load(f); self.cle, self.lab, self.cl, self.ma, self.sur, self.pied = d["cle"], d["lab"] / 2.0, d["classe"], d["matiere"], d["surete"], d["pied"] / 200.0; self.n = len(self.cle); self.xy = np.column_stack([d["x"], d["y"]]).astype(float); self.pierre = d["pierre"] if "pierre" in d else np.full(self.n, 255)
            self.dev = d["dev"] / 4.0; k = np.nonzero(self.sur >= 12)[0]; self.arbre = (cKDTree(np.column_stack([d["x"][k], d["y"][k]]).astype(float)), k) if len(k) else None

    def vu(self, cleabs):
        c = "".join(q for q in str(cleabs or "") if q.isdigit())
        if not self.n or not c:
            return None
        k = int(np.searchsorted(self.cle, np.uint64(int(c)))); return k if k < self.n and int(self.cle[k]) == int(c) else None

    def autour(self, x, y, matiere, sauf=None):
        """Ce que les murs vus autour ont de plus ou de moins que la gamme du pays : (a, b) à L = 80, ramené vers zéro quand il y en a peu."""
        if not self.n or self.arbre is None:
            return np.zeros(2), 0
        t, k = self.arbre; i = k[t.query_ball_point((x, y), 2.5 * RAYON)]; i = i[(self.ma[i] == MATIERES.index(matiere)) & (i != (-1 if sauf is None else sauf))]
        if not len(i):
            return np.zeros(2), 0
        w = np.exp(-((self.xy[i] - (x, y)) ** 2).sum(1) / (2 * RAYON ** 2)) * np.minimum(self.sur[i] / 40, 1); return (w[:, None] * np.clip(self.dev[i], -20, 20)).sum(0) / (w.sum() + POIDS_PAYS), float(w.sum())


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


def rang(x, y):
    """Nombre entre 0 et 1 qui change beaucoup d'une maison à la suivante et parcourt régulièrement tout l'intervalle dans n'importe quel groupe de maisons (suite à deux dimensions de Roberts, pas de 5 m) : une rue de huit
    maisons reçoit ainsi les teintes de la palette dans leurs vraies proportions, alors qu'un tirage au sort y met parfois huit fois la même."""
    return (np.floor(x / 5) * 0.7548776662 + np.floor(y / 5) * 0.5698402910) % 1.0


def prend(T, h):
    """La teinte de rang h dans la palette rangée des murs ternes et froids aux murs chauds et colorés."""
    T = sorted(T, key=lambda t: (t[2] + t[3]) * 96 / (t[1] + 16)); p = np.cumsum([t[0] for t in T]); return np.array(T[min(int(np.searchsorted(p, h * p[-1])), len(T) - 1)][1:], float)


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
    k = (lab[0] + 16) / 96; L = CLARTE_PIERRE.get(getattr(b, "pays", None), 66) + 0.8 * (lab[0] - 79); return np.array([L, *(np.maximum(lab[1:] / k, [2.0, 9.0]) * (L + 16) / 96)])


def table(ctx):
    if getattr(ctx, "_teintes_vues", None) is None:
        ctx._teintes_vues = Table(ctx.COM)
    return ctx._teintes_vues


def part_pierre(b, ctx):
    """Part des vieilles façades sur rue sans enduit autour de ce bâtiment : ce que montrent les photos du territoire, et des rues voisines quand il y en a. L'avis des empreintes se trompe parfois : la part vue est corrigée
    des pierres manquées et des enduits pris pour de la pierre (« trouve », « faux » : façades étiquetées à la main). None : type jamais regardé (granges, mas), ou pas un vieux bâtiment."""
    if b.epoque != "ancien" or b.type not in ("ville_ancien", "montagne_ancien", "immeuble", "public", "ecole") or "pierre" not in P:
        return None
    q = P["pierre"]; T = table(ctx); s = q["parts"].get(TER.get(b.insee or "", "plaine"), q["parts"]["tout"]); x = np.array([b.x + ctx.XO, b.y + ctx.YO])
    if T.n and T.arbre is not None:
        i = T.arbre[1][T.arbre[0].query_ball_point(x, 2.5 * RAYON)]; i = i[(T.cl[i] == 0) & (T.pierre[i] != 255)]; w = np.exp(-((T.xy[i] - x) ** 2).sum(1) / (2 * RAYON ** 2)); s = (float((w * (T.pierre[i] > 50)).sum()) + 6 * s) / (float(w.sum()) + 6)
    return min(0.8, max(0.02, (s - q["faux"]) / (q["trouve"] - q["faux"])))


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
    T = table(ctx); X, Y = b.x + ctx.XO, b.y + ctx.YO
    r = np.random.default_rng([b.graine, 66]); ter = TER.get(b.insee or "", "plaine"); vol, men = volets(ter, c, r); k = T.vu(b.p.get("cleabs")); g = r.normal(size=3); h = rang(X, Y)

    def mur(matiere, i):
        """Lab d'un mur de cette matière, et d'où il vient."""
        m = "pierre" if matiere in PIERRES else "enduit"
        pal = palette(ter, c, m); med = mediane(pal); d, n = T.autour(X, Y, m, k); u = lambda L: (L[0] + 16) / 96; q = lambda lab, ab: np.array([lab[0], *(ab * u(lab))])
        if k is not None and T.sur[k] >= 15 and (i == 0 or MATIERES[T.ma[k]] == m):      # vu en rue : sa teinte (même si le jeu lui donne une autre matière que la photo), un peu ramenée vers celle du quartier quand il n'a été vu qu'une fois, de loin ou en partie
            lab = T.lab[k]; c0, c1 = P["confiance"]; m0 = med[1:] / u(med) + d; w = min(1.0, c0 + c1 * T.sur[k] / 255); return nu(q(lab, m0 + w * (lab[1:] / u(lab) - m0)), matiere, b), "releve"
        lab = prend(pal, (h + 0.5 * i) % 1.0); m0 = med[1:] / u(med)
        return nu(q(lab, m0 + d + P["serre"] * (lab[1:] / u(lab) - m0) + g[1:] * [0.7, 1.3]) + [g[0], 0, 0], matiere, b), "voisin" if n > 1 else "palette"     # deux maisons ne sont jamais exactement de la même teinte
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
