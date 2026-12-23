"""Destinations, communes et fond de carte du jeu. Usage : python v2/departement/lieux.py <communs> <sortie>

Écrit dans <sortie> :
- lieux.json    : destinations « Où aller ? » (voir LIEUX), posées sur une vraie route, avec le sens d'arrivée ;
- communes.json : les 226 communes (nom, mairie posée sur une route, contour simplifié sans trou entre voisines) ;
- carte.json    : contour du département, grandes routes, plans d'eau et rivières pour la grande carte ;
- carte.webp    : relief dessiné (teintes d'altitude et ombrage) sous la grande carte.

Les coordonnées de LIEUX viennent des points d'intérêt de la BD TOPO (géocodage IGN, index « poi », relevées le 22/12/2026)
et d'OpenStreetMap pour les parcs de loisirs.
Le script vérifie la commune de chaque lieu et la distance à la route ; un lieu douteux est signalé et retiré."""
import json, os, sys
import numpy as np
from pyproj import Transformer
from shapely import coverage_simplify
from shapely.geometry import LineString, Point, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(ICI))
sys.path.insert(0, RACINE)
COMMUNS, SORTIE = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
os.makedirs(COMMUNS, exist_ok=True)
os.makedirs(SORTIE, exist_ok=True)
os.environ["DONNEES"] = COMMUNS
import fetch  # noqa: E402

L93 = Transformer.from_crs(4326, 2154, always_xy=True)
BLOC = 2000
BLOCS = set(json.load(open(os.path.join(RACINE, "dept", "zones.json")))["blocs"])

