"""Voitures garées le long des rues de ville, sur le trottoir dessiné : la chaussée reste libre.

Une rue du jeu est plus large que la vraie (le joueur est un enfant) et ses trottoirs plus étroits : les voitures que la photo à 20 cm montre rangées au bord de la chaussée tombent sur le trottoir.
Ce que fait ce module, une fois tout le reste du décor posé :
1. les places possibles : l'emprise d'une voiture (4,4 m sur 1,9) tient entière sur le trottoir, sans rien toucher, loin des carrefours, des passages piétons et des arrêts, jamais devant une porte, une vitrine,
   un garage ni un portail (`Place`) ;
2. les voitures vues : la photo est redressée le long de la rue ; est retenue une forme de voiture qui tranche sur le bitume, avec du sol nu à ses deux bouts et du côté de la chaussée (`vues`). Chacune prend la
   place possible la plus proche, à moins de 5 m, avec sa couleur ;
   Sur dix voitures retenues, sept à huit en sont vraiment, et une vraie sur deux est retenue (compté à l'oeil sur 27 bouts de rue) : la file d'une voiture vue est complétée à moitié ;
3. à l'ombre et sous les arbres la photo ne dit rien : on y garde la même part de places prises que là où l'on voit ;
4. au plus PAR_KM voitures par kilomètre de rue de ville : le jeu ne doit pas devenir un parking."""
import math
import os
import numpy as np
import shapely
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from shapely.geometry import LineString
import decor_parkings
import photo20
import roulable

PAR_KM = 17.0                                                    # voitures par km de rue ; compté sur la photo, 40 rues tirées au hasard dans 48 blocs : environ 17
LONG, LARGE = 4.4, 1.9                                           # emprise d'une voiture, en m
RETRAIT = 0.08                                                   # entre la chaussée et la voiture
PAS = 0.6                                                        # places essayées tous les 60 cm
ENTRE = 5.3                                                      # d'une voiture à la suivante, de milieu à milieu
CARREFOUR, PASSAGE, ARRET = 9.0, 9.0, 13.0                       # distances du milieu de la voiture
ETROITE = 5.0                                                    # sous cette largeur de chaussée, on ne se gare que d'un côté
VIRAGE, COUDE = 12.0, 25.0                                       # degrés tournés sur 24 m, dans une rue étroite : rien à l'intérieur d'un virage, rien du tout dans un coude (la voiture du joueur y déborde de 30 cm)
TERRE_PLEIN = 4.0                                                # une autre chaussée à moins de 4 m derrière la voiture : c'est un terre-plein entre deux voies, personne ne s'y gare
NETTE, FILE = 0.66, 0.08                                         # note d'une voiture seule ; chaque voisine de la même file (18 m, trois au plus) en apporte un peu : on se gare rarement seul
VOISINE, MANQUE = 14.0, 0.5                                      # la photo ne livre qu'une voiture sur deux dans une file (compté à l'oeil) : une place libre à moins de 14 m d'une voiture vue est prise une fois sur deux
VITRES = 11.0                                                    # écart de clarté d'un bout à l'autre d'une voiture (capot, pare-brise, toit), sur 255 ; un trottoir ou une ombre est uni
ENCOMBRE = {"abribus": 2.0, "terrasse": 2.4, "colonnes": 1.6, "bacs": 0.9, "sanisette": 1.6, "morris": 0.9, "fontaine": 1.8, "etal": 1.2, "table_pique": 1.2, "banc": 0.9, "arceaux": 1.0}      # rayon des gros objets ; 0,45 m pour les autres
EN_HAUT = {"lamp_mur", "enseigne", "antenne", "rateau", "store"}      # posés sur un mur : une voiture passe dessous
PORTES = ("PORTE_A", "PORTE_M", "HALL", "VITRINE"), ("COCHERE", "GARAGE", "PORTAIL")
R = photo20.PX


