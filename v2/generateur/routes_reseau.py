"""Réseau routier d'un bloc : lecture BD TOPO, tracé en plan adouci, profil en long lissé, dévers.

Tout est calculé en local (fenêtre d'influence de quelques dizaines de mètres), à partir de tronçons complets :
deux blocs voisins trouvent donc la même route au même endroit. Le résultat est rangé dans `ctx.reseau`.

Vocabulaire
- tronçon : une ligne BD TOPO entre deux noeuds ; file : suite de tronçons qui se prolongent (la route « va tout droit »).
- point : échantillon de la file, tous les 2,5 m environ ; les points des noeuds sont communs aux tronçons qui s'y rejoignent.
- rang : ordre de priorité entre routes (0 = la plus importante). Une route de rang plus grand « cède » dans l'emprise d'une autre :
  elle épouse alors le plan de la route prioritaire, ce qui donne un carrefour sans marche ni bosse.
- z(s, lat) = z(s) + lat * dévers(s), lat positif à gauche du sens des points."""
import math
import numpy as np
import scipy.sparse as sp
import shapely
from scipy import ndimage as ndi
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from shapely.geometry import LineString
import roulable

NAT = {"Route à 1 chaussée": 0, "Route à 2 chaussées": 1, "Type autoroutier": 2, "Bretelle": 3, "Rond-point": 4,
       "Route empierrée": 5, "Chemin": 5}
PISTE = 6                                                       # voie interdite aux voitures : piste cyclable, rue piétonne
RAIL = 7                                                        # voie ferrée : prioritaire sur les routes (passages à niveau plats)
OUVERT = ("Libre", "A péage", "Restreint aux ayants droit")
SENS = {"Sens direct": 1, "Sens inverse": -1}
H = 2.5                                                         # pas des points, en m
ECART = 0.6                                                     # écart maximal au tracé BD TOPO, en m
RAIDE = (0.22, 0.34)                                            # pente au-delà de laquelle une rue, un chemin s'adoucit
FORCE_RAIDE = (12.0, 3.0)                                       # fermeté de cet adoucissement
MARCHES = 1.3                                                   # terrassement (m) au-delà duquel une rue trop raide est un escalier, pas une route
LIBRE = {True: 4.4, False: 3.0}                                 # hauteur libre (m) gardée sous un pont : rue ou route, chemin et piste
SEPARE = 0.8                                                    # largeur gardée entre deux chaussées de sens contraires, en m
# longueur de lissage du profil en long et du tracé en plan, selon l'importance (autoroute ... chemin)
LISSE_Z = {1: 30.0, 2: 26.0, 3: 22.0, 4: 18.0, 5: 13.0, 6: 9.0}
LISSE_XY = {1: 12.0, 2: 9.0, 3: 7.0, 4: 6.0, 5: 5.0, 6: 4.0}


# Tunnel du Puymorens (4,9 km) : ni la BD TOPO ni le laser n'en donnent l'altitude, et un bloc du milieu ne voit aucune des deux têtes : chacun
# inventait la sienne (marches de 60 à 200 m aux bords). Altitude de la route aux deux têtes, et au joint entre les deux tronçons (droite entre les têtes).
TETES = {(603243, 6160826): 1560.0, (600817, 6164397): 1520.5, (600739, 6164966): 1515.0}


