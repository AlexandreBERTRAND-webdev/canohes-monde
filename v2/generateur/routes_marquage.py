"""Marquage au sol français.

Les lignes continues et discontinues longues (axe, voies, rives) sont dessinées par le jeu à partir d'un code par triangle de chaussée :
  bits 0-2 : axe     0 rien, 1 T1 (3 m / 10 m), 2 T3 (3 m / 1,33 m), 3 continue, 4 deux voies, 5 trois voies, 6 autoroute 2 voies, 7 autoroute 3 voies
  bits 3-5 : rives   0 rien, 1 deux côtés (T2), 2 gauche, 3 droite, 4 autoroute (continue à gauche, bande d'arrêt d'urgence T4 à droite),
                     5 continue à gauche et T2 à droite, 6 continue à gauche seule, 7 T2 à droite seule
  bits 6-7 : famille 0 enrobé, 1 enrobé de ville (plaques d'égout, tranchées), 2 autre revêtement (bits 0-2 : 0 grave, 1 terre, 2 voie sans voitures, 3 béton ;
             pour la voie sans voitures, bits 3-5 : 0 rue piétonne, 1 piste cyclable en enrobé à ligne blanche, 2 rouge, 3 verte, 4 bleue, comme le dit OpenStreetMap)
Le reste (lignes d'arrêt, cédez-le-passage, passages piétons ici ; flèches, zébras, stationnement dans routes_peinture) est posé en triangles dans la couche `marquage`."""
import json
import math
import os
import numpy as np
import shapely
from scipy import ndimage as ndi
from shapely.geometry import LineString, Point, Polygon

AXE = dict(rien=0, t1=1, t3=2, continue_=3, voies2=4, voies3=5, a2=6, a3=7)
VILLE, AUTRE = 64, 128
BLANC = np.array([0.93, 0.93, 0.91])
DZ = 0.012                                                      # épaisseur des bandes posées, en m


PISTES = {"grave": 0, "terre": 1, "dalles": 2, "beton": 3, "rouge": 2 + 8 * 2, "vert": 2 + 8 * 3, "bleu": 2 + 8 * 4}


def _piste(ctx, v):
    """Revêtement d'une piste cyclable : ce qu'OpenStreetMap en dit (donnees66/pistes_cyclables.json, voir departement/pistes.py), sinon enrobé gris à ligne blanche."""
    if not hasattr(ctx, "_pistes"):
        L = [(r, LineString(np.array(c) - [ctx.XO, ctx.YO])) for r, c in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "donnees66", "pistes_cyclables.json")))]
        L = [q for q in L if q[1].intersects(ctx.cadre_m)]; ctx._pistes = (shapely.STRtree([g for _, g in L]), L)
    arbre, L = ctx._pistes
    if L:
        P = [Point(v.P[int(k)]) for k in np.linspace(0, len(v.P) - 1, 5)]; vote = {}
        for p in P:
            k = arbre.query_nearest(p, max_distance=5.0, all_matches=False)
            r = L[int(k[0])][0] if len(k) else None; vote[r] = vote.get(r, 0) + 1
        r = max(vote, key=vote.get)
        if r:
            return PISTES[r]
    return 2 + 8


def revetement(ctx, v):
    """Code sans aucun trait."""
    if v.n == 5:
        return AUTRE + (1 if v.chemin else 0)
    if v.n != 6:
        return 0
    if not hasattr(v, "_rev"):
        v._rev = AUTRE + (_piste(ctx, v) if v.p.get("nature_de_la_restriction") in ("Piste cyclable", "Voie verte") else 2)
    return v._rev


def nb_voies(v):
    """Nombre de voies de circulation d'une chaussée à sens unique."""
    if v.n == 2:
        return max(1, min(3, v.vo or 2))
    return max(1, min(3, v.vo or 1)) if v.l >= 6.2 else 1


# ---------------------------------------------------------------- lignes longues

