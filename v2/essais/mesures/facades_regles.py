"""Essai (rien n'est changé dans le générateur) : règles de façade tirées des données publiques, posées par-dessus le générateur le temps d'une mesure ou d'un calcul de bloc.

1. Époque : date BD TOPO, sinon BDNB (fichiers fonciers, diagnostic), sinon photos aériennes de 1950, 1965 et 2000 (ages_photos.py). Une maison déjà là en 1950 au milieu
   d'un vieux village est ancienne, quelle que soit la date de sa dernière rénovation.
   Avec SANS_DPE=1, les diagnostics sont cachés aux règles : on mesure alors l'accord sur des maisons que la règle ne connaît pas.
2. Murs aveugles : à moins de 1,90 m d'une parcelle voisine privée (Code civil, art. 678), ou collé à moins de 1,90 m d'un autre bâtiment. Un mur qui donne sur sa propre annexe garde ses fenêtres.
   Sur une maison ancienne, un mur de limite sur trois garde quelques petits jours (Code civil, art. 676), comme sur les photos ; un pignon percé aussi, une fois sur deux.
3. Façades sans vitrage d'après le diagnostic ; sinon un pignon de maison sur trois est aveugle (part réglée sur les diagnostics du département).
4. Balcons et garde-corps : d'après le diagnostic quand il existe, sinon tirés avec la fréquence relevée dans les diagnostics, par époque et par type ; un seul par façade de maison. En ville
   (trois niveaux et plusieurs logements, avant 1949), garde-corps en fer à toutes les travées de la rue une fois sur deux.
5. Loggias et balcons d'immeuble seulement s'il y a des logements.
Usage pour des blocs entiers : python v2/essais/mesures/facades_regles.py <communs> <données> <sortie> ix iy <tables> (même chose que bloc.py, avec les règles)."""
import csv, os, sys
import numpy as np
import shapely

# part des bâtiments à balcon ou garde-corps : diagnostics énergétiques, bâtiment par bâtiment, huit blocs (croise_dpe.py)
PART_BALCON = {("ville", "ancien"): 0.12, ("maison", "moderne"): 0.26, ("maison", "recent"): 0.30, ("maison", "contemporain"): 0.29, ("maison", "ancien"): 0.12,
               ("immeuble", "ancien"): 0.21, ("immeuble", "moderne"): 0.585, ("immeuble", "recent"): 0.59, ("immeuble", "contemporain"): 0.58}
PIGNON_AVEUGLE = {"ancien": 0.35, "moderne": 0.3, "recent": 0.3, "contemporain": 0.3}      # réglé sur les côtés sans vitrage des diagnostics (orientations.py)
COTES = ("est", "nord", "ouest", "sud")


