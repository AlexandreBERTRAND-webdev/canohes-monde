"""Nature du sol (2 m par pixel) : parcelles agricoles déclarées (RPG), végétation BD TOPO, sports, jardins, photo, altitude et pente.
Numéros des natures : voir v2/CONTRAT.md."""
import os
import sys
import numpy as np
from scipy import ndimage as ndi
from contexte import MARGE
import nature_sol_dur
import nature_sol_surfaces as F
from nature_outils import actif, coeur, majorite, plaque, reduit, valeurs, lis, routes

sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "departement"))      # relevé des clôtures (clotures.py)

HERBE, GARRIGUE, TERRE, VIGNE, VERGER, SB_FEUILLU, SB_RESINEUX, ROCHE, SABLE, GRAVIER, BITUME, ALPINE, PRAIRIE, FOND, SPORT, JARDIN, BATTUE, BALLAST, BETON, DALLAGE = range(20)
# groupes de cultures du RPG (champ code_group), plus sûrs que les codes de culture : VRG = verger (groupe 20), VRC = vigne de cuve (groupe 21)
GROUPES = {"11": HERBE, "14": TERRE, "15": TERRE, "16": PRAIRIE, "17": GARRIGUE, "18": PRAIRIE, "19": PRAIRIE,
           "20": VERGER, "21": VIGNE, "22": VERGER, "23": VERGER, "24": TERRE, "25": TERRE, "28": GARRIGUE}
CODES = {"VRN": TERRE, "BOP": SB_FEUILLU, "BFS": HERBE, "SNE": GARRIGUE, "JAC": HERBE}


def indices(ctx):
    """Mesures par pixel de 2 m, calculées une fois : clarté, verdure, saturation, hauteur de végétation, pente, altitude."""
    if hasattr(ctx, "_nature_ind"):
        return ctx._nature_ind
    ph = reduit(ctx.photo.astype(np.float32) / 255, 2)
    r, g, b = ph[..., 0], ph[..., 1], ph[..., 2]
    som = r + g + b + 1e-3
    mnt = reduit(ctx.mnt_s, 2)
    gy, gx = np.gradient(ndi.gaussian_filter(mnt, 1.5), 2.0)
    d = dict(photo=ph, clarte=som / 3, vert=(2 * g - r - b) / som, bleu=(b - r) / som, 
             sat=(ph.max(-1) - ph.min(-1)) / (ph.max(-1) + 1e-3), haut=reduit(ctx.mnh, 4), mnt=mnt, pente=np.degrees(np.arctan(np.hypot(gx, gy))))
    d["ombre"] = (d["clarte"] < 0.26) & (d["bleu"] > -0.02)
    ctx._nature_ind = d
    return d


def vegetation(ctx):
    """Couches de végétation BD TOPO par nature."""
    d = {}
    for g, p in ctx.couche("zone_de_vegetation"):
        d.setdefault(p.get("nature"), []).append(g)
    return d


def sol_photo(ctx, I):
    """Classe de base d'un sol sans information : photo, altitude et pente."""
    v, c, s, z = I["vert"], I["clarte"], I["sat"], I["mnt"]
    fl = lambda a, k: ndi.uniform_filter(a.astype(np.float32), k)
    v5, c5 = fl(v, 5), fl(c, 5)
    grain = np.sqrt(np.maximum(fl(c * c, 7) - fl(c, 7) ** 2, 0))
    a = np.full(v.shape, HERBE, np.int32)
    a[grain > 0.055] = GARRIGUE                                                       # taches sombres sur fond clair : broussailles
    a[(v5 < 0.012) & (c5 > 0.47) & (grain < 0.05)] = TERRE
    a[v5 > 0.075] = PRAIRIE
    haut = z > 1650                                                                   # étage alpin : pelouse, éboulis clairs, rocher
    a[haut] = ALPINE
    a[haut & (v5 < 0.03) & (c5 > 0.42)] = ROCHE
    a[(I["pente"] > 43) & (v5 < 0.06)] = ROCHE
    a[(z > 700) & (z <= 1650) & (a == TERRE)] = HERBE
    return a