def plan_bande(ctx, v, a, b):
    """Stations d'une bande [a, b] et code de marquage de chaque intervalle."""
    st = v.st[(v.st > a) & (v.st < b)]
    if v.n >= 5:
        k = np.unique(np.r_[a, st, b])
        return k, np.full(len(k) - 1, revetement(ctx, v))
    i = np.arange(a, b)
    peint = _axe(ctx, v, a, b) + 8 * _rives(ctx, v, a, b)
    if v.niv == 0 and not ctx.voirie.esplanade.is_empty:        # devant un péage, plus de voies : seulement les lignes de guidage
        peint[shapely.contains_xy(ctx.voirie.esplanade, *((v.P[a:b] + v.P[a + 1:b + 1]) / 2).T)] = 0
    code = peint + VILLE * ctx.voirie.habite(v)[a:b]
    change = i[1:][np.diff(code) != 0]
    k = np.unique(np.r_[a, st, change, b])
    return k, code[k[:-1] - a]


def relevee(v):
    """Largeur de la chaussée dans la BD TOPO, avant tout élargissement par le jeu ; 0 si elle n'est pas connue."""
    try:
        return float(v.p.get("largeur_de_chaussee") or 0)
    except (TypeError, ValueError):
        return 0.0


def _axe(ctx, v, a, b):
    """Code d'axe par petit intervalle. Hors des villes, une route de moins de 5 m n'a pas de ligne au milieu : deux voitures s'y croisent au pas."""
    n = b - a
    if v.n == 4:
        return np.zeros(n, int)
    if v.sens:
        nv = nb_voies(v)
        if v.n == 2:                                            # chaussée resserrée : moins de voies, mais toutes à 3,5 m
            large = ndi.minimum_filter1d(v.hw, 25, mode="nearest")[a:b]
            return np.array([0, 0, AXE["a2"], AXE["a3"]])[np.clip(((2 * large - 1.7) / 3.5).astype(int), 1, nv)]
        return np.full(n, {1: 0, 2: AXE["voies2"], 3: AXE["voies3"]}[nv])
    if v.l < 5.0 or (v.imp >= 5 and not v.num and v.l < (6.2 if v.urb else 5.6)):
        return np.zeros(n, int)
    if v.vo == 3 and v.l >= 8.5:
        return np.full(n, AXE["voies3"])
    if not v.urb and 0 < relevee(v) < 5.0:
        return np.zeros(n, int)
    s = (v.S[a:b] + v.S[a + 1:b + 1]) / 2
    pas = max(float(np.mean(np.diff(v.S[a:b + 1]))), 0.5)
    code = np.full(n, AXE["t1"])
    ville = ctx.voirie.habite(v)[a:b]
    serre = np.abs((v.kap[a:b] + v.kap[a + 1:b + 1]) / 2) > np.where(ville, 1 / 45.0, 1 / 130.0)
    if serre.any():
        dil = lambda m, d: ndi.binary_dilation(m, iterations=max(1, int(d / pas)))
        virage = dil(serre, 8)
        code[dil(virage, 39)] = AXE["t3"]
        code[virage] = AXE["continue_"]
    lim, app = np.where(ville, 10.0, 16.0), np.where(ville, 26.0, 55.0)
    for k, d in ((a, s - v.S[a]), (b, v.S[b] - s)):
        if 0 < k < len(v.S) - 1:                                # la bande s'arrête devant une route prioritaire
            code[(d < app) & (code == AXE["t1"])] = AXE["t3"]
            code[d < lim] = AXE["continue_"]
    return code


def _rives(ctx, v, a, b):
    """Code de rive par petit intervalle ; la ligne s'interrompt devant les débouchés. Sur une route ordinaire, il faut 6 m de chaussée dans la BD TOPO (5,5 m sur les grands axes) : en dessous,
    la photo ne montre presque jamais de ligne au bord."""
    n = b - a
    champs = ~ctx.voirie.habite(v)[a:b]
    rapide = v.n == 2 or (v.sens and v.n == 1 and (v.vit >= 60 or champs.mean() > 0.5))
    trace = np.ones(n, bool) if rapide or v.n == 3 else champs & (v.l >= 4.9 if v.imp <= 4 and not v.num else v.l >= 3.9 and v.num != "")
    if not rapide and v.n != 3 and not v.sens and relevee(v) < (5.5 if v.imp <= 2 else 6.0):
        trace &= False
    if v.n == 4 or not trace.any():
        return np.zeros(n, int)
    E = ctx.voirie.E[v.niv]
    shapely.prepare(E)
    P = (v.P[a:b] + v.P[a + 1:b + 1]) / 2; N = v.N[a:b]; hw = (v.hw[a:b] + v.hw[a + 1:b + 1]) / 2
    ouvert = [shapely.contains_xy(E, *(P + N * (sg * (hw + 0.35))[:, None]).T) for sg in (1, -1)]
    if v.sens < 0:
        ouvert = ouvert[::-1]                                   # gauche et droite s'entendent dans le sens de la circulation
    g, d = ouvert
    if v.n == 2 and nb_voies(v) > 1:
        return np.where(d, 5, 4)
    if rapide:
        return np.select([g & d, d, g], [0, 6, 7], 5)
    return np.where(trace, np.select([g & d, d, g], [0, 2, 3], 1), 0)


