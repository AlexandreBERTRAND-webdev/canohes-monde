"""Nature du sol (2 m par pixel) : parcelles agricoles déclarées (RPG), végétation BD TOPO, sports, jardins, photo, altitude et pente.
Numéros des natures : voir v2/CONTRAT.md."""
import numpy as np
from scipy import ndimage as ndi
from contexte import MARGE
from nature_outils import actif, coeur, majorite, plaque, reduit, valeurs, lis, routes

HERBE, GARRIGUE, TERRE, VIGNE, VERGER, SB_FEUILLU, SB_RESINEUX, ROCHE, SABLE, GRAVIER, BITUME, ALPINE, PRAIRIE, FOND, SPORT, JARDIN, BATTUE, BALLAST = range(18)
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
    """Villes et villages : jardins, cours, parkings d'après la photo, près des bâtiments et des zones d'activités."""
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
    v, c, s = (ndi.uniform_filter(I[k], 3) for k in ("vert", "clarte", "sat"))
    gris = (s < 0.17) & (v < 0.045)
    # jardin par défaut autour des maisons ; dallage ou gravier seulement où la photo est vraiment claire et neutre
    a[ville] = JARDIN
    a[ville & (v < 0.03) & (c > 0.56) & (s < 0.24)] = GRAVIER
    coeur_ville = ville & (dense > 0.42) & (v < 0.05)                                 # vieux centres : tout est dallé
    a[coeur_ville] = GRAVIER
    # entre le trottoir et la façade, un sol minéral : ni pelouse ni terre au pied des immeubles et des maisons de rue
    voirie = np.pad(ctx.sol > 0, int(round(MARGE / 2.0)))                             # déjà peint par Routes ; la marge du bloc reste vide
    if voirie.any():
        d_voie = ndi.distance_transform_edt(~voirie) * 2
        a[ville & (d_bat + d_voie < 9) & (d_bat < 7) & (v < 0.07)] = GRAVIER
    pro = act & ville                                                                 # zones d'activités, écoles, places : béton et bitume
    a[pro & gris & (c > 0.50)] = GRAVIER
    a[pro & gris & (c <= 0.50) & (c > 0.27)] = BITUME
    grand = plaque([g for g, _ in ctx.couche("cadastre") if g.area >= 2500 and g.intersects(ctx.cadre_m)])
    a[grand & (d_bat < 45) & gris & (c > 0.27) & (c <= 0.5) & (dense > 0.04)] = BITUME      # parkings
    return d_bat


def ombres(a, m):
    """Pixels à l'ombre : la photo n'y dit rien, on prend la classe éclairée la plus proche."""
    if m.any() and not m.all():
        i = ndi.distance_transform_edt(m, return_distances=False, return_indices=True)
        a = np.where(m, a[i[0], i[1]], a)
    return a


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
    sports(ctx, a)
    for q in eau["sable"]:
        a[q] = SABLE
    a[eau["galets"]] = FOND
    ctx._nature_sol = a
    dans = coeur(a, 2.0).astype(np.uint8)
    libre = ctx.sol == 0
    ctx.sol[libre] = dans[libre]
    return a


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