# id, nom, longitude, latitude, commune (INSEE), thème, dessin, phrase simple (enfant), phrase pour les grands
LIEUX = [
    # ── la mer ──
    ("collioure", "Collioure", 3.086518, 42.527507, "66053", "mer", "collioure",
     "Voici Collioure ! Le clocher a les pieds dans l'eau.", "L'église Notre-Dame-des-Anges se dresse au bord du port. Son clocher servait autrefois de phare."),
    ("argeles", "Plage d'Argelès", 3.048982, 42.551202, "66008", "mer", "plage",
     "La grande plage d'Argelès. On fait un château de sable ?", "Une longue plage de sable, juste avant les rochers de la Côte Vermeille."),
    ("canet", "Plage de Canet", 3.036143, 42.693112, "66037", "mer", "parasol",
     "La plage de Canet. C'est la plage de Perpignan !", "La plage la plus proche de Perpignan, à une douzaine de kilomètres du centre."),
    ("saint-cyprien", "Port de Saint-Cyprien", 3.039994, 42.614619, "66171", "mer", "voiliers",
     "Le port de Saint-Cyprien. Regarde tous les bateaux !", "Un grand port de plaisance de la Méditerranée, entre deux plages de sable."),
    ("lydia", "Le Lydia", 3.041195, 42.827597, "66017", "mer", "paquebot",
     "Un vrai paquebot posé sur le sable !", "Le Lydia a navigué avant d'être posé sur la plage du Barcarès en 1967."),
    ("port-vendres", "Port-Vendres", 3.108297, 42.519257, "66148", "mer", "peche",
     "Port-Vendres, le port des pêcheurs.", "Un port en eau profonde : pêche, commerce et bateaux de passage."),
    ("cap-bear", "Phare du cap Béar", 3.136654, 42.515589, "66148", "mer", "phare",
     "Le phare du cap Béar éclaire la mer la nuit.", "Le phare domine la mer au bout d'une petite route en balcon. Il date de 1905."),
    ("banyuls", "Banyuls-sur-Mer", 3.129486, 42.479037, "66016", "mer", "vignes-mer",
     "Banyuls, entre la mer et les vignes.", "Le sculpteur Aristide Maillol est né ici. Les vignes en terrasses descendent jusqu'à la mer."),
    ("cerbere", "Cap Cerbère", 3.176674, 42.439501, "66048", "mer", "phare-rouge",
     "Le bout de la France ! Après, c'est l'Espagne.", "Le dernier phare avant la frontière espagnole."),
    ("etang-canet", "Étang de Canet", 3.019121, 42.664406, "66037", "mer", "flamants",
     "L'étang où vivent les flamants roses.", "Une lagune entre la terre et la mer, où se posent flamants roses et oiseaux migrateurs."),
    # ── la montagne ──
    ("canigou", "Le Canigou", 2.456774, 42.518764, "66222", "montagne", "canigou",
     "Le Canigou, la grande montagne des Catalans !", "Le pic du Canigou monte à 2 784 mètres. En avion, tu peux voler jusqu'au sommet."),
    ("bouillouses", "Lac des Bouillouses", 2.003514, 42.558983, "66004", "montagne", "lac-montagne",
     "Un grand lac tout en haut de la montagne.", "Ce lac de barrage est à plus de 2 000 mètres d'altitude, au pied du Carlit."),
    ("matemale", "Lac de Matemale", 2.097688, 42.568616, "66105", "montagne", "lac-foret",
     "Le lac de Matemale, au milieu des pins.", "Un lac entouré de pins, sur le plateau du Capcir."),
    ("font-romeu", "Font-Romeu", 2.04342, 42.503401, "66124", "montagne", "soleil-neige",
     "Font-Romeu : du soleil et de la neige !", "Une station connue pour son soleil et pour les sportifs qui s'entraînent en altitude."),
    ("angles-ski", "Pistes des Angles", 2.061171, 42.573775, "66004", "montagne", "telecabine",
     "Les Angles : on monte en télécabine et on descend en ski !", "La station de ski des Angles, au-dessus du lac de Matemale."),
    ("galamus", "Gorges de Galamus", 2.481188, 42.837929, "66187", "montagne", "gorges",
     "Une route toute petite entre deux falaises !", "L'ermitage Saint-Antoine est accroché dans la falaise, au-dessus de l'Agly."),
    ("orgues", "Orgues d'Ille-sur-Têt", 2.621242, 42.686718, "66088", "montagne", "orgues",
     "Des cheminées de fées ! C'est la pluie qui les a sculptées.", "La pluie a taillé ces colonnes de sable et d'argile, coiffées de pierres plus dures."),
    ("villeneuve-lac", "Lac de Villeneuve-de-la-Raho", 2.899761, 42.637569, "66227", "montagne", "lac-canigou",
     "Un lac tout près de Perpignan pour se baigner.", "Un lac de retenue pour la baignade, la voile et l'arrosage, face au Canigou."),
    ("forca-real", "Força Réal", 2.697154, 42.727456, "66118", "montagne", "ermitage",
     "D'ici, on voit toute la plaine jusqu'à la mer !", "Un ermitage à environ 500 mètres d'altitude, avec vue sur toute la plaine du Roussillon."),
    ("targasonne", "Chaos de Targasonne", 1.97261, 42.494289, "66005", "montagne", "rochers",
     "Des rochers géants empilés comme des jouets !", "D'énormes blocs de granite arrondis par le temps, appréciés des grimpeurs."),
    # ── les châteaux et les vieilles pierres ──
    ("castillet", "Le Castillet", 2.894072, 42.700629, "66136", "chateaux", "castillet",
     "Le Castillet, la porte rouge de Perpignan.", "Cette porte de la ville, en briques rouges, date du XIVe siècle. Elle a longtemps servi de prison."),
    ("majorque", "Palais des rois de Majorque", 2.895787, 42.693891, "66136", "chateaux", "palais",
     "Le palais des rois ! Il y a très longtemps, un roi habitait ici.", "Perpignan fut la capitale du royaume de Majorque. Ce palais date du XIIIe siècle."),
    ("chateau-collioure", "Château royal de Collioure", 3.084937, 42.525588, "66053", "chateaux", "chateau-mer",
     "Un château avec les pieds dans l'eau.", "Le château royal sépare les deux plages de Collioure. Les rois de Majorque y passaient l'été."),
    ("saint-elme", "Fort Saint-Elme", 3.093824, 42.518566, "66053", "chateaux", "fort-etoile",
     "Un fort en forme d'étoile, au-dessus de la mer.", "Ce fort en étoile du XVIe siècle surveille Collioure et Port-Vendres."),
    ("salses", "Forteresse de Salses", 2.920191, 42.838228, "66190", "chateaux", "forteresse",
     "La forteresse de Salses, avec ses murs très très épais.", "Construite par les Espagnols à partir de 1497 pour garder la frontière."),
    ("liberia", "Fort Libéria", 2.364768, 42.589897, "66223", "chateaux", "fort-montagne",
     "Un fort tout en haut, avec un escalier caché sous la terre.", "Vauban a placé ce fort au-dessus de Villefranche. Un escalier souterrain les relie."),
    ("castelnou", "Château de Castelnou", 2.702735, 42.618752, "66044", "chateaux", "chateau-village",
     "Castelnou, un village de chevaliers.", "Le château et son village fortifié ont environ mille ans."),
    ("bellegarde", "Fort de Bellegarde", 2.859213, 42.458721, "66137", "chateaux", "fort-frontiere",
     "Un fort qui surveille la frontière de l'Espagne.", "Le fort domine le col du Perthus, passage vers l'Espagne depuis l'Antiquité."),
    ("lagarde", "Fort Lagarde", 2.481366, 42.40719, "66150", "chateaux", "fort-ours",
     "À Prats-de-Mollo, on fait la fête de l'ours !", "Le fort veille sur Prats-de-Mollo, connue pour sa fête de l'ours en hiver."),
    ("mont-louis", "Citadelle de Mont-Louis", 2.118028, 42.510487, "66117", "chateaux", "citadelle",
     "Mont-Louis, une ville entourée de grands murs.", "Une ville forte dessinée par Vauban, à environ 1 600 mètres d'altitude."),
    ("saint-martin", "Saint-Martin-du-Canigou", 2.400944, 42.528323, "66043", "chateaux", "abbaye-montagne",
     "Des moines ont construit leur maison sur un rocher.", "Une abbaye d'environ mille ans, perchée à plus de 1 000 mètres. On finit à pied."),
    ("serrabona", "Prieuré de Serrabona", 2.595138, 42.601584, "66022", "chateaux", "prieure",
     "Dedans, il y a des animaux sculptés dans la pierre rose.", "Un prieuré roman isolé dans les Aspres, célèbre pour sa tribune de marbre rose."),
    # ── les villes et les villages ──
    ("canohes", "Mairie de Canohès", 2.832126, 42.65493, "66038", "villes", "mairie",
     "Canohès, c'est la maison !", "La mairie de Canohès, point de départ du voyage."),
    ("perpignan", "Perpignan, la cathédrale", 2.896985, 42.700645, "66136", "villes", "ville",
     "Perpignan, la plus grande ville du département.", "La cathédrale Saint-Jean-Baptiste, au coeur de la vieille ville."),
    ("ceret", "Céret", 2.748495, 42.485953, "66049", "villes", "cerises",
     "Céret, la ville des cerises !", "Ses cerises sont parmi les premières de France. Picasso et d'autres peintres y ont travaillé."),
    ("prades", "Prades", 2.4218, 42.6172, "66149", "villes", "violoncelle",
     "Prades, la ville de la musique, au pied du Canigou.", "Le violoncelliste Pablo Casals y a créé un festival en 1950."),
    ("villefranche", "Villefranche-de-Conflent", 2.366308, 42.586613, "66223", "villes", "remparts",
     "Une ville cachée derrière ses remparts.", "Ville fortifiée au fond de la vallée, inscrite au patrimoine mondial avec les oeuvres de Vauban."),
    ("eus", "Eus", 2.457414, 42.64451, "66074", "villes", "village-perche",
     "Eus, le village qui grimpe sur la colline.", "Des maisons de pierre en escalier jusqu'à l'église, classé parmi les plus beaux villages de France."),
    ("elne", "Elne", 2.97194, 42.599353, "66065", "villes", "cloitre",
     "Elne et sa cathédrale sur la colline.", "Son cloître de marbre est un des plus beaux du pays catalan."),
    ("saint-laurent", "Saint-Laurent-de-Cerdans", 2.611669, 42.386687, "66179", "villes", "espadrille",
     "Ici on fabrique des espadrilles de toutes les couleurs !", "Village des espadrilles et des toiles catalanes à rayures."),
    # ── rigolo ──
    ("aeroport", "Aéroport de Perpignan", 2.8712, 42.7424, "66136", "rigolo", "avion",
     "L'aéroport ! On monte dans l'avion ?", "L'aéroport de Perpignan-Rivesaltes, au nord de la ville."),
    ("aime-giral", "Stade Aimé-Giral", 2.891396, 42.715531, "66136", "rigolo", "rugby",
     "Le stade de rugby de l'USAP. Allez les sang et or !", "Le stade de l'USAP, le club de rugby à XV de Perpignan."),
    ("brutus", "Stade Gilbert-Brutus", 2.885222, 42.722829, "66136", "rigolo", "dragon",
     "Le stade des Dragons !", "Le stade des Dragons Catalans, le club de rugby à XIII."),
    ("gare-perpignan", "Gare de Perpignan", 2.879762, 42.696367, "66136", "rigolo", "tgv",
     "La gare de Perpignan. Un peintre disait que c'est le centre du monde !", "Salvador Dalí a fait de cette gare le « centre du monde »."),
    ("train-jaune", "Le Train jaune", 2.370328, 42.591739, "66085", "rigolo", "train-jaune",
     "Le petit Train jaune part d'ici pour la montagne.", "Départ du Train jaune, à Villefranche. Il grimpe jusqu'en Cerdagne, à près de 1 600 mètres."),
    ("gisclard", "Pont Gisclard", 2.143419, 42.50388, "66142", "rigolo", "pont-suspendu",
     "Un pont suspendu juste pour le Train jaune !", "Un rare pont suspendu de chemin de fer, terminé en 1908. Le Train jaune y passe toujours."),
    ("sejourne", "Pont Séjourné", 2.202976, 42.517903, "66080", "rigolo", "viaduc",
     "Un pont de pierre très haut pour le Train jaune.", "Ce viaduc de pierre passe à 65 mètres au-dessus de la Têt."),
    ("four-solaire", "Four solaire d'Odeillo", 2.031949, 42.494109, "66124", "rigolo", "four-solaire",
     "Un miroir géant qui attrape le soleil !", "Ses miroirs concentrent la lumière et dépassent 3 000 degrés. C'est un laboratoire."),
    ("canalettes", "Grandes Canalettes", 2.370572, 42.582703, "66057", "rigolo", "grotte",
     "Une grotte pleine de pierres qui brillent.", "Une grotte ouverte à la visite, près de Villefranche, avec stalactites et petits lacs."),
    ("parc-angles", "Parc animalier des Angles", 2.066773, 42.559906, "66004", "rigolo", "ours",
     "Des ours, des loups et des bisons !", "Les animaux des Pyrénées vivent ici dans de grands enclos de montagne."),
    ("parc-casteil", "Parc animalier de Casteil", 2.38787, 42.5259, "66043", "rigolo", "isard",
     "Un parc plein d'animaux au pied du Canigou.", "Un parc animalier de montagne, tout au bout de la vallée de Vernet."),
    ("tortues", "Vallée des Tortues", 2.95805, 42.515893, "66196", "rigolo", "tortue",
     "Le parc des tortues ! Chut, elles vont doucement.", "Un parc consacré aux tortues terrestres et aquatiques, à Sorède."),
    ("oniria", "Aquarium Oniria", 3.035742, 42.701825, "66037", "rigolo", "requin",
     "Un grand aquarium avec des requins !", "Le grand aquarium de Canet, au bord du port."),
    ("aqualand", "Aqualand", 3.0292824, 42.6012152, "66171", "rigolo", "toboggan",
     "Des toboggans géants avec plein d'eau !", "Le parc aquatique de Saint-Cyprien, ouvert l'été."),
    ("luna-park", "Luna Park d'Argelès", 3.0355864, 42.575678, "66008", "rigolo", "grande-roue",
     "La fête foraine ! On monte dans la grande roue ?", "Les manèges d'Argelès-sur-Mer, ouverts les soirs d'été."),
    ("ecozonia", "EcoZonia", 2.771699, 42.7872399, "66041", "rigolo", "tigre",
     "Le parc des animaux qui ont de grandes dents !", "Un parc consacré aux prédateurs, dans la garrigue de Cases-de-Pène."),
    ("tautavel", "Musée de Tautavel", 2.749835, 42.814997, "66205", "rigolo", "prehistoire",
     "Ici vivaient des hommes préhistoriques !", "On a trouvé près d'ici des restes humains vieux d'environ 450 000 ans."),
    ("pont-diable", "Pont du Diable", 2.744285, 42.495369, "66049", "rigolo", "pont-diable",
     "On raconte que c'est le diable qui l'a construit !", "Une seule arche de pierre, large de 45 mètres, construite au XIVe siècle."),
    ("saint-thomas", "Bains de Saint-Thomas", 2.167455, 42.500037, "66080", "rigolo", "bain",
     "Un bain bien chaud dehors, même quand il neige !", "L'eau sort chaude de la montagne. On se baigne dehors, été comme hiver."),
    ("carol", "Gare de Latour-de-Carol", 1.904488, 42.459068, "66066", "rigolo", "trois-trains",
     "Trois trains différents se retrouvent ici !", "Trois lignes s'y rejoignent, avec trois largeurs de rails : France, Espagne et Train jaune."),
]