# ---------------------------------------------------------------- vitesse

def _osm_routes(ctx):
    """Routes OpenStreetMap proches du bloc qui portent une limite de vitesse ou des flèches : arbre, lignes, étiquettes. Lues une fois."""
    if hasattr(ctx, "_osmv"):
        return ctx._osmv
    ctx._osmv = None
    f = os.path.join(ctx.COM, "osm_routes.json")
    if os.path.exists(f):
        from pyproj import Transformer
        lo, la = Transformer.from_crs(2154, 4326, always_xy=True).transform([ctx.XO - 200, ctx.XO + ctx.COTE + 200], [ctx.YO - 200, ctx.YO + ctx.COTE + 200])
        lignes, tags = [], []
        T = Transformer.from_crs(4326, 2154, always_xy=True)
        for t, c in json.load(open(f)):
            if len(c) < 2 or not (min(lo) - 0.01 < c[0][0] < max(lo) + 0.01 and min(la) - 0.01 < c[0][1] < max(la) + 0.01):
                continue
            if not str(t.get("maxspeed") or "").isdigit() and not t.get("turn:lanes"):
                continue
            X, Y = T.transform([q[0] for q in c], [q[1] for q in c])
            lignes.append(LineString(np.column_stack([np.array(X) - ctx.XO, np.array(Y) - ctx.YO]))); tags.append(t)
        if lignes:
            ctx._osmv = dict(arbre=shapely.STRtree(lignes), tags=tags, lignes=lignes)
    return ctx._osmv


def vitesse(ctx, v):
    """Vitesse limite en km/h : OpenStreetMap si la rue y figure, sinon la règle générale."""
    o = _osm_routes(ctx); trouve = []
    if o is not None and v.n < 5:
        k0 = len(v.P) // 2; m = Point(v.P[k0])
        for k in o["arbre"].query(m, predicate="dwithin", distance=6.0):
            t, g = o["tags"][int(k)], o["lignes"][int(k)]
            s = g.project(m); p, q = (np.array(g.interpolate(max(0.0, s + e)).coords[0]) for e in (-3, 3)); u = (q - p) / (np.hypot(*(q - p)) + 1e-9)
            lim = str(t.get("maxspeed") or "")
            if lim.isdigit() and abs(u @ v.T[k0]) > 0.85 and (t["highway"] == "motorway") == (v.n == 2 and v.num.startswith("A")) and ("tunnel" in t) == (v.niv < 0):
                trouve.append((g.distance(m), int(lim)))
        if trouve:
            return min(trouve)[1]
    ville = ctx.voirie.habite(v).mean() > 0.4
    if v.n == 2:
        return 130 if v.num.startswith("A") else 110
    if v.n in (3, 4):
        return 50 if v.n == 3 and not ville else 30
    if v.n == 5:
        return 30
    if ville:
        return 50 if v.imp <= 4 else 30
    return 90 if v.n == 1 else 80 if v.imp <= 4 else 50


# ---------------------------------------------------------------- traits posés

def prepare(ctx):
    """Passages piétons et régimes de priorité, connus avant le maillage des trottoirs."""
    ctx.passages, ctx.regimes = [], []
    vo = ctx.voirie
    if 0 not in vo.haut:
        return
    f = os.path.join(ctx.D, "osm.json")
    pts = json.load(open(f)) if os.path.exists(f) else []
    vus = []
    for x, y, t in pts:
        if t.get("highway") == "crossing" and t.get("crossing") not in ("unmarked", "no") and t.get("crossing:markings") != "no":
            v, k = _voie_proche(vo, x, y, lambda w: w.n in (0, 1, 3), 3.0)
            if v is None or any(math.hypot(x - a, y - b) < 5 for a, b in vus):
                continue
            vus.append((x, y))
            s = _passage_degage(v, float((np.array([x, y]) - v.P[k]) @ v.T[k] + v.S[k]))
            c = _point_droit(v, s) if s is not None else None
            if c and all(math.hypot(*(c["p"] - q["p"])) > 4.5 for q in ctx.passages):
                ctx.passages.append(c)
    for v in vo.voies:
        if v.niv == 0 and v.n < 4:
            _regimes(ctx, v, pts)


