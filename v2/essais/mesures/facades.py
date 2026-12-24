"""Mesure : ouvertures, balcons et loggias que le générateur pose sur chaque mur, et ce que dit la réalité (date, usage, parcelle du voisin).
Usage : python v2/essais/mesures/facades.py <communs> <données du bloc> <sortie> ix iy [--regles]
--regles : applique les règles de l'essai (v2/essais/mesures/facades_regles.py) avant de compter. La table bati_<bloc>.csv (bdnb.py), si elle est dans <sortie>, donne les années.
Sortie : murs_<bloc>[_regles].csv, une ligne par morceau de mur, et bilan_<bloc>[_regles].json."""
import collections, csv, json, os, sys
os.environ["BATI_PROCESSUS"] = "1"                              # tout dans le même processus : les relevés se font ici
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(ICI, "..", "..", "generateur"), ICI]
import numpy as np
from contexte import Ctx, journal
import relief, routes, batiments, batiments_facades as FA, batiments_styles as ST, facades_regles

COM, D, SORTIE, IX, IY = sys.argv[1:6]
REGLES = "--regles" in sys.argv
NOMS = {v: k for k, v in FA.T.items()}
VRAIES = ("FVB", "PFV", "FVR", "BAIE", "IMM", "LOGGIA", "ECOLE", "VITRINE", "PIERRE")       # fenêtres ou baies par lesquelles on voit chez le voisin


def melangeB(a, b):
    M = 0xFFFFFFFF
    h = (a * 0x9E3779B1 & M) ^ (b * 0x85EBCA77 & M)
    h ^= h >> 15; h = h * 0x2C1B3C6D & M; h ^= h >> 12; h = h * 0x297A2D39 & M
    return h ^ (h >> 15)


def ouverture(t, mel, x, y, n, h, s):
    """Copie de ouverture() de batiments_fs.glsl."""
    fen, grande = 1 if not mel or s // 5 % 5 < 3 else 3, (x + s // 17) % 3 == 0
    if t == 20:
        if y > 0:
            g = s // 11 % 5
            return 2 if (grande if mel else g < 2 or (g == 2 and x == s // 13 % n)) else fen
        p = s // 7 % n
        if x == p:
            return 7 if mel else 9 if n > 2 and s % 9 == 0 else 6
        if n > 1 and x == (p + 1) % n and s // 3 % 10 < (5 if mel else 2):
            return 8
        return 6 if not mel and n > 3 and s % 2 == 0 and x == (p + 2) % n else fen
    if t == 23:
        if y > 0:
            return 2 if mel and grande else fen
        return (4 if mel else 2) if (x + s) % 3 == 0 or (n < 3 and x == 0) else fen
    if not mel:
        return t
    if t in (11, 4):
        return (12 if t == 11 else 4) if (x + s) % (2 + s // 7 % 3) == 0 else 11
    if t == 5:
        return 0 if h < 0.5 else 5 if h < 0.8 else 11
    if t == 18:
        return 0 if h < 0.4 else 18
    return 0 if h < 0.22 and n > 2 else 5 if h < 0.42 else t


# ---------- relevés posés sur le générateur ----------
MURS, COUR = [], None
_rect, _facade = FA.rect, FA.facade


def rect(M, b, w, sa, sb, za, zb, ua, ub, va, vb, typ, n, mat=None, col=None, pied=False, melange=False):
    if COUR is not None and typ != "AVEUGLE" and sb - sa >= 0.02 and zb - za >= 0.02:
        t, s = FA.T[typ], FA.signature(b)
        for y in range(max(0, int(np.ceil(va - 0.5))), int(np.floor(vb - 0.5)) + 1):
            for x in range(n):
                if ua <= x + 0.5 <= ub:
                    c = ouverture(t, melange, x, y, n, (melangeB(s, x + 64 * y + 4096 * n) >> 16) / 65535, s)
                    if c:
                        COUR["o"][("r" if y == 0 else "e") + NOMS[c]] += 1
    _rect(M, b, w, sa, sb, za, zb, ua, ub, va, vb, typ, n, mat, col, pied, melange)


def facade(M, b, w, site, details):
    global COUR
    COUR = dict(b=b, w=w, o=collections.Counter(), bal=0, zv=getattr(w, "zb", None))
    n0 = len(details)
    _facade(M, b, w, site, details)
    COUR["bal"] = sum(d[0] == "balcon" for d in details[n0:])
    MURS.append(COUR)
    COUR = None


FA.rect, FA.facade = rect, facade


def main():
    ctx = Ctx(D, COM, IX, IY)
    bloc = f"{IX}_{IY}"
    infos = facades_regles.tables(os.environ.get("TABLES", SORTIE), bloc)
    if REGLES:
        facades_regles.applique(ctx, infos)
    relief.preparer(ctx)
    routes.construire(ctx)
    batiments.construire(ctx)
    lim = facades_regles.Limites(ctx, ctx._bati_lab, [(ln, d) for ln, d, niv, nat in batiments.R.axes_routes(ctx) if niv == 0])
    lignes = []
    for m in MURS:
        b, w = m["b"], m["w"]
        if not ctx.dedans(b.x, b.y):
            continue
        part, dist, bati, bouche = lim.mesure(b, w)
        P = w.p((w.s0 + w.s1) / 2, 0)
        o = m["o"]
        i = infos.get(b.p.get("cleabs"), {})
        lignes.append(dict(bloc=bloc, cleabs=b.p.get("cleabs"), type=b.type, epoque=b.epoque, a_jeu=b.annee, a_topo=getattr(ST, "annee_topo", ST.annee)(b.p) or "", a_bdnb=i.get("a_ffo", ""), a_dpe=i.get("a_dpe2", ""), usage=b.p.get("usage_1"), logts=int(b.p.get("nombre_de_logements") or 0), aire=round(b.g.area, 1), h=round(b.h, 1), niv=b.niv, plat=int(b.plat),
                           mitoyen=round(b.mitoyen, 2), densite=b.densite, commerces=len(b.commerces), loggias=int(getattr(b, "loggias", 0)), x=round(float(P[0]) + ctx.XO, 1), y=round(float(P[1]) + ctx.YO, 1), nx=round(float(w.n[0]), 3), ny=round(float(w.n[1]), 3),
                           long=round(w.s1 - w.s0, 2), haut=round(w.haut((w.s0 + w.s1) / 2) - w.zb, 2), face=w.face, dessus=int(w.zb > w.sol[0] + 0.5), limite=round(part, 2), d_limite=dist, voisin_bati=int(bati), bouche=round(bouche, 2),
                           vraies=sum(v for k, v in o.items() if k[1:] in VRAIES), petites=o["rPETITE"] + o["ePETITE"], garage=o["rGARAGE"], porte=o["rPORTE_A"] + o["rPORTE_M"] + o["rHALL"] + o["rCOCHERE"], pfv_etage=o["ePFV"], pfv_rez=o["rPFV"], baie_etage=o["eBAIE"], baie_rez=o["rBAIE"], loggia=o["eLOGGIA"] + o["rLOGGIA"], balcon=m["bal"]))
    suf = "_regles" if REGLES else ""
    os.makedirs(SORTIE, exist_ok=True)
    with open(os.path.join(SORTIE, f"murs_{bloc}{suf}.csv"), "w", newline="") as f:
        e = csv.DictWriter(f, lignes[0].keys()); e.writeheader(); e.writerows(lignes)
    journal(bloc, len(lignes), "morceaux de murs,", len({l["cleabs"] for l in lignes}), "bâtiments")


if __name__ == "__main__":
    main()