# la montagne du lieu est loin de toute route : on accepte plus loin (le point d'arrivée reste sur une route)
LOIN = {"canigou": 2600, "saint-martin": 900, "liberia": 700, "etang-canet": 1500, "angles-ski": 900, "gisclard": 700,
        "matemale": 900, "sejourne": 500, "four-solaire": 400, "galamus": 500, "serrabona": 400, "orgues": 900, "brutus": 400}


# ── données ──
def lit(nom, couche, **k):
    """Couche commune du département, téléchargée si elle manque."""
    f = os.path.join(COMMUNS, nom + ".geojson")
    if os.path.exists(f):
        return json.load(open(f))["features"]
    return fetch.wfs("BDTOPO_V3:" + couche, name=nom, **k)


def troncons_de(x, y, r):
    """Tronçons carrossables autour d'un point : données communes, sinon petite requête directe (essais en local)."""
    if ARBRE is not None:
        return [(GEOM[i], PROP[i]) for i in ARBRE.query(Point(x, y).buffer(r))]
    f = os.path.join(COMMUNS, f"t_{int(x)}_{int(y)}.geojson")
    fs = json.load(open(f))["features"] if os.path.exists(f) else fetch.wfs("BDTOPO_V3:troncon_de_route", bbox=[x - r, y - r, x + r, y + r], name=os.path.basename(f)[:-8])
    return [(shape(q["geometry"]), q["properties"]) for q in fs]