def garees_au_trottoir(D):
    B, ctx = D.B, D.ctx
    vo = getattr(ctx, "voirie", None)
    if vo is None or vo.trottoirs.is_empty:
        return
    P, km, rues, L = Place(D), 0.0, [], []
    for i, r in enumerate(B.R):
        ln = B.lignes[i]
        if r["n"] != 0 or not r["urb"] or r["niv"] != 0 or r["imp"] < 4 or ln.length < 24 or _peintes(r):
            continue
        km += ln.length / 1000
        s = np.arange(CARREFOUR, ln.length - CARREFOUR + 0.01, PAS); L.append((i, r, ln, s, *_reperes(ln, s)))
    if not L:
        return
    C, u = (np.concatenate([q[k] for q in L for _ in (1, -1)]) for k in (4, 5)); sg = np.concatenate([np.full(len(q[3]), v) for q in L for v in (1, -1)]); demi = np.concatenate([np.full(2 * len(q[3]), q[1]["l"] / 2) for q in L])
    ok = P.libres(C, u, np.column_stack([u[:, 1], -u[:, 0]]) * sg[:, None], demi); a = 0
    tour = np.concatenate([_tourne(q[2], q[3]) for q in L for _ in (1, -1)]); ok &= (demi > 3.2) | (tour * sg > -VIRAGE) & (np.abs(tour) < COUDE)
    for q in L:                                                  # 1 : à droite dans le sens du tracé, -1 : à gauche
        n = len(q[3]); libres = {1: ok[a:a + n], -1: ok[a + n:a + 2 * n]}; a += 2 * n
        if libres[1].any() or libres[-1].any():
            rues.append((*q, libres))
    if not rues:
        return
    photo = photo20.Photo(ctx.D, garde=4) if os.path.exists(photo20._nom(ctx.D, 0, 0)) else None
    vu, doute, voisines = [], [], []                                           # (rue, côté, rang de la place, teinte), sûr ou à tirer
    ordre = sorted(range(len(rues)), key=lambda k: tuple((rues[k][4][0] + photo20.MARGE) // (photo20.T * R)))      # rues d'une même image à la suite : elles se lisent une fois
    nues = 0
    for k in ordre:
        i, r, ln, s, C, u, libres = rues[k]
        V, clair = vues(photo, ln, r["l"] / 2) if photo is not None else ([], lambda sg, q: np.zeros(len(q), bool))
        cotes = [1, -1]
        if r["l"] < ETROITE:                                     # rue étroite : le côté où la photo montre le plus de voitures, sinon celui qui a le plus de places
            cotes = [max(cotes, key=lambda sg: (sum(libres[sg][np.abs(s - v[0]) < 5].any() for v in V if v[2] == sg), libres[sg].sum()))]
        for sg in cotes:
            pris = []
            for sv, note, cote, teinte, _ in V:                     # de la plus nette à la moins nette
                if cote != sg:
                    continue
                q = np.flatnonzero(libres[sg] & (np.abs(s - sv) < 5.0))
                q = [j for j in q if all(abs(s[j] - s[p]) >= ENTRE for p in pris)]
                if q:
                    j = min(q, key=lambda j: abs(s[j] - sv)); pris.append(j); vu.append((k, sg, int(j), teinte))
            net = clair(sg, s); nues += _range(s, libres[sg] & net, []); reste = libres[sg] & ~net
            _range(s, reste, pris, lambda j: doute.append((k, sg, int(j), None)))
            pres = net & (np.min([np.abs(s - v[0]) for v in V if v[2] == sg] or [np.full(len(s), 99.0)], 0) < VOISINE)
            _range(s, libres[sg] & pres, pris, lambda j: voisines.append((k, sg, int(j), None)))
    taux = min(0.8, len(vu) / max(nues, 1)) if nues >= 20 else 0.5
    tir = lambda q, sel: ctx.alea(*(rues[q[0]][4][q[2]] + q[1]), sel).random()
    lot = vu + [q for q in doute if tir(q, 41) < taux] + [q for q in voisines if tir(q, 47) < MANQUE]
    garde = min(1.0, PAR_KM * km / max(len(lot), 1)); n = 0
    for q in lot:
        if garde < 1 and tir(q, 43) >= garde:
            continue
        k, sg, j, teinte = q; i, r, ln, s, C, u, _ = rues[k]
        n += P.gare(i, s[j], C[j], u[j], sg, r, teinte)
    ctx.journal(f"voitures le long des rues : {n} sur {km:.1f} km ({n / max(km, 0.01):.0f} par km), de la place sur {sum(q[2].length for q in rues) / 1000:.1f} km ; vues sur la photo {len(vu)}, places à l'ombre {len(doute)} remplies à {100 * taux:.0f} %, places voisines d'une voiture vue {len(voisines)}, "
                f"gardées {100 * garde:.0f} %")


def _peintes(r):
    """Rue où des places sont peintes sur la chaussée : decor_rue.garees_en_rue s'en occupe."""
    return bool(r["s"] and 6.3 <= r["l"] <= 8.0 and (r.get("vo") or 1) <= 1 or not r["s"] and r["l"] >= 10.4)


def _reperes(ln, s):
    """Points de la rue aux abscisses s, et direction."""
    f = lambda q: shapely.get_coordinates(shapely.line_interpolate_point(ln, np.clip(q, 0, ln.length)))
    u = f(s + 1.5) - f(s - 1.5)
    return f(s), u / (np.hypot(*u.T)[:, None] + 1e-9)


def _tourne(ln, s):
    """Degrés dont la rue tourne entre 12 m avant et 12 m après les abscisses s ; positif à gauche."""
    f = lambda q: shapely.get_coordinates(shapely.line_interpolate_point(ln, q)); a, b = np.maximum(s - 12, 0), np.minimum(s + 12, ln.length)
    u, v = f(a + 4) - f(a), f(b) - f(b - 4)
    return np.degrees(np.arctan2(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0], (u * v).sum(1)))


def _range(s, libre, pris, pose=None):
    """Nombre de voitures qui tiennent dans les places libres, l'une derrière l'autre, sans toucher celles déjà prises."""
    n, fin = 0, -1e9
    for j in np.flatnonzero(libre):
        if s[j] - fin >= ENTRE + 0.7 and all(abs(s[j] - s[p]) >= ENTRE for p in pris):
            n += 1; fin = s[j]
            if pose:
                pose(j)
    return n


class Place:
    """Ce qui empêche de se garer à un endroit du trottoir."""

    def __init__(self, D):
        self.D, ctx = D, D.ctx
        from rasterio import features
        from rasterio.transform import from_origin
        self.trottoir = ctx.voirie.trottoirs; self.rue = roulable.surface(ctx); shapely.prepare([self.trottoir, self.rue])
        n = ctx.COTE * 2; self.t = features.rasterize([(self.trottoir, 1)], out_shape=(n, n), transform=from_origin(0, ctx.COTE, 0.5, 0.5), fill=0, dtype="uint8") > 0
        O = [(q[0], q[1], ENCOMBRE.get(g, 0.45)) for g, v in D.o.items() if g not in EN_HAUT and g not in ("portail", "piliers", "portillon") for q in np.reshape(v, (-1, 5))]
        O += [(x, y, 0.4) for L in D.B.grille.values() for x, y in L]
        self.O = np.array(O).reshape(-1, 3); self.arbre_o = shapely.STRtree(shapely.points(self.O[:, :2])) if len(O) else None
        G = [shapely.linestrings(np.reshape(D.clot, (-1, 2, 2)))] if D.clot else []
        G += [self._emprises(np.reshape(D.voitures, (-1, 5)), 0.35)] if D.voitures else []
        G += [np.array(list(D.B.bati), object)] if D.B.bati else []
        G += [np.array([q["S"].buffer(1.0) for q in getattr(ctx, "parkings", None) or ()], object)]      # ni devant l'entrée d'un parking
        self.murs = shapely.STRtree(np.concatenate(G))
        V = np.concatenate([np.reshape(D.o.get(g, []), (-1, 5)) for g in ("portail", "piliers")])
        self.E = [(np.column_stack([V[:, :2], V[:, :2]]), 1.7, 9.0)]                      # ouvertures : [segments], marge le long de la rue, profondeur
        P = np.reshape(D.o.get("portillon", []), (-1, 5)); self.E += [(np.column_stack([P[:, :2], P[:, :2]]), 0.7, 3.6)]
        self.E += [(_ouvertures(ctx, PORTES[0]), 0.7, 3.6), (_ouvertures(ctx, PORTES[1]), 0.4, 9.0)]
        self.E += [(np.array([[c[0] - math.sin(c[3]) * c[4] / 2, c[1] + math.cos(c[3]) * c[4] / 2, c[0] + math.sin(c[3]) * c[4] / 2, c[1] - math.cos(c[3]) * c[4] / 2] for c in D.commerces]).reshape(-1, 4), 0.5, 3.6)]
        self.E += [(np.array([[e[0], e[1], e[0], e[1]] for e in ctx.meta.get("bati", {}).get("entrees", [])]).reshape(-1, 4), 4.0, 14.0)]
        self.posees = []
        self.loin = [(np.array([c["p"] for c in getattr(ctx, "passages", [])]).reshape(-1, 2), PASSAGE), (np.array([(x, y) for x, y, t in D.osm if t.get("highway") == "bus_stop"]).reshape(-1, 2), ARRET)]

    @staticmethod
    def _emprises(V, m=0.0):
        u = np.column_stack([np.cos(V[:, 3]), np.sin(V[:, 3])]); w = np.column_stack([-u[:, 1], u[:, 0]]); a, b = LONG / 2 + m, LARGE / 2 + m * 0.4
        return shapely.polygons(np.stack([V[:, :2] + u * i + w * j for i, j in ((a, b), (-a, b), (-a, -b), (a, -b))], 1))

    def libres(self, C, u, n, demi):
        """Vrai aux points C (m, 2) des rues (direction u, côté n, demi-largeur demi) où une voiture peut se garer."""
        ctx, bord = self.D.ctx, (demi + RETRAIT)[:, None]; M = C + n * (bord + LARGE / 2); k = np.flatnonzero(((M > 3) & (M < ctx.COTE - 3)).all(1))
        for a in np.linspace(-LONG / 2, LONG / 2, 5):                # d'abord au demi-mètre : toute l'emprise sur le trottoir, sans obstacle
            for b in (0.12, LARGE / 2, LARGE - 0.05):
                q = C[k] + u[k] * a + n[k] * (bord[k] + b); i, j = np.clip(((ctx.COTE - q[:, 1]) * 2).astype(int), 0, len(self.t) - 1), np.clip((q[:, 0] * 2).astype(int), 0, len(self.t) - 1)
                k = k[self.t[i, j] & ~ctx.occ[i // 2, j // 2]]
        for q, d in self.loin:
            if len(q) and len(k):
                k = k[cKDTree(q).query(M[k])[0] > d]
        ok = np.zeros(len(C), bool)
        if not len(k):
            return ok
        m, a, b = M[k], u[k] * LONG / 2, n[k] * LARGE / 2; seul = np.ones(len(k), bool)
        g = shapely.polygons(np.stack([m + a + b * 1.12, m - a + b * 1.12, m - a - b, m + a - b], 1)); fin = shapely.polygons(np.stack([m + (a + b) * 0.92, m + (b - a) * 0.92, m - (a + b) * 0.92, m + (a - b) * 0.92], 1))
        seul[self.murs.query(g, predicate="intersects")[0]] = False; seul &= shapely.covers(self.trottoir, fin) & ~shapely.intersects(self.rue, g); P = shapely.points(m)
        seul &= ~shapely.intersects(self.rue, shapely.linestrings(np.stack([m + b, m + b + n[k] * TERRE_PLEIN], 1)))
        if self.arbre_o is not None:                                 # poteaux, bacs, panneaux
            i, j = self.arbre_o.query(P, predicate="dwithin", distance=LONG / 2 + 2.2); d, r = self.O[j, :2] - m[i], self.O[j, 2]
            seul[i[(np.abs((d * u[k][i]).sum(1)) < LONG / 2 + r) & (np.abs((d * n[k][i]).sum(1)) < LARGE / 2 + r)]] = False
        for E, marge, fond in self.E:                                # portes, portails, vitrines : personne ne se gare devant
            if len(E):
                i, j = shapely.STRtree(shapely.linestrings(E.reshape(-1, 2, 2))).query(P, predicate="dwithin", distance=fond + LONG)
                a, b = (((E[j, c:c + 2] - m[i]) * u[k][i]).sum(1) for c in (0, 2)); r = (((E[j, :2] + E[j, 2:]) / 2 - m[i]) * n[k][i]).sum(1) - LARGE / 2
                seul[i[(np.minimum(a, b) - marge < LONG / 2) & (np.maximum(a, b) + marge > -LONG / 2) & (r > -LARGE - 0.3) & (r < fond)]] = False
        ok[k[seul]] = True
        return ok

    def gare(self, i, s, c, u, sg, r, teinte):
        from decor_commerces import devant_porte
        D, ctx = self.D, self.D.ctx; n = np.array([u[1], -u[0]]) * sg; h = ctx.alea(*(c + n * 3), 11); m = c + n * (r["l"] / 2 + RETRAIT + LARGE / 2)
        cap = math.atan2(u[1], u[0]); inverse = r["s"] < 0 or not r["s"] and (sg < 0) == (h.random() < 0.8)      # dans le sens de la file la plus proche, presque toujours
        x, y = (float(v) for v in m); rue = roulable.cases(ctx, 0.2)
        moi = self._emprises(np.array([[x, y, 0.0, cap]]), 0.3)[0]
        if devant_porte(D, x, y) or any(shapely.intersects(moi, g) for a, b, g in self.posees if abs(a - x) + abs(b - y) < 9):      # deux rues qui se longent partagent leur trottoir
            return 0
        self.posees.append((x, y, moi))
        W = [(int(ctx.COTE - 1 - q[1] // 1), int(q[0])) for q in (m + u * a + n * b for a in np.arange(-1.8, 1.9, 0.9) for b in (-0.4, 0.5)) if ctx.dedans(*q)]
        t = decor_parkings.tirage(7 if teinte is None else teinte, h.random())
        D.gare(x, y, D.B.zroute(i, s) + 0.16, cap + (math.pi if inverse else 0.0) + h.normal(0, 0.012), t, [w for w in W if not rue[w]])
        return 1


def _ouvertures(ctx, noms):
    """Portes du bas des bâtiments, telles que les façades les ont dessinées : segments (n, 4) en plan."""
    from batiments_facades import T
    codes, L = [T[k] for k in noms if k in T], []
    for t in ctx.acc.get("murs", {}).values():
        for P, S in zip(t["pos"], t["sty"]):
            if S is None:
                continue
            k = np.isin(np.asarray(S)[:, 0].astype(int) % 32, codes)
            if k.any():
                Q = P[k][:, :, :2]; d = np.stack([np.hypot(*(Q[:, a] - Q[:, b]).T) for a, b in ((0, 1), (1, 2), (2, 0))], 1).argmax(1); i = np.arange(len(Q))
                L.append(np.column_stack([Q[i, d], Q[i, (d + 1) % 3]]))
    L = np.unique(np.round(np.concatenate(L), 2), axis=0) if L else np.zeros((0, 4))
    return L[np.hypot(L[:, 0] - L[:, 2], L[:, 1] - L[:, 3]) < 12]      # au-delà : une façade lointaine, dessinée d'un seul tenant


# ---------------------------------------------------------------- voitures vues sur la photo

def _bande(photo, ln, demi, dehors=3.4):
    """Photo redressée le long d'une rue : (image [en travers, le long], abscisses, écarts à l'axe ; positif à droite)."""
    n = max(2, int(ln.length / R)); s = (np.arange(n) + 0.5) * ln.length / n; C, u = _reperes(ln, s)
    m = int((demi + dehors) / R); t = (np.arange(-m, m) + 0.5) * R
    X, Y = C[:, 0] + t[:, None] * u[:, 1], C[:, 1] - t[:, None] * u[:, 0]
    return photo.points(X.ravel(), Y.ravel()).reshape(len(t), n, 3).astype(np.float32), s, t


def vues(photo, ln, demi):
    """Voitures rangées le long d'une rue : [(abscisse, note, côté, teinte, écart à l'axe)], de la plus nette à la moins nette, et une fonction (côté, abscisses) qui dit où la photo est assez claire pour qu'on y voie une voiture."""
    a, s, t = _bande(photo, ln, demi)
    g = a.mean(-1); sat = a.max(-1) - a.min(-1); vert = ndi.uniform_filter(a[..., 1] - (a[..., 0] + a[..., 2]) / 2, 5) > 7
    milieu = np.abs(t) < min(1.4, demi * 0.5); med = lambda q: ndi.median_filter(np.median(q[milieu], 0), 101, mode="nearest")      # le bitume : le milieu de la rue, sur 20 m
    f, fs, lisse = med(g), med(sat), ndi.uniform_filter(g, 3)
    clair = ((lisse - f > 20) | (sat - fs > 28)) & ~vert; sombre = (lisse - f < -np.maximum(20, 0.27 * f)) & ~vert; tout = (clair | sombre | vert).astype(np.float32)
    rb = ndi.uniform_filter(a[..., 0] - a[..., 2], 3); ex = ndi.uniform_filter(a[..., 1] - (a[..., 0] + a[..., 2]) / 2, 3); rb0 = med(rb)      # par rapport au bitume, qui est gris
    clair &= rb - rb0 < 24                                       # tuiles, terre et herbe sèche sont bien plus chaudes qu'une carrosserie
    sombre &= (rb - rb0 > -0.16 * lisse - 6) & (ex < 3.5)        # une ombre au soleil est bleue, une couronne d'arbre est verte ; une voiture sombre est grise
    def moy(M, l, h, dt=0.0, ds=0.0):                                # part d'un masque dans un rectangle l (le long) x h (en travers), décalé
        q = ndi.uniform_filter(M.astype(np.float32), (max(1, int(round(h / R))), max(1, int(round(l / R)))), mode="nearest")
        return np.roll(np.roll(q, -int(round(dt / R)), 0), -int(round(ds / R)), 1)
    avant, arriere = moy(tout, 0.4, 1.3, 0, 2.65), moy(tout, 0.4, 1.3, 0, -2.65); bouts = (avant + arriere) / 2
    profil = ndi.uniform_filter(lisse, (5, 1), mode="nearest"); p1 = ndi.uniform_filter1d(profil, 17, axis=1, mode="nearest"); vitres = np.sqrt(np.maximum(ndi.uniform_filter1d(profil * profil, 17, axis=1, mode="nearest") - p1 * p1, 0))
    boite = lambda q: ndi.uniform_filter(q, (7, 18), mode="nearest")
    corps = np.sqrt(np.maximum(boite(lisse * lisse) - boite(lisse) ** 2, 0)); relief = ndi.maximum_filter(lisse, (7, 19)) - ndi.minimum_filter(lisse, (7, 19))      # une carrosserie et ses vitres, pas une tache unie
    O, fiable = [], (corps > 15) & (relief > 40) & (vitres > VITRES) & (np.maximum(avant, arriere) < 0.8); dedans = [(moy(M, 4.0, 1.5), M) for M in (clair, sombre, clair | sombre)]
    for sg in (1, -1):
        rue = moy(tout, 3.4, 0.4, -sg * 1.25); note = np.full(g.shape, -1.0, np.float32)
        for i, _ in dedans:
            note = np.maximum(note, np.where((i > 0.66) & (rue < 0.5) & (bouts < 0.6) & fiable, i - 0.5 * rue - 0.5 * bouts, -1))
        k = np.flatnonzero((t * sg > max(1.2, demi - 2.6)) & (t * sg < demi + 2.0)); col = note[k].max(0); lig = k[note[k].argmax(0)]
        while True:
            j = int(col.argmax())
            if col[j] < 0.45:
                break
            c = np.median(a[max(0, lig[j] - 2):lig[j] + 3, max(0, j - 7):j + 8].reshape(-1, 3), 0)
            O.append((float(s[j]), float(col[j]), sg, int(np.argmin(((decor_parkings.TEINTES - c) ** 2).sum(1))), float(t[lig[j]]))); col[max(0, j - 23):j + 24] = -1
    file = lambda o: sum(q is not o and q[2] == o[2] and q[1] > 0.53 and abs(q[0] - o[0]) < 18 for q in O)
    O = [o for o in O if o[1] + FILE * min(3, file(o)) >= NETTE]
    jour = max(60.0, 0.62 * float(np.percentile(f, 80)))
    def net(sg, q):
        k = (t * sg > max(1.0, demi - 2.2)) & (t * sg < demi + 1.4); x = np.clip((np.asarray(q) / ln.length * len(s)).astype(int), 0, len(s) - 1)
        lum = ndi.uniform_filter1d(np.percentile(np.where(vert[k], 0, lisse[k]), 60, axis=0), 21, mode="nearest")
        return lum[x] > jour
    O.sort(key=lambda o: -o[1])
    return O, net


ETAPES = [garees_au_trottoir]