def nombre(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


class Limites:
    """Ce qui touche un mur du côté de la rue ou du voisin : parcelles et bâtiments, sur une grille de 0,5 m."""

    def __init__(self, ctx, bat, axes):
        from rasterio import features
        from rasterio.transform import from_origin
        self.ctx, self.bat = ctx, bat
        parc = [g for g, p in ctx.couche("cadastre")]
        arbre = shapely.STRtree([a[0] for a in axes])
        self.voie = np.zeros(len(parc) + 1, bool)
        for i, g in enumerate(parc):
            lg = sum(axes[k][0].intersection(g).length for k in arbre.query(g))
            self.voie[i + 1] = lg > 8 and g.area / lg < 22      # rue de lotissement ou chemin cadastré : on y a vue sans gêner personne
        self.lab = features.rasterize([(g, i + 1) for i, g in enumerate(parc)], out_shape=ctx.mns.shape, transform=from_origin(-ctx.MARGE, ctx.COTE + ctx.MARGE, 0.5, 0.5), fill=0, dtype="int32")
        self.batie = np.zeros(len(parc) + 1, bool)
        self.batie[np.unique(self.lab[bat > 0])] = True

    def num(self, G, P):
        c = self.ctx
        return G[np.clip(((c.COTE + c.MARGE - P[:, 1]) * 2).astype(int), 0, G.shape[0] - 1), np.clip(((P[:, 0] + c.MARGE) * 2).astype(int), 0, G.shape[1] - 1)]

    def parcelles(self, b):
        if not hasattr(b, "parc"):
            z = b.g.buffer(-0.8)
            q = self.num(self.lab, np.array([[b.x, b.y]]) if z.is_empty else shapely.get_coordinates(z.segmentize(1.0)))
            v, c = np.unique(q[q > 0], return_counts=True)
            b.parc = v[c >= 0.12 * c.sum()].tolist() if len(v) else []
        return b.parc

    def mesure(self, b, w):
        """(part du mur à moins de 1,90 m d'une parcelle voisine privée, distance, voisin bâti, part à moins de 1,90 m d'un autre bâtiment)"""
        s = np.linspace(w.s0, w.s1, max(3, int((w.s1 - w.s0) / 0.8) + 1))[1:-1] if w.s1 - w.s0 > 1 else np.array([(w.s0 + w.s1) / 2])
        base, moi = w.A + w.t * s[:, None], self.parcelles(b)
        lim, bouche, fini, bati, dist = np.zeros(len(s), bool), np.zeros(len(s), bool), np.zeros(len(s), bool), False, 9.0
        for d in (0.35, 0.7, 1.1, 1.5, 1.9):
            P = base + w.n * d
            p, q = self.num(self.lab, P), self.num(self.bat, P)
            autre = (p > 0) & ~np.isin(p, moi) & ~self.voie[p]
            nouv = autre & ~fini
            if nouv.any():
                bati |= bool(self.batie[p[nouv]].any()); dist = min(dist, d)
            lim |= nouv
            bouche |= (q > 0) & (q != b.num)
            fini |= autre | (p == 0) | self.voie[p]
        return float(lim.mean()), dist, bati, float(bouche.mean())


def tables(dossier, bloc):
    """{cleabs: ligne} : BDNB (bati_*.csv) complétée par les photos historiques (ages_*.csv)."""
    R = {}
    for nom in ("bati", "ages"):
        f = os.path.join(dossier, f"{nom}_{bloc}.csv")
        if os.path.exists(f):
            for r in csv.DictReader(open(f)):
                if os.environ.get("SANS_DPE") and nom == "bati":
                    r.update({k: "" for k in ("balcon", "nord", "sud", "ouest", "est", "a_dpe", "a_dpe2")})
                R.setdefault(r["cleabs"], {}).update({(nom[0] + "_" + k if nom == "ages" else k): v for k, v in r.items()})
    return R


def famille(b):
    return "immeuble" if b.type in ("immeuble", "hlm") else "ville" if b.type == "ville_ancien" else "maison"


def applique(ctx, infos):
    import batiments, batiments_facades as FA, batiments_styles as ST
    L = {}
    info = lambda b: infos.get(b.p.get("cleabs"), {})


    # ---------- époque ----------
    photos = lambda i: [nombre(i.get("a_" + k)) for k in ("p50", "p65", "p00", "coeur")]

    def annee(p):
        """Année de construction : BD TOPO, sinon fichiers fonciers, sinon diagnostic. Sert aussi à dater les voisins."""
        i = infos.get(p.get("cleabs"), {})
        a = annee0(p) or nombre(i.get("a_ffo")) or nombre(i.get("a_dpe2"))
        p50, _, _, c = photos(i)
        if a and a >= 1949 and p50 is not None and p50 > 0.6 and c > 0.5:
            return 1900                                          # la date est celle d'une rénovation
        return int(a) if a else None

    def epoque(b, ans, proches):
        e = ancienne(b, ans, proches)
        if annee(b.p) is None:                                   # sans date : les voisins d'abord, les photos corrigent seulement ce qu'elles savent bien dire
            p50, p65, p00, c = photos(info(b))
            if p50 is not None:
                if e != "ancien" and p50 > 0.6 and (c >= 0.25 or b.mitoyen > 0.6):
                    e, b.annee = "ancien", 1900
                elif e == "ancien" and p50 < 0.3 and p65 < 0.4:
                    e, b.annee = "moderne", 1975
                elif e == "moderne" and p00 < 0.3:
                    e, b.annee = "contemporain", 2015
        return e

    annee0, ST.annee = ST.annee, annee
    ST.annee_topo = annee0
    ancienne, ST.epoque = ST.epoque, epoque

    # ---------- choix par bâtiment ----------
    def reglages(b):
        regl0(b)
        i, r = info(b), np.random.default_rng([b.graine & 0xFFFFFF, 77])
        d = nombre(i.get("balcon"))
        logts = int(b.p.get("nombre_de_logements") or 0)
        x = r.random()
        b.balcon = d > 0 if d is not None else x < PART_BALCON.get((famille(b), b.epoque), 0.2)
        if b.epoque == "ancien" and famille(b) != "maison" and not b.balcon:
            # les photos montrent plus de garde-corps en fer que les diagnostics, qui ne voient que ce qui dépasse et fait de l'ombre : un par façade au village, à toutes les travées en ville
            b.balcon = r.random() < (0.55 if b.niv >= 4 or (b.niv == 3 and logts >= 3) else 0.20)
        b.urbain = b.epoque == "ancien" and (b.niv >= 4 or (b.niv == 3 and logts >= 3))
        if b.type in ("immeuble", "hlm") and b.epoque != "ancien" and logts == 0 and b.p.get("usage_1") != "Résidentiel":
            b.balcon = False                                     # bureaux, administrations, salles
        v = [nombre(i.get(c)) or 0 for c in COTES]
        b.vitre = [z >= 0.3 for z in v] if sum(v) >= 2 and logts == 1 else None
        b.pignon = r.random(4) < PIGNON_AVEUGLE[b.epoque]
        b.petits = r.random(4) < 0.5
        b.souffrance = r.random(4) < 0.35
        if b.type in ("annexe", "abri"):
            b.pignon[:] = True

    regl0, FA.reglages = FA.reglages, reglages

    # ---------- ouvertures ----------
    prog0 = FA.programme

    def programme(b, n, face):
        if getattr(b, "jour", False):
            return None
        if getattr(b, "loin", False):                            # version lointaine : des fenêtres, jamais de balcon
            return ("IMM" if b.type in ("immeuble", "hlm") and b.epoque != "ancien" else b.fenetre, False) if 0 < n <= 26 else None
        if b.type in FA.ANCIENS + FA.MODERNES + ("immeuble", "hlm") and face != "cote":
            return None                                          # composée travée par travée, par les fonctions ci-dessous
        return prog0(b, n, face)

    FA.programme = programme
    simple0 = batiments.LO.simplifie

    def simplifie(b, site):
        b.loin = True
        try:
            return simple0(b, site)
        finally:
            b.loin = False

    batiments.LO.simplifie = simplifie
    ouv0 = FA.ouvertures

    def ouvertures(b, n, face, k):
        t = ouv0(b, n, face, 0) if k == 0 else [b.fenetre if b.type in FA.MODERNES else "FVB"] * n
        fen = b.fenetre if b.type in FA.MODERNES else "FVB"
        if k == 0 and face != "rue":                             # une seule grande ouverture sur le jardin ; en ville, une porte plutôt qu'un balcon au ras du sol
            j = b.sig % n
            t = [fen] * n
            t[j] = "BAIE" if b.type in FA.MODERNES else "PORTE_A"
        elif k > 0 and b.balcon and (face == "rue") == (b.graine % 4 != 0):
            t = ["PFV"] * n if b.urbain and face == "rue" else [*t[:b.sig // 13 % n], "PFV", *t[b.sig // 13 % n + 1:]]
        return t

    FA.ouvertures = ouvertures
    et0 = FA.etage

    def jours(b, n, w):
        return ["PETITE" if (k + b.sig + int(w.A[0])) % 2 == 0 else "AVEUGLE" for k in range(n)]

    rez0 = FA.rez
    FA.rez = lambda b, n, w, face: jours(b, n, w) if getattr(b, "jour", False) else rez0(b, n, w, face)

    def etage(b, n, w, face):
        if getattr(b, "jour", False):
            return jours(b, n, w)
        if b.type in ("immeuble", "hlm"):
            if b.epoque == "ancien":
                return ["PFV" if b.balcon and face == "rue" and (b.urbain or k == b.sig // 13 % n) else "FVB" for k in range(n)]
            if not b.balcon:
                return FA.melange(b, n, "IMM", 13, 0.55, 0.3) if face == "cote" and n <= 4 else ["IMM"] * n
        return et0(b, n, w, face)

    FA.etage = etage

    # ---------- murs aveugles ----------
    fac0 = FA.facade

    def facade(M, b, w, site, details):
        if "lim" not in L:
            L["lim"] = Limites(ctx, site.lab, [(ln, d) for ln, d, niv, nat in site.axes if niv == 0])
        if w.face != "aveugle" and b.type not in ("eglise", "fort", "serre", "hangar", "commerce", "agricole"):
            lim, _, _, bouche = L["lim"].mesure(b, w)
            c = int(round(np.arctan2(w.n[1], w.n[0]) / (np.pi / 2))) % 4
            vieux = b.epoque == "ancien" and b.type in ("ville_ancien", "immeuble", "mas")
            if (lim >= 0.6 and w.face != "rue") or bouche >= 0.6:   # la façade principale reste percée : devant elle, la parcelle est un chemin ou une placette mal classés
                if vieux and bouche < 0.6 and w.zb < w.sol[0] and b.souffrance[c]:
                    w.face, b.jour = "cote", True
                else:
                    w.face = "aveugle"
            elif w.face != "rue" and b.vitre is not None and not b.vitre[c]:
                w.face = "aveugle"
            elif w.face == "cote" and b.vitre is None and b.pignon[c]:
                w.face = "aveugle"
            elif w.face == "cote" and vieux and b.petits[c]:
                b.jour = True
        try:
            fac0(M, b, w, site, details)
        finally:
            b.jour = False

    FA.facade = facade


if __name__ == "__main__":
    ici = os.path.dirname(os.path.abspath(__file__))
    sys.path[:0] = [os.path.join(ici, "..", "..", "generateur")]
    import bloc
    dossier = sys.argv.pop(6)
    init = bloc.Ctx.__init__

    def init2(self, donnees, communs, ix, iy):
        init(self, donnees, communs, ix, iy)
        applique(self, tables(dossier, f"{ix}_{iy}"))

    bloc.Ctx.__init__ = init2
    bloc.main()