ARBRE, GEOM, PROP = None, [], []
if os.path.exists(os.path.join(COMMUNS, "troncons.geojson")):
    for q in json.load(open(os.path.join(COMMUNS, "troncons.geojson")))["features"]:
        GEOM.append(shape(q["geometry"])); PROP.append(q["properties"])
    ARBRE = STRtree(GEOM)


# ── poser un point sur une route ──
def penalite(p):
    """Mètres ajoutés à la distance pour préférer une route agréable ; None si la route est interdite."""
    n = p.get("nature") or ""
    if n not in ("Route à 1 chaussée", "Route à 2 chaussées", "Rond-point", "Route empierrée"):
        return None
    if str(p.get("position_par_rapport_au_sol") or "0") not in ("0", "1") or p.get("etat_de_l_objet") not in (None, "En service"):
        return None
    # mêmes routes ouvertes que le pilote automatique (reseau.py) : sinon on ne pourrait pas s'y faire conduire
    if (p.get("acces_vehicule_leger") or "Libre") not in ("Libre", "A péage") or p.get("reserve_aux_bus") or p.get("periode_de_fermeture"):
        return None
    s = {"Route empierrée": 400, "Rond-point": 80, "Route à 2 chaussées": 60}.get(n, 0)
    if (p.get("largeur_de_chaussee") or 4) < 3.5:
        s += 40
    return s