ACTIVITES = ("Zone industrielle", "Centre commercial", "Marché", "Espace public", "Aire d'accueil des gens du voyage", "Station-service")


def urbain(ctx, I, a):
    """Villes et villages : jardin par défaut autour des maisons ; les sols durs sont lus ensuite (nature_sol_dur.carte)."""
    bat = [g for g, _ in ctx.couche("batiment")]
    d_bat = ndi.distance_transform_edt(~plaque(bat)) * 2
    ctx._nature_dbat = d_bat
    parc = plaque([g for g, _ in ctx.couche("cadastre") if g.area < 2500 and g.intersects(ctx.cadre_m)])
    act = plaque([g for g, p in ctx.couche("zone_d_activite_ou_d_interet", True)
                  if p.get("nature") in ACTIVITES or p.get("categorie") in ("Industriel et commercial", "Santé", "Science et enseignement")])
    ville = ((d_bat < 28) & (parc | (d_bat < 9))) | (act & (d_bat < 60))
    dense = ndi.uniform_filter((d_bat < 1).astype(np.float32), 41)                     # part de bâti à 40 m à la ronde
    ville |= (dense > 0.13) & (d_bat < 25)
    ctx._nature_ville = ville; ctx._nature_dense = dense
    a[ville] = JARDIN
    # entre le trottoir et la façade, un sol minéral : ni pelouse ni terre au pied des immeubles et des maisons de rue
    voirie = np.pad(ctx.sol > 0, int(round(MARGE / 2.0)))                             # déjà peint par Routes ; la marge du bloc reste vide
    if voirie.any():
        d_voie = ndi.distance_transform_edt(~voirie) * 2
        ctx._nature_seuil = ville & (d_bat + d_voie < 9) & (d_bat < 7) & (ndi.uniform_filter(I["vert"], 3) < 0.07)
    return d_bat


def ombres(a, m):
    """Pixels à l'ombre : la photo n'y dit rien, on prend la classe éclairée la plus proche."""
    if m.any() and not m.all():
        i = ndi.distance_transform_edt(m, return_distances=False, return_indices=True)
        a = np.where(m, a[i[0], i[1]], a)
    return a


TACHE, ENTOUR = 1500, 6                                          # plus grande tache de terre mise en doute (6 000 m2), et largeur de ce qui l'entoure, en pixels de 2 m
PAREIL = (0.06, 0.02, 0.03)                                      # écarts de clarté, de vert et de bleu sous lesquels la photo ne montre pas de limite
CHAMP = ((150, 0.9), (500, 0.8))                                 # un champ remplit sa forme : pixels, et part de son enveloppe convexe
CLAIRE = 0.65                                                    # clarté d'une terre nue et sèche


def taches(I, a, libre):
    """Une tache de terre que la photo ne distingue pas de l'herbe ou de la friche qui l'entoure n'est pas un labour : elle rejoint son entourage.
    Restent un champ déclaré (hors de `libre`), ce qui tranche, une grande surface claire, et ce qui a la forme d'un champ."""
    lab, n = ndi.label((a == TERRE) & libre); aire = np.bincount(lab.ravel(), minlength=n + 1); H, W = a.shape; r = a.copy(); M = np.stack([I["clarte"], I["vert"], I["bleu"]])
    for i, b in enumerate(ndi.find_objects(lab), 1):
        if aire[i] > TACHE or min(b[0].start, b[1].start) == 0 or b[0].stop == H or b[1].stop == W:
            continue
        z = tuple(slice(max(0, w.start - ENTOUR), w.stop + ENTOUR) for w in b); t = lab[z] == i; q = ndi.binary_dilation(t, iterations=ENTOUR) & ~t & np.isin(a[z], (HERBE, GARRIGUE, PRAIRIE)); m = M[(slice(None), *z)]
        if q.sum() < 20 or (np.abs(np.median(m[:, t], 1) - np.median(m[:, q], 1)) >= PAREIL).any():
            continue
        if aire[i] <= CHAMP[1][0] or np.median(m[0][t]) < CLAIRE:
            if not any(aire[i] > g and plein(t) >= p for g, p in CHAMP):
                r[z][t] = np.bincount(a[z][q]).argmax()
    return r


