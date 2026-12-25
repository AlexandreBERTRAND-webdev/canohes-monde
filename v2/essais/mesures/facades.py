"""Mesure : ouvertures, balcons et loggias que le générateur pose sur chaque mur, et ce que dit la réalité (date, usage, parcelle du voisin).
Usage : python v2/essais/mesures/facades.py <communs> <données du bloc> <sortie> ix iy
La règle qui juge un mur est volontairement plus sévère que celle du générateur : elle ne connaît que les parcelles du cadastre, pas les terrains communaux.
Avec SANS_DPE=1, les diagnostics sont cachés au générateur : on mesure l'accord sur des bâtiments que la règle ne connaît pas.
Avec PLANCHE=1, une planche de façades à plat par genre de bâtiment (elevations.py).
Sortie : murs_<bloc>.csv, une ligne par morceau de mur (bilan_facades.py, croise_dpe.py, orientations.py et murs_nus.py les lisent)."""
import collections, csv, os, sys
os.environ["BATI_PROCESSUS"] = "1"                              # tout dans le même processus : les relevés se font ici
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(ICI, "..", "..", "generateur"), ICI]
import numpy as np
import shapely
from contexte import Ctx, journal
import relief, roulable, routes, batiments, batiments_facades as FA, batiments_limites as LI, batiments_styles as ST

COM, D, SORTIE, IX, IY = sys.argv[1:6]
VRAIES = ("FVB", "PFV", "PFB", "FVR", "BAIE", "IMM", "LOGGIA", "ECOLE", "VITRINE", "PIERRE")       # fenêtres ou baies par lesquelles on voit chez le voisin
MURS, COUR = [], None
_rect, _facade, _bande = FA.rect, FA.facade, FA.bande
LETTRE = dict(AVEUGLE=".", PETITE="p", PFV="g", PFB="B", BAIE="b", LOGGIA="l", PORTE_A="D", PORTE_M="D", HALL="H", GARAGE="G", COCHERE="C", VITRINE="V")       # le reste : F, une fenêtre


def bande(M, b, w, z0, hf, etages, types, cw, marge, zbas=None, v0=0, *a, **k):
    """Travées de chaque étage, du bas vers le haut : « DFG|FFF » = porte, fenêtre, garage, puis trois fenêtres."""
    if COUR is not None:
        n, COUR["n"] = COUR["n"], COUR["n"] + 1
        if not n:
            COUR["rangs"] += [(z0 + e * hf, "".join(LETTRE.get(t, "F") for t in types)) for e in range(etages)]
    _bande(M, b, w, z0, hf, etages, types, cw, marge, zbas, v0, *a, **k)
    if COUR is not None:
        COUR["n"] -= 1


def rect(M, b, w, sa, sb, za, zb, ua, ub, va, vb, typ, n, mat=None, col=None, pied=False, melange=False, **k):
    if COUR is not None:
        COUR["mat"][mat or b.mur] += (sb - sa) * (zb - za)
    if COUR is not None and typ != "AVEUGLE" and sb - sa >= 0.02 and zb - za >= 0.02:
        for y in range(max(0, int(np.ceil(va - 0.5))), int(np.floor(vb - 0.5)) + 1):
            for x in range(n):
                if ua <= x + 0.5 <= ub:
                    COUR["o"][("r" if y == 0 else "e") + typ] += 1
    _rect(M, b, w, sa, sb, za, zb, ua, ub, va, vb, typ, n, mat, col, pied, melange, **k)


def facade(M, b, w, site, details):
    """Un relevé par mur. Un mur à boutiques est découpé par batiments_magasins.au_pied, qui rappelle facade() pour chaque morceau : on garde les morceaux, pas le mur entier une seconde fois."""
    global COUR
    dehors, COUR = COUR, dict(b=b, w=w, o=collections.Counter(), mat=collections.Counter(), bal=0, bals=[], rangs=[], n=0)
    n0, m0 = len(details), len(MURS)
    try:
        _facade(M, b, w, site, details)
        if len(MURS) == m0 or COUR["mat"]:                       # sinon déjà relevé, morceau par morceau
            if not COUR["mat"]:
                COUR["mat"][b.mur if w.vu else getattr(b, "mur2", b.mur)] = 1
            COUR["bals"] = [round(d[3] - d[2], 1) for d in details[n0:] if d[0] == "balcon" and len(d) < 6]       # les petits balcons d'une porte-fenêtre se comptent à part (lettre B)
            COUR["bal"] = len(COUR["bals"])
            MURS.append(COUR)
    finally:
        COUR = dehors


FA.rect, FA.facade, FA.bande = rect, facade, bande
BOITES, _recule = [], roulable.recule


def recule(ctx, r, *a, **k):
    q = _recule(ctx, r, *a, **k)
    BOITES.append((r[1] * r[2], q[1] * q[2]))
    return q


roulable.recule = recule                                        # boîtes lointaines rognées par la chaussée : combien, et de combien