def oriente(g, p, u, but):
    """Sens de circulation retenu : celui de la route, ou vers le lieu quand elle est à double sens."""
    a, b = g.interpolate(max(0, u - 6)), g.interpolate(min(g.length, u + 6))
    sens = p.get("sens_de_circulation") or "Double sens"
    if sens == "Sens inverse":
        return -1
    if sens == "Sens direct":
        return 1
    return 1 if (b.x - a.x) * (but[0] - a.x) + (b.y - a.y) * (but[1] - a.y) >= 0 else -1


def pose(x, y, r):
    """Point d'arrivée sur la route la plus proche, et point de départ 45 m avant (pour voir l'étoile devant soi)."""
    best = None
    for g, p in troncons_de(x, y, r):
        pen = penalite(p)
        if pen is None:
            continue
        g = g if g.geom_type == "LineString" else max(g.geoms, key=lambda q: q.length)
        g = LineString([c[:2] for c in g.coords])
        if g.length < 20:
            pen += 60
        d = g.distance(Point(x, y))
        if d <= r and (best is None or d + pen < best[0]):
            best = (d + pen, d, g, p)
    if best is None:
        return None
    _, d, g, p = best
    marge = min(18, g.length / 3)                              # on évite de s'arrêter en plein carrefour
    u = min(g.length - marge, max(marge, g.project(Point(x, y))))
    s = oriente(g, p, u, (x, y))
    ud = min(g.length - 2, max(2, u - s * 45))
    a, dep = g.interpolate(u), g.interpolate(ud)
    dev = g.interpolate(min(g.length, max(0, ud + s * 8)))
    return dict(x=round(a.x, 1), y=round(a.y, 1), d=round(d), dep=[round(dep.x, 1), round(dep.y, 1), round(float(np.arctan2(dev.y - dep.y, dev.x - dep.x)), 3)])