def plein(t):
    """Part de son enveloppe convexe que remplit une surface : proche de 1 pour un champ, moins pour une tache déchiquetée."""
    import shapely
    return t.sum() / shapely.convex_hull(shapely.multipoints(np.argwhere(t))).buffer(0.5).area


def construire(ctx, eau):
    """Remplit ctx.sol sans toucher aux pixels déjà écrits par Routes. `eau` : dictionnaire rendu par nature_eau.preparer."""
    I = indices(ctx)
    a = sol_photo(ctx, I)
    urbain(ctx, I, a)
    a = ombres(a, I["ombre"] | (I["haut"] > 1.6))
    a = majorite(a, np.unique(a), 5)
    veg, z = vegetation(ctx), I["mnt"]
    foret = plaque([g for k, l in veg.items() if k and (k.startswith("Forêt fermée") or k in ("Bois", "Haie", "Peupleraie")) for g in l])
    conif = plaque(veg.get("Forêt fermée de conifères", [])); mixte = plaque(veg.get("Forêt fermée mixte", []))
    ouverte = plaque(veg.get("Forêt ouverte", []) + veg.get("Lande ligneuse", []))
    a[ouverte & (z < 1650) & (a != ROCHE)] = GARRIGUE
    p = [(g, 1 + CODES.get(q.get("code_cultu"), GROUPES.get(str(q.get("code_group")), TERRE))) for g, q in ctx.couche("rpg")]
    p.sort(key=lambda o: -o[0].area)
    rpg = valeurs(p)
    vx = plaque(veg.get("Vigne", [])) & (rpg == 0); a[vx] = VIGNE
    vg = plaque(veg.get("Verger", [])) & (rpg == 0); a[vg] = VERGER
    m = rpg > 0
    b = rpg - 1
    pature = m & np.isin(b, (PRAIRIE, GARRIGUE)) & (z > 1500)                          # estives : on garde la lecture alpine (pelouse, éboulis)
    a[m & ~pature] = b[m & ~pature]
    a[m & (b == PRAIRIE) & (z < 700) & (ndi.uniform_filter(I["vert"], 9) < 0.03)] = HERBE   # prairie sèche en été
    couvert = ndi.uniform_filter((I["haut"] > 2.2).astype(np.float32), 5) > 0.45
    sb = (foret & couvert) | (couvert & ~ctx._nature_ville & ~np.isin(a, (VERGER, VIGNE)))
    a[sb] = np.where((conif | (mixte & (z > 1100)) | (z > 1550))[sb], SB_RESINEUX, SB_FEUILLU)
    a = taches(I, a, rpg == 0)
    e = nature_sol_dur.lecture(ctx); pk = e.ids > 0
    sb &= foret | ~e.art                                                               # des arbres au-dessus d'une cour ou d'une place : le sol d'à côté continue dessous
    libre = (rpg == 0) & ~vx & ~vg & (~sb | pk)                                        # un parking planté d'arbres reste un parking
    a = nature_sol_dur.carte(ctx, a, libre)
    if hasattr(ctx, "_nature_seuil"):                                                  # le pas des portes : jamais de terre ni d'herbe entre le trottoir et une façade de rue
        s = ctx._nature_seuil & np.isin(a, (HERBE, TERRE, JARDIN, BATTUE, GARRIGUE)); a[s] = np.where(ctx._nature_dense > 0.3, DALLAGE, GRAVIER)[s]
        m = devant(ctx, e) & libre & np.isin(a, TENDRES + (GRAVIER,)); a[m] = BITUME
    sports(ctx, a)
    for q in eau["sable"]:
        a[q] = SABLE
    a[eau["galets"]] = FOND
    a = F.sous_les_murs(a, e.bati, ~np.isin(a, (SABLE, FOND, SPORT, BALLAST)))
    ctx._nature_sol = a
    pose(ctx, e, a)
    return a