class Voie:
    """Un tronçon : attributs utiles et indices de ses points dans les tableaux du réseau."""

    def __init__(self, brut, p, ctx):
        self.brut = brut                                        # sommets BD TOPO (n, 3), coordonnées locales
        self.p = p
        nat = p["nature"]
        ferme = p.get("acces_vehicule_leger") not in OUVERT
        self.n = PISTE if ferme else NAT[nat]
        self.chemin = nat == "Chemin"
        self.imp = min(6, max(1, int(p.get("importance") or 5)))
        if self.n == 2:
            self.imp = 1
        if self.n >= 5:
            self.imp = 6
        self.sens = SENS.get(p.get("sens_de_circulation"), 0)
        self.vo = int(p.get("nombre_de_voies") or 0)
        niv = str(p.get("position_par_rapport_au_sol") or "0")
        self.niv = int(niv) if niv.lstrip("-").isdigit() else 0  # « Gué ou radier » : au sol
        self.urb = bool(p.get("urbain"))
        self.num = p.get("cpx_numero") or ""
        self.nom = p.get("nom_voie_ban_gauche") or p.get("nom_voie_ban_droite") or p.get("nom_collaboratif_gauche") or ""
        self.vit = int(p.get("vitesse_moyenne_vl") or 30)
        self.esc = False                                        # rue en escalier : hors du réseau roulable
        self.l = self._largeur(p)
        bouts = [(round((q[0] + ctx.XO) * 10), round((q[1] + ctx.YO) * 10)) for q in (brut[0], brut[-1])]
        self.bouts = bouts                                      # clés des noeuds (décimètre, Lambert-93)
        self.a, self.b = (f"{round(q[0] + ctx.XO)},{round(q[1] + ctx.YO)}" for q in (brut[0], brut[-1]))
        self.mil = brut[len(brut) // 2]
        self._cle(ctx)
        self.idx = None                                         # indices de ses points, de a vers b
        self.file = self.rang = -1

    def _cle(self, ctx):
        """Clé de priorité, identique dans tous les blocs : giratoires, puis importance, puis largeur."""
        bouts, brut, mil = self.bouts, self.brut, self.mil
        self.cle = (0 if self.n == 4 else 1, self.imp if self.n < 6 else 9, -self.l, *min(bouts), *max(bouts), len(brut), round((mil[0] + ctx.XO) * 10), round((mil[1] + ctx.YO) * 10))

    def _largeur(self, p):
        w = float(p.get("largeur_de_chaussee") or 0)
        if self.n == PISTE:
            return 2.6
        if self.n == 5:
            return max(2.8, min(w, 4.0)) if w else (2.8 if self.chemin else 3.2)
        if self.n == 2:                                         # voies, bande d'arrêt d'urgence à droite, bande dérasée à gauche
            return max(w, 3.5 * min(3, max(self.vo, 1)) + 3.0 + 1.0)
        if self.sens and self.vo >= 2:
            return max(w, 3.3 * self.vo)
        dep = self.num[:1] in ("D", "N") and self.num and not self.urb and self.n == 0      # départementale de campagne
        if self.sens or self.vo == 1:
            return max(w, 4.0 if dep else 3.6 if self.sens else 3.2)
        if dep:                                                 # la BD TOPO arrondit souvent à 4 m une route où deux voitures se croisent
            return max(w, 5.6 if self.imp <= 3 else 5.2)
        return max(w or 4.5, 3.6)


class VoieFerree(Voie):
    """Voie ferrée : z est le dessus des rails, `l` la largeur du dessus du ballast."""

    def __init__(self, brut, p, ctx):
        super().__init__(brut, dict(p, nature="Route à 1 chaussée", acces_vehicule_leger="Libre", importance="1"), ctx)
        self.n, self.p, self.sens, self.urb = RAIL, p, 0, False
        self.etroite = p.get("largeur") == "Etroite"
        self.lgv = p.get("nature") == "LGV"
        self.electrifie = bool(p.get("electrifie"))
        self.vo = max(1, min(4, int(p.get("nombre_de_voies") or 1)))
        self.entraxe = 3.4 if self.etroite else 4.2 if self.lgv else 3.8
        self.l = (2.7 if self.etroite else 3.4) + (self.vo - 1) * self.entraxe
        self.bouts = [("rail", *q) for q in self.bouts]
        self.cle = (-1, -self.l, *min(self.bouts)[1:], *max(self.bouts)[1:], len(brut), 0, 0)

    def centres(self):
        """Décalage latéral de l'axe de chaque voie."""
        return [(i - (self.vo - 1) / 2) * self.entraxe for i in range(self.vo)]


# ---------------------------------------------------------------- lecture et files

def lit(ctx):
    """Tronçons du bloc et de sa marge, un objet Voie par ligne."""
    voies = []
    for g, p in ctx.couche("troncon_de_route"):
        if p["nature"] not in NAT or p.get("etat_de_l_objet") != "En service":
            continue
        for ln in getattr(g, "geoms", [g]):
            c = np.asarray(ln.coords, float)
            garde = np.r_[True, np.hypot(*np.diff(c[:, :2], axis=0).T) > 0.05]
            c = c[garde]
            if len(c) < 2:
                continue
            if c.shape[1] < 3:
                c = np.column_stack([c, np.full(len(c), -1000.0)])
            voies.append(Voie(c, p, ctx))
    for g, p in ctx.couche("troncon_de_voie_ferree", commun=True):
        if p.get("etat_de_l_objet") != "En service" and p.get("nature") != "Sans objet":
            continue
        for ln in getattr(g, "geoms", [g]):
            c = np.asarray(ln.coords, float)
            c = c[np.r_[True, np.hypot(*np.diff(c[:, :2], axis=0).T) > 0.05]]
            if len(c) > 1:
                voies.append(VoieFerree(c if c.shape[1] > 2 else np.column_stack([c, np.full(len(c), -1000.0)]), p, ctx))
    vus = {}
    for v in voies:
        vus.setdefault(v.cle, v)
    voies = sorted(vus.values(), key=lambda v: v.cle)
    for r, v in enumerate(voies):
        v.rang = r
    return voies


def _connus(ctx, ln, Q):
    """Points Q (n, 2) d'une ligne que tous les blocs traversés connaissent : le même calcul donne la même réponse des deux côtés d'un bord."""
    O = np.array([ctx.XO, ctx.YO]); C = ctx.COTE
    blocs = np.unique(np.floor((shapely.get_coordinates(shapely.segmentize(ln, 20.0)) + O) / C), axis=0) * C - O
    return np.all([((Q >= b - 130) & (Q <= b + C + 130)).all(1) for b in blocs], 0)


def _sol_en_travers(ctx, Q):
    """Hauteurs du sol le long d'une rue : sur l'axe, et médiane sur 3 m de large. Un muret, un fossé ou un tracé décalé ne trompe pas les deux."""
    t = np.gradient(Q, axis=0); n = np.column_stack([-t[:, 1], t[:, 0]]) / (np.hypot(*t.T)[:, None] + 1e-9)
    z = [ctx.zsol(Q + n * e) for e in (0.0, -1.5, -0.75, 0.75, 1.5)]
    return [ndi.median_filter(q, 3, mode="nearest") for q in (z[0], np.median(z, 0))]


def _trop_raide(s, z):
    """Vrai si la rue monte franchement d'un bout à l'autre (une bosse est un pont ou un talus que la rue traverse), avec une pente que l'on
    ne ramène pas à 25 % sans terrassement de plus de MARCHES mètres."""
    if np.ptp(z) < 2.0 or np.abs(np.diff(z)).sum() > 1.8 * abs(z[-1] - z[0]):
        return False
    k = min(3, len(z) - 1); local = np.abs(z[k:] - z[:-k]) / np.maximum(s[k:] - s[:-k], 1.0)
    return local.max() > 0.33 and ((np.abs(z[:, None] - z[None]) - 0.25 * np.abs(s[:, None] - s[None])) / 2).max() > MARCHES


def escaliers(ctx, voies):
    """Rues qu'aucune voiture ne monte : pour rester sous 25 %, il faudrait creuser ou remblayer de plus de MARCHES mètres. Elles deviennent des
    escaliers (classe PISTE, drapeau `esc`), hors du réseau roulable."""
    for v in voies:
        if v.n != 0 or v.niv != 0 or v.imp < 5 or v.num[:1] in ("D", "N") and v.num:
            continue
        ln = LineString(v.brut[:, :2]); L = ln.length
        if not 6 < L < 260:
            continue
        s = np.arange(0.0, L + 0.01, 1.5); Q = shapely.get_coordinates(shapely.line_interpolate_point(ln, s))
        ok = _connus(ctx, ln, Q)
        if ok.sum() >= 4 and all(_trop_raide(s[ok], z[ok]) for z in _sol_en_travers(ctx, Q)):
            v.esc, v.n, v.imp = True, PISTE, 6
            v.l = 2.4; v._cle(ctx)
    voies.sort(key=lambda v: v.cle)
    for r, v in enumerate(voies):
        v.rang = r


def elargit(ctx, voies):
    """Largeur réelle des rues de ville. La BD TOPO donne souvent 4 m par défaut à une rue à double sens ; le cadastre dit combien il y a vraiment
    entre les propriétés. On élargit jusqu'à 5,8 m à double sens (deux voitures se croisent) et 5,7 m à sens unique (une voie et des places de parking),
    en gardant un trottoir de chaque côté. Seuls comptent les points que tous les blocs traversés connaissent : même largeur des deux côtés d'un bord."""
    parc = [g for g, _ in ctx.couche("cadastre")]
    if not parc:
        return
    arbre = shapely.STRtree(parc)
    for v in voies:
        if v.n != 0 or v.niv != 0 or not v.urb or v.vo > 2 or v.l >= 5.7 or (v.sens and v.vo == 2):
            continue
        ln = LineString(v.brut[:, :2]); L = ln.length
        if L < 12:
            continue
        Q = shapely.get_coordinates(shapely.line_interpolate_point(ln, np.arange(3.0, L - 2.9, 4.0)))
        ok = _connus(ctx, ln, Q)
        if ok.sum() < 3:
            continue
        i, d = arbre.query_nearest(shapely.points(Q[ok]), max_distance=14.0, return_distance=True, all_matches=False)
        e = np.full(ok.sum(), 14.0); e[i[0]] = d
        libre = 2 * float(np.percentile(e, 25))                 # largeur libre centrée sur l'axe
        if v.sens or v.vo == 1:
            cible = 5.7 if v.sens and libre > 8.3 and v.imp >= 4 and L > 40 else min(4.2, libre - 2.0)
        else:
            cible = min(5.8, libre - 2.0)
        v.l = round(max(v.l, cible), 1)


def _direction(v, bout, d=9.0):
    """Direction sortante du tronçon à une extrémité (0 = début, 1 = fin), mesurée à d mètres."""
    c = v.brut[:, :2] if bout == 0 else v.brut[::-1, :2]
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]
    t = min(d, s[-1])
    q = np.array([np.interp(t, s, c[:, 0]), np.interp(t, s, c[:, 1])])
    u = q - c[0]
    return u / (np.hypot(*u) + 1e-9)