def choisies(liste, genre, cle):
    """Arrivées choisies sur image pendant la tournée du département (arrivees.json) : [x, y, cap] de la voiture, puis le point visé, 45 m plus loin, s'il change lui aussi."""
    choix = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "arrivees.json")))[genre]
    for q in liste:
        a = choix.get(q[cle])
        if a:
            q["dep"] = a[:3]
            if "cap" in q:
                q["cap"] = a[2]
            if len(a) > 3:
                q["x"], q["y"] = a[3:]
    return liste


def bloc_de(x, y):
    return f"{int(x // BLOC)}_{int(y // BLOC)}"


# ── communes ──
def communes():
    fs = lit("commune66", "commune", cql="code_insee LIKE '66%'")
    noms = {q["properties"]["code_insee"]: q["properties"] for q in fs}
    ids = [q["properties"]["code_insee"] for q in fs]
    geo = [shape(q["geometry"]).buffer(0) for q in fs]
    fins = coverage_simplify(np.array(geo, dtype=object), 45)       # simplification commune aux voisines : aucun trou
    mairies = {}
    for q in lit("mairies", "zone_d_activite_ou_d_interet", cql="nature = 'Mairie' AND BBOX(geometrie,594000,6130000,716000,6205000,'EPSG:2154')"):
        p, c = q["properties"], shape(q["geometry"]).centroid
        rang = (0 if "annexe" not in (p.get("toponyme") or "").lower() else 1)
        i = p.get("insee_commune")
        if i in noms and (i not in mairies or rang < mairies[i][0]):
            mairies[i] = (rang, c.x, c.y)
    out = []
    for i, g, fin in zip(ids, geo, fins):
        _, mx, my = mairies.get(i) or (0, *g.representative_point().coords[0][:2])
        q = pose(mx, my, 700) or pose(mx, my, 2500)
        if q is None:
            print("commune sans route près de la mairie :", noms[i]["nom_officiel"])
            q = dict(x=round(mx), y=round(my), dep=None)
        polys = fin.geoms if fin.geom_type == "MultiPolygon" else [fin]
        out.append(dict(n=noms[i]["nom_officiel"], i=i, h=noms[i]["population"], x=q["x"], y=q["y"], dep=q["dep"], c=[anneau(p.exterior) for p in polys if p.area > 20000]))
    out.sort(key=lambda c: c["i"])
    return out, dict(zip(ids, geo)), unary_union(geo)