def devant(ctx, e):
    """En ville serrée, l'espace étroit entre un trottoir et la façade d'en face, quand aucune clôture ne les sépare : il appartient à la rue, il est revêtu comme elle."""
    import clotures
    import shapely
    vo = getattr(ctx, "voirie", None); T = [g for g in (getattr(vo, "trottoirs", None), getattr(vo, "bords", None)) if g is not None and not g.is_empty]
    if not T:
        return np.zeros(e.k.shape, bool)
    t = plaque(T); d, i = ndi.distance_transform_edt(~t, return_indices=True)
    m = ~t & ~e.bati & (d * 2 + ctx._nature_dbat < DEVANT) & (ctx._nature_dense > nature_sol_dur.SERRE) & ~((e.k == nature_sol_dur.VEG) & nature_sol_dur.plante(e)); r, c = np.nonzero(m); R = clotures.lis(ctx.COM, ctx.ix, ctx.iy)
    if len(r) and R is not None and len(R["segments"]):
        xy = lambda r, c: np.column_stack([c * 2 + 1 - MARGE, ctx.COTE + MARGE - r * 2 - 1]); L = shapely.linestrings(np.stack([xy(r, c), xy(i[0][r, c], i[1][r, c])], 1))
        k, _ = shapely.STRtree(shapely.linestrings(R["segments"].reshape(-1, 2, 2))).query(L, predicate="intersects"); m[r[k], c[k]] = False
    return ndi.binary_opening(m | t, np.ones((2, 2))) & m


DEVANT = 9.0                                                     # du trottoir à la façade, en m
DURS, TENDRES = (GRAVIER, BITUME, BETON, DALLAGE), (HERBE, GARRIGUE, TERRE, PRAIRIE, JARDIN, BATTUE, SB_FEUILLU, SB_RESINEUX)


def pose(ctx, e, a):
    """Réunit la carte des natures et la voirie déjà peinte par Routes, puis efface ce que leur rencontre laisse : franges d'accotement entre deux goudrons, îlots de terre ou d'herbe."""
    libre = ctx.sol == 0; s = np.where(libre, coeur(a, 2.0).astype(np.uint8), ctx.sol); mur = coeur(e.bati & (e.ids == 0), 2.0) & libre; vert = coeur((e.k == nature_sol_dur.VEG) & nature_sol_dur.plante(e), 2.0); o = dict(garde=lambda s: np.isin(s, TENDRES) & vert, durs=DURS)
    vo, cote = getattr(ctx, "voirie", None), np.zeros(s.shape, bool)
    if vo is not None and libre.any() and not vo.accotements.is_empty:                 # l'accotement prend le sol d'à côté quand celui-ci est dur
        cote = coeur(plaque(getattr(vo.accotements, "geoms", [vo.accotements])), 2.0) & (s == BATTUE)
    s[mur] = F.MUR; o["voie"] = ~libre & ~cote & (s == BITUME); s = F.sans_ilots(s, change=np.isin(s, DURS + TENDRES) & (libre | cote), **o)
    if cote.any():
        i = ndi.distance_transform_edt(~libre | mur, return_distances=False, return_indices=True); v = s[i[0], i[1]]; q = cote & (s == BATTUE) & np.isin(v, DURS); s[q] = v[q]
        s = F.sans_ilots(s, change=np.isin(s, DURS + TENDRES) & (libre | cote), **o)
    n = libre & ~mur & (s != coeur(a, 2.0)); k = int(round(MARGE / 2.0)); a[k:-k, k:-k][n] = s[n]                 # les herbes et les buissons semés lisent cette carte
    ctx.sol = F.sous_les_murs(s, s == F.MUR, ~np.isin(s, (SABLE, FOND, SPORT, BALLAST))).astype(np.uint8)


def sports(ctx, a):
    for g, p in ctx.couche("terrain_de_sport", True):
        n, d = p.get("nature") or "", p.get("nature_detaillee") or ""
        if not actif(p):
            continue
        k = BITUME
        if n.startswith("Grand terrain") or "golf" in d.lower():
            k = SPORT
        elif "tennis" in n.lower() or "pétanque" in d.lower() or "équitation" in d.lower():
            k = BATTUE
        if n == "Bassin de natation":
            continue
        a[plaque([g])] = k
    a[plaque([g for g, _ in ctx.couche("cimetiere", True)])] = GRAVIER