def _voie_proche(vo, x, y, filtre, marge):
    h = vo.haut[0]
    d, i = h.arbre.query([x, y], k=min(24, len(h.P)))
    for a, b in zip(np.atleast_1d(d), np.atleast_1d(i)):
        v = h.voies[h.qui[b]]
        if a < v.l / 2 + marge and filtre(v):
            return v, int(h.loc[b])
    return None, 0


def _point(v, s):
    """Repère local de la voie à l'abscisse s."""
    f = lambda a: np.array([np.interp(s, v.S, a[:, k]) for k in range(a.shape[1])]) if a.ndim == 2 else float(np.interp(s, v.S, a))
    n = f(v.N); n /= np.hypot(*n)
    return dict(v=v, s=s, p=f(v.P), n=n, t=np.array([n[1], -n[0]]), hw=f(v.hw))


def _passage_degage(v, s, large=1.6, loin=9.0):
    """Abscisse la plus proche où un passage piéton tient tout entier hors des carrefours, donc bien droit en travers de la rue ; None s'il n'y en a pas."""
    c = np.arange(2.0, max(2.1, v.S[-1] - 1.9), 0.4)
    cede = np.interp(c[:, None] + np.array([-large, 0, large]), v.S, v.cede.astype(float)).max(1) > 0.01
    c = c[~cede]
    if not len(c):
        return None
    k = int(np.abs(c - s).argmin())
    return float(c[k]) if abs(c[k] - s) < loin else None


def _point_droit(v, s):
    """Comme `_point`, avec une direction moyennée sur 6 m : les bandes d'un passage en virage restent alignées."""
    c = _point(v, s); a, b = (_point(v, float(np.clip(s + e, 0, v.S[-1])))["p"] for e in (-3, 3))
    t = (b - a) / (np.hypot(*(b - a)) + 1e-9)
    return dict(c, t=t, n=np.array([-t[1], t[0]]))


def _regimes(ctx, v, pts):
    """Régime de priorité à chaque bout qui débouche sur une route prioritaire : stop, cédez-le-passage ou rien."""
    c = np.flatnonzero(~v.cede)
    if not len(c) or v.l < 3:
        return
    for bout, k in ((0, c[0]), (1, c[-1])):
        if (bout == 0 and k == 0) or (bout == 1 and k == len(v.S) - 1):
            continue
        if v.sens == (1 if bout == 0 else -1):
            continue                                            # sens unique qui s'éloigne du carrefour
        f = ctx.reseau.voies[v.chez[k - 1 if bout == 0 else k + 1]] if v.chez[k - 1 if bout == 0 else k + 1] >= 0 else None
        if f is None:
            continue
        p = v.P[k]
        osm = [(math.hypot(x - p[0], y - p[1]), t["highway"]) for x, y, t in pts if t.get("highway") in ("stop", "give_way") and abs(x - p[0]) < 14 and abs(y - p[1]) < 14]
        genre = min(osm)[1] if osm else None
        if f.n == 4:
            genre = "give_way"
        elif genre is None and f.imp <= 4 and f.imp < v.imp:
            genre = "stop" if not v.urb and f.imp <= 3 else "give_way"
        elif genre is None and f.n in (1, 2) and v.n == 3:
            genre = None                                        # insertion sur voie rapide : pas de ligne d'arrêt
        if genre:
            ctx.regimes.append(dict(v=v, k=int(k), bout=bout, genre=genre, sur=f, **{c_: q for c_, q in _point(v, float(v.S[k])).items() if c_ in ("p", "n", "t", "hw")}))