def severe(ctx, site):
    """Limites où seule une rue ou un chemin suivi par la BD TOPO n'est pas un voisin."""
    axes = [(ln, d) for ln, d, niv, nat in site.axes if niv == 0]
    L = LI.Limites(ctx, ctx._bati_lab, axes)
    arbre = shapely.STRtree([a[0] for a in axes])
    for i, (g, p) in enumerate(ctx.couche("cadastre")):
        lg = sum(axes[k][0].intersection(g).length for k in arbre.query(g))
        L.ouverte[i + 1] = lg > 8 and g.area / lg < 22
    L.batie[:] = False
    L.batie[np.unique(L.lab[ctx._bati_lab > 0])] = True
    return L


def main():
    ctx = Ctx(D, COM, IX, IY)
    bloc = f"{IX}_{IY}"
    relief.preparer(ctx)
    routes.construire(ctx)
    sites = []
    init = batiments.Site.__init__

    def init2(self, *a, **k):
        init(self, *a, **k)
        sites.append(self)

    batiments.Site.__init__ = init2
    batiments.construire(ctx)
    lim, sien = severe(ctx, sites[0]), sites[0].limites
    lignes = []
    for m in MURS:
        b, w = m["b"], m["w"]
        if not ctx.dedans(b.x, b.y):
            continue
        part, dist, bati, bouche = lim.mesure(b, w)
        P = w.p((w.s0 + w.s1) / 2, 0)
        o, R = m["o"], b.reel
        lignes.append(dict(bloc=bloc, cleabs=b.p.get("cleabs"), type=b.type, public=b.public or "", epoque=b.epoque, a_jeu=b.annee, a_topo=ST.annee(b.p) or "", a_reel=(R.annee if R else ST.annee(b.p)) or "", douteuse=int(bool(R and R.douteuse)), usage=b.p.get("usage_1"), nature=b.p.get("nature"),
                           logts=max(int(b.p.get("nombre_de_logements") or 0), b.logts), logts_groupe=R.logements_groupe if R else 0, diag="" if not R else "oui" if R.balcon_groupe else f"non{R.sans_balcon}" if R.sans_balcon else "non" if R.balcon_groupe is False else "",
                           aire=round(b.g.area, 1), h=round(b.h, 1), haut_bati=round(b.haut, 1), niv=b.niv, plat=int(b.plat), mitoyen=round(b.mitoyen, 2), densite=b.densite, commerces=len(b.commerces),
                           x=round(float(P[0]) + ctx.XO, 1), y=round(float(P[1]) + ctx.YO, 1), nx=round(float(w.n[0]), 3), ny=round(float(w.n[1]), 3), mur=max(m["mat"], key=m["mat"].get), fenetre=b.fenetre,
                           long=round(w.s1 - w.s0, 2), haut=round(w.haut((w.s0 + w.s1) / 2) - w.zb, 2), face=w.face, jour=int(w.jour), dessus=int(w.zb > w.sol[0] + 0.5), limite=round(part, 2), limite_jeu=round(sien.mesure(b, w)[0], 2), d_limite=dist, voisin_bati=int(bati), bouche=round(bouche, 2),
                           vraies=sum(v for k, v in o.items() if k[1:] in VRAIES), petites=o["rPETITE"] + o["ePETITE"], garage=o["rGARAGE"], grande=o["rINDUS"] + o["rGRANGE"] + o["rPORTAIL"], porte=o["rPORTE_A"] + o["rPORTE_M"] + o["rHALL"] + o["rCOCHERE"], pfv_etage=o["ePFV"] + o["ePFB"], pfv_rez=o["rPFV"], baie_etage=o["eBAIE"], baie_rez=o["rBAIE"], loggia=o["eLOGGIA"] + o["rLOGGIA"], balcon=m["bal"],
                           insee=b.insee or "", vu=int(w.vu), seconde=int(bool(w.seconde)), cochere=o["rCOCHERE"], rangs="|".join(t for _, t in sorted(m["rangs"])), balcon_long=max(m["bals"], default=0), garde_corps=b.garde_corps if m["bal"] else "", bas=round(w.zb - w.sol[0], 1), saillant=o["ePFB"], en_face=int(sien.rue_en_face(b, w, sites[0]))))
    os.makedirs(SORTIE, exist_ok=True)
    with open(os.path.join(SORTIE, f"murs_{bloc}.csv"), "w", newline="") as f:
        e = csv.DictWriter(f, lignes[0].keys())
        e.writeheader()
        e.writerows(lignes)
    if os.environ.get("PLANCHE"):
        import random, elevations
        random.seed(4)
        ctx._site, G = sites[0], {}
        for b in ctx._bati:
            if b.g.area > 28 and not b.monument and not b.ouvert:
                G.setdefault(b.gf if b.gf != "autre" else b.type, []).append(b)
        for g, q in G.items():
            random.shuffle(q)
            elevations.planche(ctx, q[:24 if g in ("village", "ville", "maison", "public") else 12], os.path.join(SORTIE, f"facades_{bloc}_{g}.jpg"))
    if BOITES:
        k = [e / max(a, 1e-6) for a, e in BOITES]
        journal(bloc, f"boîtes lointaines : {len(k)}, raccourcies {sum(v < 0.99 for v in k)}, de plus d'un quart {sum(v < 0.75 for v in k)}, de plus de la moitié {sum(v < 0.5 for v in k)}")
    journal(bloc, len(lignes), "morceaux de murs,", len({l["cleabs"] for l in lignes}), "bâtiments")


if __name__ == "__main__":
    main()