def anneau(l):
    """Coordonnées entières, en écarts depuis le point précédent (fichier plus petit)."""
    p = np.round(np.asarray(l.coords)[:, :2]).astype(int)
    d = np.vstack([p[:1], np.diff(p, axis=0)])
    d = np.vstack([d[:1], d[1:][np.any(d[1:] != 0, axis=1)]])
    return d.ravel().tolist()


# ── lieux ──
def lieux(poly):
    out = []
    for id_, nom, lon, lat, insee, theme, dessin, enfant, texte in LIEUX:
        cx, cy = L93.transform(lon, lat)
        if poly[insee].distance(Point(cx, cy)) > 250:
            print("LIEU RETIRÉ (mauvaise commune) :", nom)
            continue
        q = pose(cx, cy, LOIN.get(id_, 300))
        if q is None or bloc_de(q["x"], q["y"]) not in BLOCS:
            print("LIEU RETIRÉ (pas de route assez proche) :", nom)
            continue
        print(f"{nom} : route à {q['d']} m")
        out.append(dict(id=id_, nom=nom, x=q["x"], y=q["y"], cap=q["dep"][2], dep=q["dep"], cx=round(cx), cy=round(cy), insee=insee, type=theme, icone=dessin, enfant=enfant, texte=texte))
    return out


# ── fond de la grande carte ──
def lignes(fs, tol, garde, cle=lambda p: ""):
    out = []
    for q in fs:
        if not garde(q["properties"]):
            continue
        g = shape(q["geometry"])
        for l in (g.geoms if hasattr(g, "geoms") else [g]):
            l = LineString([c[:2] for c in l.coords]).simplify(tol)
            if l.length > tol:
                out.append([cle(q["properties"]), anneau(l)])
    return out


def recolle(ls, tol):
    """Recolle les tronçons bout à bout par famille (moins de points, traits continus)."""
    from shapely.ops import linemerge
    par = {}
    for k, a in ls:
        p = np.cumsum(np.array(a).reshape(-1, 2), axis=0)
        par.setdefault(k, []).append(LineString(p))
    out = []
    for k, g in par.items():
        m = linemerge(g)
        for l in (m.geoms if hasattr(m, "geoms") else [m]):
            l = l.simplify(tol)
            if l.length > 3 * tol:
                out.append([k, anneau(l)])
    return out


def fond_vecteur(dep):
    boite = "BBOX(geometrie,594000,6130000,716000,6205000,'EPSG:2154')"
    r = lit("r_routes", "troncon_de_route", cql=f"importance IN ('1','2','3') AND {boite}")
    zone = dep.buffer(4000).bounds
    dans = lambda q: (lambda b: b[2] > zone[0] and b[0] < zone[2] and b[3] > zone[1] and b[1] < zone[3])(shape(q["geometry"]).bounds)
    r = [q for q in r if dans(q)]
    famille = lambda p: 0 if p.get("nature") == "Type autoroutier" else int(p.get("importance") or 4)
    routes = recolle(lignes(r, 12, lambda p: p.get("nature") not in ("Bretelle", "Rond-point") and str(p.get("importance")) in "123", famille), 45)
    eaux = []
    for q in lit("surface_hydrographique", "surface_hydrographique", cql=boite + " AND nature IN ('Retenue-barrage','Lac','Lagune','Retenue')"):
        g = shape(q["geometry"]).buffer(0)
        if g.area > 60000 and q["properties"].get("nature") not in ("Ecoulement naturel", "Canal") and dep.buffer(2000).intersects(g):
            g = g.simplify(25)
            eaux += [anneau(p.exterior) for p in (g.geoms if g.geom_type == "MultiPolygon" else [g])]
    return routes, eaux