def noeuds_et_files(voies):
    """Relie les tronçons qui se prolongent. Renvoie {clé de noeud: [(voie, bout)]} et la liste des files [(voie, sens)]."""
    noeuds = {}
    for v in voies:
        noeuds.setdefault(v.bouts[0], []).append((v, 0))
        noeuds.setdefault(v.bouts[1], []).append((v, 1))
    suite = {}                                                  # (rang, bout) -> (voie, bout) qui prolonge
    for q in noeuds.values():
        if len(q) < 2:
            continue
        cand = []
        for i in range(len(q)):
            for j in range(i + 1, len(q)):
                (v, a), (w, b) = q[i], q[j]
                if v is w and len(q) > 2 and v.n != 4:
                    continue
                dev = math.degrees(math.acos(float(np.clip(-(_direction(v, a) @ _direction(w, b)), -1, 1))))
                if len(q) == 2:
                    cand.append((0, dev, i, j))
                elif dev < (75 if v.n == w.n == 4 else 50):
                    autre = 25 * (v.imp != w.imp) + 40 * ((v.n == 4) != (w.n == 4)) + 12 * (v.num != w.num) + 60 * ((v.n >= 5) != (w.n >= 5))
                    cand.append((dev + autre, dev, i, j))
        pris = set()
        for _, _, i, j in sorted(cand):
            if i in pris or j in pris:
                continue
            pris |= {i, j}
            suite[(q[i][0].rang, q[i][1])] = q[j]
            suite[(q[j][0].rang, q[j][1])] = q[i]
    files, vus = [], set()

    def deroule(v, sens):
        f, bout = [(v, sens)], 1 if sens > 0 else 0
        vus.add(v.rang)
        while True:
            s = suite.get((f[-1][0].rang, bout))
            if s is None:
                return f, False
            if s[0].rang in vus:
                return f, s[0] is f[0][0]                       # boucle fermée (anneau)
            f.append((s[0], 1 if s[1] == 0 else -1))
            vus.add(s[0].rang)
            bout = 1 if s[1] == 0 else 0

    for v in voies:                                             # d'abord les files ouvertes, depuis une extrémité libre
        for bout, sens in ((0, 1), (1, -1)):
            if v.rang not in vus and (v.rang, bout) not in suite:
                files.append(deroule(v, sens))
    for v in voies:
        if v.rang not in vus:
            files.append(deroule(v, 1))
    return noeuds, files


# ---------------------------------------------------------------- tracé en plan

def _controle(c):
    """Ajoute des sommets sur les longues cordes : l'influence d'un sommet reste locale."""
    out = [c[:1]]
    for a, b in zip(c[:-1], c[1:]):
        n = max(1, int(math.ceil(np.hypot(*(b - a)) / 25.0)))
        out.append(a + (b - a) * (np.arange(1, n + 1) / n)[:, None])
    return np.concatenate(out)