def abaisse(ctx, q):
    """Facteur de hauteur des trottoirs : 1 partout, presque 0 devant un passage piéton (bateau)."""
    q = np.asarray(q); r = np.ones(len(q))
    for c in ctx.passages:
        if not len(q) or np.abs(q - c["p"]).max(1).min() > 12:
            continue
        w = q - c["p"]
        d, lat = np.abs(w @ c["t"]), np.abs(w @ c["n"])
        m = (d < 3.2) & (lat < c["hw"] + 4.5)
        r[m] = np.minimum(r[m], 1 - 0.85 * np.clip((2.8 - d[m]) / 1.3, 0, 1) * np.clip((c["hw"] + 4.5 - lat[m]) / 1.1, 0, 1))
    return r


def boites_bateaux(ctx):
    """Emprises des bateaux : (partie basse, partie basse et rampes) pour découper les trottoirs aux bons endroits."""
    if hasattr(ctx, "_bateaux"):
        return ctx._bateaux
    def rect(c, d, e):
        t, n, L = c["t"] * d, c["n"] * (c["hw"] + e), c["p"]
        return Polygon([L - t - n, L + t - n, L + t + n, L - t + n])
    ctx._bateaux = (shapely.union_all([rect(c, 1.5, 3.4) for c in ctx.passages]), shapely.union_all([rect(c, 2.8, 4.5) for c in ctx.passages])) if ctx.passages else None
    return ctx._bateaux


def _pose(ctx, quadri, z_de, gris=1.0):
    """Quadrilatères blancs (n, 4, 2) posés sur la chaussée."""
    from routes_maille import pose
    from contexte import quads
    Q = np.asarray(quadri, float)
    if not len(Q):
        return
    z = z_de(Q.reshape(-1, 2)).reshape(-1, 4) + DZ
    V = np.dstack([Q, z])
    tri = quads(V[:, 0], V[:, 1], V[:, 2], V[:, 3])
    s = (tri[:, 1, 0] - tri[:, 0, 0]) * (tri[:, 2, 1] - tri[:, 0, 1]) - (tri[:, 1, 1] - tri[:, 0, 1]) * (tri[:, 2, 0] - tri[:, 0, 0])
    tri[s < 0] = tri[s < 0][:, ::-1]
    pose(ctx, "marquage", tri, np.zeros((len(tri), 3, 2)), BLANC * gris, 0)


def _rect(p, t, n, s0, s1, l0, l1):
    return [p + t * s0 + n * l0, p + t * s1 + n * l0, p + t * s1 + n * l1, p + t * s0 + n * l1]


def construire(ctx):
    vo = ctx.voirie
    if 0 not in vo.haut:
        return
    z = lambda q: vo.haut[0].z(q, 5.0, 0.0)
    Q = []
    for c in ctx.passages:                                      # bandes de 50 cm espacées de 60 cm environ, longues de 2,5 m
        larg = 2 * c["hw"] - 0.5
        n = max(2, int(round((larg + 0.6) / 1.1))); pas = larg / n
        for i in range(n):
            l = -larg / 2 + (i + 0.5) * pas
            Q.append(_rect(c["p"], c["t"], c["n"], -1.25, 1.25, l - 0.25, l + 0.25))
    for r in ctx.regimes:
        Q += _ligne_arret(r)
    _pose(ctx, Q, z)
    import routes_peinture
    routes_peinture.construire(ctx)


def _ligne_arret(r):
    """Ligne de stop (continue, 50 cm) ou de cédez-le-passage (T'2 : 50 cm / 50 cm) en travers de la voie qui arrive."""
    v, hw = r["v"], r["hw"]
    av = -1.0 if r["bout"] == 0 else 1.0                        # sens de marche vers le carrefour, le long de t
    droite = -av                                                # côté droit, le long de n
    l0, l1 = (0.12, hw - 0.15) if not v.sens and v.l >= 4.4 else (-hw + 0.15, hw - 0.15)
    if not v.sens and v.l < 4.4:
        l0, l1 = 0.0, hw - 0.12
    if v.n != 4 and r["genre"] == "stop":
        return [_rect(r["p"], r["t"] * av, r["n"] * droite, -0.55, -0.05, l0, l1)]
    n = max(1, int((l1 - l0) // 1.0)); pas = (l1 - l0) / n
    return [_rect(r["p"], r["t"] * av, r["n"] * droite, -0.55, -0.05, l0 + i * pas + pas * 0.25, l0 + i * pas + pas * 0.75) for i in range(n)]