def fond_relief(dep, res=70):
    """Relief dessiné : teintes d'altitude douces, ombrage de nord-ouest, mer bleue, pays voisins éclaircis."""
    from PIL import Image
    from scipy.ndimage import gaussian_filter
    from matplotlib.path import Path
    b = dep.bounds
    # marges courtes à l'ouest et au sud : l'altitude IGN s'arrête à quelques kilomètres de la frontière
    X0, Y0, X1, Y1 = int(b[0] // 1000 * 1000 - 3000), int(b[1] // 1000 * 1000 - 2000), int(b[2] // 1000 * 1000 + 9000), int(b[3] // 1000 * 1000 + 7000)
    W, H = round((X1 - X0) / res), round((Y1 - Y0) / res)
    X1, Y0 = X0 + W * res, Y1 - H * res
    Z = fetch.raster("ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES", [X0, Y0, X1, Y1], res, "carte_relief")
    vide = ~np.isfinite(Z) | (Z < -50)
    Z = np.where(vide, 0, Z)
    gy, gx = np.gradient(gaussian_filter(Z, 0.8), res)
    pente = np.arctan(2.2 * np.hypot(gx, gy)); asp = np.arctan2(-gx, gy)
    ombre = np.clip(np.sin(0.85) * np.cos(pente) + np.cos(0.85) * np.sin(pente) * np.cos(np.pi * 1.75 - asp), 0, 1)
    paliers = [0, 60, 250, 700, 1200, 1700, 2200, 2800]
    teintes = np.array([[222, 232, 178], [232, 235, 186], [214, 222, 160], [182, 205, 142], [150, 184, 132], [196, 190, 150], [226, 220, 206], [255, 255, 255]], float)
    I = np.stack([np.interp(Z, paliers, teintes[:, k]) for k in range(3)], -1) * (0.62 + 0.55 * ombre[..., None])
    yy, xx = np.mgrid[0:H, 0:W]
    P = np.column_stack([X0 + (xx.ravel() + .5) * res, Y1 - (yy.ravel() + .5) * res])
    ici = np.zeros(H * W, bool)
    for p in (dep.geoms if hasattr(dep, "geoms") else [dep]):
        if p.area > 1e6:
            ici |= Path(np.asarray(p.exterior.coords)[:, :2]).contains_points(P)
    ici = ici.reshape(H, W)
    mer = (Z < 0.35) & ~ici & (P[:, 0].reshape(H, W) > 690000)
    voisin = ~ici & ~mer
    I[voisin] = I[voisin] * 0.35 + np.array([240, 233, 214]) * 0.65
    I[mer] = [126, 196, 222]
    flou = gaussian_filter((~mer).astype(float), 6)
    I[mer] = I[mer] * (1 - flou[mer][:, None]) + np.array([190, 230, 236]) * flou[mer][:, None]
    Image.fromarray(np.clip(I, 0, 255).astype("u1")).save(os.path.join(SORTIE, "carte.webp"), quality=80, method=6)
    return [X0, Y0, X1, Y1]


def ecris(nom, o):
    f = os.path.join(SORTIE, nom)
    json.dump(o, open(f, "w"), ensure_ascii=False, separators=(",", ":"))
    print(nom, f"{os.path.getsize(f) / 1000:.0f} ko")


if __name__ == "__main__":
    com, poly, dep = communes()
    print(len(com), "communes")
    ecris("communes.json", choisies(com, "communes", "i"))
    li = choisies(lieux(poly), "lieux", "id")
    print(len(li), "lieux sur", len(LIEUX))
    ecris("lieux.json", li)
    routes, eaux = fond_vecteur(dep)
    s = dep.simplify(60)
    contour = [anneau(p.exterior) for p in (s.geoms if hasattr(s, "geoms") else [s]) if p.area > 1e6]
    boite = fond_relief(dep)
    ecris("carte.json", dict(boite=boite, contour=contour, routes=routes, eaux=eaux))