def _courbe(c, avant, apres):
    """Courbe de Catmull-Rom centripète par les points c, échantillonnée tous les H m environ, extrémités exactes."""
    P = np.vstack([c[0] * 2 - c[1] if avant is None else avant, c, c[-1] * 2 - c[-2] if apres is None else apres])
    pts = [c[:1]]
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        t1 = max(np.hypot(*(p1 - p0)) ** 0.5, 1e-3); t2 = t1 + max(np.hypot(*(p2 - p1)) ** 0.5, 1e-3); t3 = t2 + max(np.hypot(*(p3 - p2)) ** 0.5, 1e-3)
        m = max(2, int(np.hypot(*(p2 - p1)) / 0.8) + 1)
        t = np.linspace(t1, t2, m + 1)[1:, None]
        a1 = (t1 - t) / t1 * p0 + t / t1 * p1
        a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
        a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
        b1 = (t2 - t) / t2 * a1 + t / t2 * a2
        b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
        pts.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    F = np.concatenate(pts)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(F, axis=0).T))]
    n = max(1, int(round(s[-1] / H)))
    t = np.linspace(0, s[-1], n + 1)
    Q = np.column_stack([np.interp(t, s, F[:, 0]), np.interp(t, s, F[:, 1])])
    Q[0], Q[-1] = c[0], c[-1]
    return Q


class Reseau:
    """Tableaux de points (P, Z, dévers, demi-largeur...) et topologie du réseau."""

    def __init__(self, ctx):
        self.ctx = ctx
        self.voies = lit(ctx)
        if not self.voies:                                      # montagne ou mer : aucune route ni voie ferrée
            self.noeuds, self.files, self.suites, self.idx_noeud, self.M = {}, [], [], {}, 0
            self.P0 = np.zeros((0, 2)); self.zbd = np.zeros(0); self.giratoires = []
            return
        escaliers(ctx, self.voies)
        elargit(ctx, self.voies)
        self.noeuds, self.files = noeuds_et_files(self.voies)
        self._points()
        self._plan()
        self.permis = roulable.faufile(self)                    # les rues passent entre les maisons, plus étroites s'il le faut
        self._geometrie()
        self._profil()
        self._devers()

    # ---- échantillonnage ----
    def _points(self):
        rang = {}                                               # noeud -> indice de point
        P, zb, ech = [], [], []
        n = 0
        self.suites = []                                        # par file : (indices des points, fermée)
        for k, (f, ferme) in enumerate(self.files):
            brut = [_controle(v.brut[:, :2] if s > 0 else v.brut[::-1, :2]) for v, s in f]
            z0 = [v.brut[:, 2] if s > 0 else v.brut[::-1, 2] for v, s in f]
            ligne = []
            for i, (v, s) in enumerate(f):
                av = brut[i - 1][-2] if i or ferme else None
                ap = brut[(i + 1) % len(f)][1] if i + 1 < len(f) or ferme else None
                Q = _courbe(brut[i], av, ap)
                b0 = v.brut[:, :2] if s > 0 else v.brut[::-1, :2]
                sb = np.r_[0, np.cumsum(np.hypot(*np.diff(b0, axis=0).T))]
                zq = np.interp(np.linspace(0, sb[-1], len(Q)), sb, z0[i])
                ka, kb = v.bouts if s > 0 else v.bouts[::-1]
                idx = np.empty(len(Q), int)
                for cle, ici in ((ka, 0), (kb, len(Q) - 1)):
                    if cle not in rang:
                        rang[cle] = n; n += 1
                        P.append(Q[ici][None]); zb.append(zq[ici:ici + 1]); ech.append(np.array([v.rang]))
                    idx[ici] = rang[cle]
                m = len(Q) - 2
                if m > 0:
                    idx[1:-1] = np.arange(n, n + m); n += m
                    P.append(Q[1:-1]); zb.append(zq[1:-1]); ech.append(np.full(m, v.rang))
                v.idx = idx if s > 0 else idx[::-1]
                v.file = k
                ligne.append(idx if not ligne else idx[1:])
            self.suites.append((np.concatenate(ligne), ferme))
        ordre = np.concatenate([np.atleast_1d(e) for e in ech])
        self.P0 = np.concatenate(P)                             # courbe brute
        self.zbd = np.concatenate(zb)                           # altitude BD TOPO (secours hors du relevé laser)
        self.M = n
        self.voie_de = ordre                                    # une voie par point (pour les points de noeud : la première vue)
        self.idx_noeud = rang

    def _triplets(self):
        """Triplets consécutifs (i, j, k) le long des files, avec leur voie."""
        res = []
        for idx, ferme in self.suites:
            if ferme and idx[0] == idx[-1]:
                idx = np.r_[idx, idx[1]]
            if len(idx) >= 3:
                res.append(np.column_stack([idx[:-2], idx[1:-1], idx[2:]]))
        return np.concatenate(res) if res else np.zeros((0, 3), int)

    def _courbure(self, P, L):
        """Lignes « dérivée seconde » pondérées pour une longueur de lissage L (par point)."""
        t = self.tri
        h1 = np.maximum(np.hypot(*(P[t[:, 1]] - P[t[:, 0]]).T), 0.3); h2 = np.maximum(np.hypot(*(P[t[:, 2]] - P[t[:, 1]]).T), 0.3)
        lam = (L[t[:, 1]] ** 4 / 4) * (h1 + h2) / 2
        k = np.sqrt(lam) * 2 / (h1 + h2)
        n = len(t); r = np.arange(n)
        return sp.csr_matrix((np.concatenate([k / h1, -k * (1 / h1 + 1 / h2), k / h2]), (np.tile(r, 3), t.T.ravel())), shape=(n, self.M))

    def _par_point(self, f, defaut):
        """Valeur par point tirée des voies : la plus petite des voies présentes au noeud."""
        a = np.full(self.M, np.inf)
        for v in self.voies:
            np.minimum.at(a, v.idx, f(v))
        a[~np.isfinite(a)] = defaut
        return a

    def _plan(self):
        """Adoucit le tracé : les carrefours restent fixes, les autres points bougent de moins de ECART."""
        self.tri = self._triplets()
        P = self.P0.copy()
        L = self._par_point(lambda v: 4.0 if v.n == 4 else LISSE_XY[v.imp], 5.0)
        w = np.full(self.M, H)
        for cle, q in self.noeuds.items():
            if len(q) != 2:
                w[self.idx_noeud[cle]] = 1e5
        B = self._courbure(P, L)
        A = (B.T @ B + sp.diags(w)).tocsc()
        Q = np.column_stack([spsolve(A, w * P[:, k]) for k in (0, 1)])
        self.P = self._borne(Q)
        self._anneaux()

    def _borne(self, Q):
        """Ramène chaque point à moins de ECART du tracé BD TOPO, sans à-coup."""
        P = Q.copy()
        for v in self.voies:
            i = v.idx[1:-1]
            if len(i):
                ln = LineString(v.brut[:, :2])
                R = shapely.get_coordinates(shapely.line_interpolate_point(ln, shapely.line_locate_point(ln, shapely.points(Q[i]))))
                d = Q[i] - R; e = np.hypot(*d.T)
                P[i] = R + d * (np.tanh(e / ECART) * ECART / np.maximum(e, 1e-9))[:, None]
        return P

    def _anneaux(self):
        """Giratoires : l'anneau devient un vrai cercle quand il en est presque un ; les branches suivent leur noeud."""
        self.giratoires = []
        avant = self.P.copy()
        for k, ((idx, ferme), (f, _)) in enumerate(zip(self.suites, self.files)):
            if not ferme or not all(v.n == 4 for v, _ in f):
                continue
            Q = self.P[idx[:-1]] if idx[0] == idx[-1] else self.P[idx]
            if len(Q) < 6:
                continue
            A = np.column_stack([2 * Q, np.ones(len(Q))])
            s = np.linalg.lstsq(A, (Q ** 2).sum(1), rcond=None)[0]
            c = s[:2]; r = math.sqrt(max(1e-6, s[2] + c @ c))
            e = np.hypot(*(Q - c).T)
            if not (4 < r < 80) or np.abs(e - r).max() > max(1.2, 0.1 * r):
                continue
            u = (self.P[idx] - c) / np.hypot(*(self.P[idx] - c).T)[:, None]
            self.P[idx] = c + u * r
            self.giratoires.append(dict(c=c, r=r, file=k, l=max(v.l for v, _ in f), imp=min(v.imp for v, _ in f)))
        bouge = self.P - avant
        cles = {i: cle for cle, i in self.idx_noeud.items()}
        for i in np.flatnonzero(np.hypot(*bouge.T) > 1e-6):
            for v, bout in self.noeuds.get(cles.get(int(i)), []):
                if v.n == 4:
                    continue
                q = v.idx if bout == 0 else v.idx[::-1]         # la branche rejoint le cercle en douceur sur 12 m
                n = min(6, len(q) - 1)
                for m in range(1, n):
                    self.P[q[m]] += bouge[i] * (1 - m / n)

    # ---- géométrie dérivée ----
    def _geometrie(self):
        """Tangente, courbure et demi-largeur par point et par voie (un noeud a une valeur par file)."""
        for k, (idx, ferme) in enumerate(self.suites):
            Q = self.P[idx]
            T = np.gradient(Q, axis=0) if len(Q) > 1 else np.zeros_like(Q)
            if ferme and len(Q) > 3:
                T[0] = T[-1] = Q[1] - Q[-2]
            T /= np.hypot(*T.T)[:, None] + 1e-9
            s = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]
            a = np.unwrap(np.arctan2(T[:, 1], T[:, 0]))
            kap = np.gradient(a, np.maximum(np.arange(len(s)) * 1e-6 + s, 0)) if len(s) > 2 else np.zeros(len(s))
            kap = ndi.gaussian_filter1d(kap, 3, mode="nearest")
            hw = np.zeros(len(idx)); n = 0
            for i, (v, sens) in enumerate(self.files[k][0]):    # rangement par voie et largeur en escalier
                m = len(v.idx)
                hw[n + (1 if i else 0):n + m] = v.l / 2
                v.pos = (n, n + m, sens)
                n += m - 1
            hw = ndi.uniform_filter1d(hw, 7, mode="nearest")    # changement de largeur étalé sur une quinzaine de mètres
            hw = np.minimum(hw, self.permis[idx])
            self.suites[k] = dict(idx=idx, ferme=ferme, T=T, s=s, kap=kap, hw=hw)
        for v in self.voies:
            f = self.suites[v.file]; a, b, sens = v.pos
            sl = slice(a, b) if sens > 0 else slice(b - 1, a - 1 if a else None, -1)
            v.P = self.P[v.idx]
            v.T = f["T"][sl] * sens; v.N = np.column_stack([-v.T[:, 1], v.T[:, 0]])
            v.S = np.r_[0, np.cumsum(np.hypot(*np.diff(v.P, axis=0).T))]
            v.kap = f["kap"][sl] * sens; v.hw = f["hw"][sl].copy()
            v.cede = np.zeros(len(v.idx), bool); v.chez = np.full(len(v.idx), -1)
        self._separe()

    def _separe(self):
        """Deux chaussées de sens contraires qui se chevauchent un peu (A9, 2x2 voies) : on les rétrécit pour garder SEPARE mètres entre elles,
        la place du séparateur. Au-delà de 28 % (45 % sur autoroute, dont la BD TOPO élargit les chaussées), ce sont de vraies branches qui se rejoignent : on n'y touche pas."""
        vs = [v for v in self.voies if v.sens and v.n in (0, 1, 2) and len(v.S) > 3]
        if len(vs) < 2:
            return
        P = np.concatenate([v.P for v in vs]); T = np.concatenate([v.T * v.sens for v in vs]); hw = np.concatenate([v.hw for v in vs])
        q = np.concatenate([np.full(len(v.S), k) for k, v in enumerate(vs)]); niv = np.array([v.niv for v in vs])[q]
        i, j = cKDTree(P).query_pairs(2 * hw.max() + SEPARE, output_type="ndarray").T
        i, j = np.r_[i, j], np.r_[j, i]
        u = P[j] - P[i]; N = np.column_stack([-T[:, 1], T[:, 0]])
        lat, lon = np.abs((u * N[i]).sum(1)), np.abs((u * T[i]).sum(1))
        ok = (q[i] != q[j]) & ((T[i] * T[j]).sum(1) < -0.93) & (lon < 2.6) & (niv[i] == niv[j]) & (lat < hw[i] + hw[j] + SEPARE)
        i, j, lat = i[ok], j[ok], lat[ok]
        part = hw[i] / (hw[i] + hw[j]); lim = (lat - SEPARE) * part
        ok = lim > np.array([0.55 if v.n == 2 else 0.72 for v in vs])[q[i]] * hw[i]
        cible = np.full(len(P), np.inf); np.minimum.at(cible, i[ok], lim[ok])
        a = 0
        for v in vs:
            c = np.minimum(cible[a:a + len(v.S)], v.hw); a += len(v.S)
            if (c < v.hw - 0.01).any():
                c = ndi.minimum_filter1d(c, 9, mode="nearest"); v.hw = np.minimum(ndi.uniform_filter1d(c, 9, mode="nearest"), v.hw)

    # ---- profil en long ----
    def _cibles(self):
        """Altitude visée et poids par point : laser au sol, tablier laser sur les ponts, rien dans les tunnels."""
        c = self.ctx; P = self.P
        t = np.zeros(self.M); w = np.zeros(self.M)
        dedans = (np.abs(P - c.COTE / 2) < c.COTE / 2 + c.MARGE - 2).all(1)
        zs = c.zsol(P)
        bd = self.zbd > -500
        t[:] = np.where(dedans, zs, np.where(bd, self.zbd, zs)); w[:] = np.where(dedans, 1.0, 0.02)
        k = 2 * int(round(9 / H)) + 1
        for f in self.suites:                                   # trou étroit dans le relevé (buse, canal, bord de pont) : ne pas y plonger
            i = f["idx"]
            if len(i) > 4:
                comble = ndi.grey_closing(t[i], size=min(k, len(i)), mode="nearest")
                w[i[comble - t[i] > 0.45]] = 0.02
        for v in self.voies:
            i = v.idx[1:-1] if v.S[-1] > 6 else v.idx[:0]
            if v.niv > 0:
                w[v.idx[[0, -1]]] *= 0.1                         # la culée du relevé commence souvent trop tôt
                if len(i):
                    t[i], w[i] = self._tablier(v, t)
            elif v.niv < 0:
                w[v.idx[[0, -1]]] *= 0.6
        self._souterrains(t, w)
        return t, w

    def _souterrains(self, t, w):
        """Tunnels et passages inférieurs : le relevé ne voit que le sol au-dessus ; le profil vise la droite entre les deux têtes."""
        dessous, dehors = np.zeros(self.M, bool), np.zeros(self.M, bool)
        for v in self.voies:
            (dessous if v.niv < 0 else dehors)[v.idx] = True
        dessous &= ~dehors
        for v in self.voies:                                    # une tête est commune au tunnel et à la route ; un bout sans suite reste au sol
            if v.niv < 0:
                for q, b in zip(v.idx[[0, -1]], v.bouts):
                    dessous[q] &= len(self.noeuds.get(b, ())) > 1
        for f in self.suites:
            i, m = f["idx"], dessous[f["idx"]]
            if m.any() and not m.all():
                s = np.r_[0, np.cumsum(np.hypot(*np.diff(self.P[i], axis=0).T))]
                t[i[m]] = np.interp(s[m], s[~m], t[i[~m]]); w[i[m]] = 0.02
        for v in self.voies:
            z = [TETES.get((round(q[-2] / 10), round(q[-1] / 10))) for q in v.bouts] if v.niv < 0 else [None]
            if None not in z:
                t[v.idx] = np.interp(v.S, [0, v.S[-1]], z); w[v.idx] = 1.0

    def _tablier(self, v, t):
        """Hauteur du tablier d'un pont vue par le laser (centile bas de la surface : ni voitures ni arbres)."""
        c = self.ctx
        P, N = v.P[1:-1], v.N[1:-1]
        ech = np.stack([c.zsurf(P + N * o + v.T[1:-1] * a) for o in (-1.2, -0.6, 0, 0.6, 1.2) for a in (-0.7, 0, 0.7)])
        z = np.percentile(ech, 35, axis=0)
        droit = np.interp(v.S[1:-1], v.S[[0, -1]], t[v.idx[[0, -1]]])
        ok = np.abs(z - droit) < 1.6 + 0.03 * v.S[-1]
        return np.where(ok, z, droit), np.where(ok, 0.8, 0.02)

    def _passages(self, t, w):
        """Points d'une route qui passe sous une autre : (points, voie du dessus, segment, position, hauteur libre voulue). Sous un pont, le relief IGN est tendu
        d'une culée à l'autre, donc bien plus haut que la vraie route du dessous : on ne s'y fie plus, et _profil creuse jusqu'à la hauteur libre."""
        hauts = [v for v in self.voies if len(v.S) > 1]
        if not hauts:
            return None
        lignes = [LineString(v.P) for v in hauts]
        arbre = shapely.STRtree(lignes)
        i, dessus, u, h = [], [], [], []
        for b in self.voies:
            if b.n == RAIL or len(b.S) < 2:
                continue
            ln = LineString(b.P)
            for k in arbre.query(ln):
                v = hauts[k]
                if v.niv <= b.niv or v is b:
                    continue
                X = shapely.get_coordinates(ln.intersection(lignes[k]))
                bouts = np.array([self.P[q[0]] for q in (v.idx, v.idx[::-1]) if q[0] in (b.idx[0], b.idx[-1])]).reshape(-1, 2)
                X = np.array([x for x in X if not len(bouts) or np.hypot(*(bouts - x).T).min() > 12]).reshape(-1, 2)   # la suite du pont lui-même ne compte pas
                if not len(X):
                    continue
                s = shapely.line_locate_point(lignes[k], shapely.points(b.P))
                d = shapely.distance(lignes[k], shapely.points(b.P))
                pres = np.min([np.hypot(*(b.P - x).T) for x in X], axis=0) < 40
                m = (d < v.hw.max() + 1.5) & pres
                if len(bouts):
                    m &= np.min([np.hypot(*(b.P - x).T) for x in bouts], axis=0) > 12
                if not m.any():
                    continue
                seg = np.clip(np.searchsorted(v.S, s[m], side="right") - 1, 0, len(v.S) - 2)
                i.append(b.idx[m]); u.append(np.clip((s[m] - v.S[seg]) / np.maximum(v.S[seg + 1] - v.S[seg], 1e-6), 0, 1))
                dessus.append(np.column_stack([v.idx[seg], v.idx[seg + 1]])); h.append(np.full(int(m.sum()), LIBRE[b.n < 5]))
                bas = (d < v.hw.max() + 5) & pres
                zh = np.interp(s, v.S, t[v.idx])
                w[b.idx[bas & (zh - t[b.idx] < LIBRE[b.n < 5])]] = 0.02
        return (np.concatenate(i), np.concatenate(dessus), np.concatenate(u), np.concatenate(h)) if i else None

    def _versant(self):
        """Pente du terrain autour de chaque point : en montagne, le profil suit le relief de plus près."""
        c, r = self.ctx, 12.0
        d = [c.zsol(self.P + np.array(q)) for q in ((r, 0), (-r, 0), (0, r), (0, -r))]
        return np.hypot(d[0] - d[1], d[2] - d[3]) / (2 * r)

    def _profil(self):
        """Profil en long : moindres carrés robustes, une altitude par noeud, courbure faible, carrefours plans."""
        t, w = self._cibles()
        self.cible = t
        sous = self._passages(t, w)
        serre = np.zeros(len(sous[0]), bool) if sous else None
        L = self._par_point(lambda v: LISSE_Z[v.imp], 12.0) / (1 + 2.0 * np.clip(self._versant() - 0.15, 0, 0.5))
        B = self._courbure(self.P, L)
        BB = (B.T @ B).tocsc()
        self.Z = t.copy()
        C = None
        g0, g1 = (np.concatenate([q(v.idx) for v in self.voies]) for q in (lambda i: i[:-1], lambda i: i[1:]))
        ds = np.concatenate([np.diff(v.S) for v in self.voies]); raide = np.concatenate([np.full(len(v.S) - 1, 9.0 if v.esc else RAIDE[v.n >= 5]) for v in self.voies]) * ds
        ferme = np.concatenate([np.full(len(v.S) - 1, FORCE_RAIDE[v.n >= 5]) for v in self.voies])
        k = np.arange(len(g0)); G = sp.csr_matrix((np.r_[-np.ones(len(k)), np.ones(len(k))], (np.r_[k, k], np.r_[g0, g1])), shape=(len(k), self.M))
        for tour in range(5):
            r = self.Z - t if tour else np.zeros(self.M)
            wr = np.maximum(w * H / np.maximum(1, np.abs(r) / 0.35), 1e-4)   # poids de Huber : solution unique
            A = BB + sp.diags(wr); b = wr * t
            if C is not None:
                A = A + C.T @ C; b = b + C.T @ self.Cb
            if tour:                                            # rue trop raide (mur ou marche dans le relevé) : la pente s'étale
                p = G @ self.Z; m = ferme * (np.abs(p) > raide)
                A = A + G.T @ sp.diags(m) @ G; b = b + G.T @ (m * np.sign(p) * raide)
            if sous:                                            # pont trop bas : c'est la route du dessous qui descend
                i, d, u, h = sous
                z = self.Z[d[:, 0]] * (1 - u) + self.Z[d[:, 1]] * u - h
                serre |= self.Z[i] > z
                f, zf = np.zeros(self.M), np.full(self.M, np.inf)
                np.maximum.at(f, i[serre], 12.0); np.minimum.at(zf, i[serre], z[serre])
                A = A + sp.diags(f); b = b + f * np.where(f > 0, zf, 0)
            self.Z = spsolve(A.tocsc(), b)
            if tour in (0, 2):
                C = self._cessions()
        self.ecart_terrain = self.Z - t

    def _cessions(self):
        """Repère les points d'une voie situés dans l'emprise d'une voie prioritaire et renvoie les équations « même hauteur »."""
        npt = np.concatenate([v.P for v in self.voies])
        qui = np.concatenate([np.full(len(v.idx), v.rang) for v in self.voies])
        loc = np.concatenate([np.arange(len(v.idx)) for v in self.voies])
        hw = np.concatenate([v.hw for v in self.voies]); T = np.concatenate([v.T for v in self.voies])
        file = np.concatenate([np.full(len(v.idx), v.file) for v in self.voies])
        glob = np.concatenate([v.idx for v in self.voies])
        arbre = cKDTree(npt)
        portee = 2 * hw.max() + 3
        paires = arbre.query_pairs(min(portee, 22.0), output_type="ndarray")
        i, j = np.r_[paires[:, 0], paires[:, 1]], np.r_[paires[:, 1], paires[:, 0]]
        d = np.hypot(*(npt[i] - npt[j]).T)
        ok = (qui[i] > qui[j]) & (file[i] != file[j]) & (d < hw[i] + hw[j] + H) & (np.abs(self.Z[glob[i]] - self.Z[glob[j]]) < 1.6)
        i, j, d = i[ok], j[ok], d[ok]
        o = np.lexsort((d, qui[j], i)); i, j, d = i[o], j[o], d[o]
        prem = np.r_[True, (np.diff(i) != 0) | (np.diff(qui[j]) != 0)] if len(i) else np.zeros(0, bool)
        i, j = i[prem], j[prem]                                 # point le plus proche de chaque voie prioritaire
        for v in self.voies:
            v.cede[:] = False; v.chez[:] = -1
        lignes, vals, cols, b = [], [], [], []
        n = 0
        self.contacts = []                                      # (voie, k, voie prioritaire, segment, u, lat)
        fait, lisiere = {}, []
        def colle(v, a, f, seg, u, lat):
            """Même hauteur que le plan de la route prioritaire."""
            nonlocal n
            g0, g1 = f.idx[seg], f.idx[seg + 1]
            self.contacts.append((v, loc[a], f, seg, u, lat))
            if glob[a] in (g0, g1):
                return
            lignes.extend([n] * 3); cols.extend([glob[a], g0, g1]); vals.extend([20.0, -20.0 * (1 - u), -20.0 * u]); b.append(20.0 * lat * self._relevement(f, seg, u))
            n += 1
        for a, c in zip(i, j):
            v, f = self.voies[qui[a]], self.voies[qui[c]]
            p, k = npt[a], loc[c]
            m = self._projette(f, p, k)
            if m is None:
                continue
            seg, u, lat, dist, cap = m
            jeu = dist - hw[a] * abs(float(T[a] @ cap)) - (f.hw[seg] * (1 - u) + f.hw[seg + 1] * u)
            if jeu > 0.05:
                if jeu < H:
                    lisiere.append((a, f, seg, u, lat))
                continue
            if a in fait and fait[a] < f.rang:
                continue
            fait[a] = f.rang
            v.cede[loc[a]] = True; v.chez[loc[a]] = f.rang
            colle(v, a, f, seg, u, lat)
        for a, f, seg, u, lat in lisiere:                       # première section libre : elle part encore à plat, sinon une marche apparaît au bord du carrefour
            v = self.voies[qui[a]]
            if a not in fait and any(fait.get(e) == f.rang for e in (a - 1, a + 1) if 0 <= e < len(qui) and qui[e] == qui[a]):
                fait[a] = -1
                colle(v, a, f, seg, u, lat)
        self.Cb = np.array(b)
        return sp.csr_matrix((vals, (lignes, cols)), shape=(n, self.M)) if n else None

    @staticmethod
    def _projette(f, p, k):
        """Projection de p sur la voie f près de son point k : (segment, u, latéral, distance, direction)."""
        best = None
        for s in (k - 1, k):
            if s < 0 or s + 1 >= len(f.P):
                continue
            a, b = f.P[s], f.P[s + 1]
            ab = b - a; L2 = float(ab @ ab) + 1e-9
            u = float((p - a) @ ab) / L2
            hors = max(0.0, -u, u - 1) * math.sqrt(L2)
            u = min(1.0, max(0.0, u))
            q = a + ab * u
            dist = float(np.hypot(*(p - q)))
            if best is None or dist < best[3]:
                cap = ab / math.sqrt(L2)
                best = (s, u, float(cap[0] * (p - q)[1] - cap[1] * (p - q)[0]), dist, cap, hors)
        if best is None or best[5] > 3.0:
            return None
        return best[:5]

    # ---- dévers ----
    @staticmethod
    def _virage(v):
        """Dévers naturel : les virages rapides hors agglomération penchent vers l'intérieur (4 % au plus)."""
        if v.urb or v.imp > 4 or v.n >= 4:
            return np.zeros(len(v.P))
        return np.clip(-3.2 * v.kap, -0.04, 0.04)

    def _relevement(self, f, seg, u):
        d = self._virage(f)
        return float(d[seg] * (1 - u) + d[seg + 1] * u)

    def _devers(self):
        """Dévers par point : virages, et raccord au plan de la route prioritaire dans les carrefours."""
        self.pente = {}
        for v in self.voies:
            v.Z = self.Z[v.idx]
            v.pente = np.gradient(v.Z, np.maximum(v.S, np.arange(len(v.S)) * 1e-6)) if len(v.S) > 1 else np.zeros(1)
            v.dv = self._virage(v)
        impose = {}
        for v, k, f, seg, u, _ in sorted(self.contacts, key=lambda q: q[2].rang, reverse=True):
            cap = f.T[seg] * (1 - u) + f.T[seg + 1] * u
            pf = (f.Z[seg + 1] - f.Z[seg]) / max(f.S[seg + 1] - f.S[seg], 0.2)
            df = self._relevement(f, seg, u)
            g = pf * cap + df * np.array([-cap[1], cap[0]])     # gradient du plan de la route prioritaire
            impose[(v.rang, k)] = float(g @ v.N[k])
        for v in self.voies:
            k = np.array([i for i in range(len(v.S)) if (v.rang, i) in impose], int)
            if not len(k):
                continue
            val = np.array([impose[(v.rang, i)] for i in k])
            d = np.abs(v.S[:, None] - v.S[None, k])
            pr = d.argmin(1); x = np.clip(d[np.arange(len(v.S)), pr] / 12.0, 0, 1)
            m = 1 - x * x * (3 - 2 * x)                         # le dévers du carrefour s'efface en 12 m
            v.dv = val[pr] * m + v.dv * (1 - m)
        for v in self.voies:
            v.dv = np.clip(v.dv, -0.3, 0.3)                      # autant que la plus forte pente d'une route croisée
