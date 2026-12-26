"""Style de chaque bâtiment d'après les données : usage, nature, époque, matériaux des fichiers fonciers, altitude, commune, photo, OpenStreetMap.
Les palettes sont dans styles/batiments.json."""
import colorsys, json, math, os, re
import numpy as np
import batiments_couleurs, batiments_couverture
from scipy.spatial import cKDTree
from contexte import RACINE, hexa
from reels import muets

S = json.load(open(os.path.join(RACINE, "styles", "batiments.json"), encoding="utf-8"))

# matériaux de mur (3 bits de sty) et de toit : même ordre que dans v2/jeu/src/rendu/batiments.js
MUR = dict(enduit=0, rustique=1, pierre=2, cayrou=3, brique=4, bardage=5, beton=6, bois=7)
TOIT = dict(canal=0, mecanique=1, ardoise=2, lauze=3, bac=4, gravier=5, verre=6, dalle=7)

COMMERCES = {"restaurant", "bar", "cafe", "pub", "fast_food", "pharmacy", "bank", "ice_cream", "post_office", "cinema", "nightclub", "driving_school", "veterinary", "doctors", "dentist", "clinic", "bureau_de_change"}
BARDES = ("hangar", "commerce", "agricole", "serre", "abri")
VIVES = ("66053", "66016", "66148", "66048")                   # Côte Vermeille : façades de couleur franche
ECOLES = {"school", "kindergarten", "college", "university", "music_school"}

# bâtiments publics : nature de la zone BD TOPO, puis étiquette OpenStreetMap, vers le genre de façade (batiments_ouvertures.rez_public)
ZONES_PUBLIQUES = {"Mairie": "mairie", "Poste": "poste", "Divers public ou administratif": "bureau", "Siège d'EPCI": "bureau", "Autre service déconcentré de l'Etat": "bureau", "Sous-préfecture": "mairie",
                   "Palais de justice": "bureau", "Police": "bureau", "Gendarmerie": "bureau", "Caserne": "bureau", "Capitainerie": "bureau", "Caserne de pompiers": "pompiers", "Etablissement pénitentiaire": "bureau",
                   "Centre de documentation": "culture", "Musée": "culture", "Ecomusée": "culture", "Office de tourisme": "culture", "Maison du parc": "culture", "Salle de spectacle ou conférence": "salle",
                   "Salle de danse ou de jeux": "salle", "Parc des expositions": "salle", "Maison de retraite": "soin", "Etablissement hospitalier": "soin", "Hôpital": "soin", "Etablissement thermal": "soin",
                   "Structure d'accueil pour personnes handicapées": "soin", "Complexe sportif couvert": "salle", "Piscine": "salle", "Stade": "salle", "Autre équipement sportif": "salle",
                   "Université": "bureau", "Science": "bureau", "Autre établissement d'enseignement": "bureau"}
OSM_PUBLICS = {"townhall": "mairie", "library": "culture", "arts_centre": "culture", "community_centre": "salle", "events_venue": "salle", "conference_centre": "salle", "theatre": "salle", "social_facility": "soin",
               "nursing_home": "soin", "hospital": "soin", "police": "bureau", "courthouse": "bureau", "public_building": "bureau", "fire_station": "pompiers", "sports_centre": "salle", "sports_hall": "salle", "museum": "culture"}


def annee(p):
    """Année écrite dans la BD TOPO. L'année à utiliser est b.reel.annee : elle connaît aussi les fichiers fonciers, les diagnostics et les rénovations."""
    a = str(p.get("date_d_apparition") or "")[:4]
    return int(a) if a.isdigit() and 1000 < int(a) < 2100 else None


def lit_osm(ctx):
    f = os.path.join(ctx.D, "osm.json")
    return json.load(open(f, encoding="utf-8")) if os.path.exists(f) else []


def commerces(ctx, L):
    """Rattache chaque commerce et chaque école d'OpenStreetMap au bâtiment qui le contient, sinon au plus proche à moins de 9 m."""
    import shapely
    from shapely.strtree import STRtree
    osm = lit_osm(ctx)
    if not osm or not L:
        return
    T = STRtree([b.g for b in L])
    for k, (x, y, t) in enumerate(osm):
        a = t.get("amenity")
        com = ("shop" in t and t["shop"] not in ("vacant", "no")) or a in COMMERCES or t.get("tourism") == "hotel" or ("craft" in t and "name" in t) or t.get("office") in ("estate_agent", "insurance")
        eco = a in ECOLES
        if not (com or eco or a in ("place_of_worship", "townhall")):
            continue
        pt = shapely.Point(x, y)
        j = T.query_nearest(pt, max_distance=30 if eco else 9, all_matches=False)
        if len(j):
            b = L[int(j[0])]
            if com and t.get("shop") != "mall":
                b.commerces.append((x, y, k, t))
            elif eco:
                b.ecole = True
            elif a == "townhall":
                b.mairie = True
            elif b.g.area > 70 and a == "place_of_worship":
                b.culte = True


def ecoles(ctx, L):
    """Bâtiments situés dans une zone scolaire de la BD TOPO."""
    import shapely
    Z = [g for g, p in ctx.couche("zone_d_activite_ou_d_interet", commun=True) if p.get("categorie") == "Science et enseignement" and g.geom_type.endswith("Polygon")
         and any(k in (p.get("nature") or "") for k in ("Collège", "Lycée", "primaire", "Enseignement", "maternelle"))]
    if Z:
        u = shapely.union_all(Z)
        shapely.prepare(u)
        for b in L:
            if b.g.area > 90 and u.contains(shapely.Point(b.x, b.y)):
                b.ecole = True


def remplissage(b, logements):
    """Part des planchers que prendraient ces logements, à 45 m2 chacun."""
    return logements * 45 / max(1.0, b.g.area * max(1, round(b.haut / 3)))


def publics(ctx, L):
    """b.public = genre de bâtiment public, ou None : zone d'activité de la BD TOPO, point OpenStreetMap, ou terrain d'une collectivité. Un logement de fonction, ou les logements que les fichiers
    comptent pour toute la parcelle (gendarmeries), n'y changent rien ; un immeuble habité dont le bas est une poste ou une salle reste un immeuble."""
    import shapely
    from shapely.strtree import STRtree
    Z = [(g, ZONES_PUBLIQUES[p["nature"]]) for g, p in ctx.couche("zone_d_activite_ou_d_interet", commun=True) if p.get("nature") in ZONES_PUBLIQUES and g.geom_type.endswith("Polygon")]
    T = STRtree([g for g, _ in Z]) if Z else None
    C = shapely.union_all([shapely.force_2d(g) for g, p in ctx.couche("zone_d_activite_ou_d_interet", commun=True) if p.get("nature_detaillee") == "Coopérative" and g.area > 100 and not re.search("fruit|hortic|velours", p.get("toponyme") or "", re.I)])
    for b in L:                                                  # cave coopérative : une soixantaine de villages en ont une, haute et maçonnée, d'avant les hangars de tôle
        b.cave = b.g.area > 60 and shapely.contains_xy(C, b.x, b.y) and (annee(b.p) or 0) < 1975
    B = STRtree([b.g for b in L]) if L else None
    vus = {}
    for x, y, t in lit_osm(ctx) if L else ():
        k = OSM_PUBLICS.get(t.get("amenity")) or OSM_PUBLICS.get(t.get("leisure")) or OSM_PUBLICS.get(t.get("tourism"))
        if k:
            j = B.query_nearest(shapely.Point(x, y), max_distance=9, all_matches=False)
            if len(j):
                vus.setdefault(int(j[0]), k)
    for i, b in enumerate(L):
        b.public = None
        n, u, a = b.p.get("nature") or "", b.p.get("usage_1") or "", b.g.area
        if a < 55 or n not in ("Indifférenciée", "", "Industriel, agricole ou commercial", "Tribune") or u in ("Religieux", "Agricole") or b.ecole:
            continue
        logements = max(int(b.p.get("nombre_de_logements") or 0), b.reel.logements if b.reel else 0)
        part = remplissage(b, logements)
        habite = logements and u == "Résidentiel" or b.haut > 7 and part > 0.5 and logements > 5
        z = [Z[k][1] for k in T.query(shapely.Point(b.x, b.y), predicate="intersects")] if T else []
        k = "mairie" if b.mairie else vus.get(i) or (z[0] if z else None)
        if k and (not habite or k == "mairie" or k == "soin" and logements < 6):
            b.public = k
        elif b.reel and b.reel.public and not habite and part < 0.2 and not b.commerces and a > 90 and n == "Indifférenciée" and u in ("Indifférencié", "Sportif", "Commercial et services"):
            b.public = "salle" if u == "Sportif" or a > 450 and b.haut < 9 else "bureau"


def pays(ctx, b):
    """Pierre du pays : ce qu'on voit sur un vieux mur sans enduit."""
    X, Y = ctx.XO + b.x, ctx.YO + b.y
    if b.insee in VIVES:
        return "cote"
    if Y > 6183000 and X < 676000 or Y > 6189000:
        return "fenouilledes"
    if b.alt < 300:
        return "plaine"
    return "cerdagne" if X < 641000 else "vallespir" if Y < 6161000 else "conflent"


# matière, teinte, part des vieilles façades sur rue sans enduit, part des vieux pignons et arrières sans enduit
PIERRES = dict(plaine=("cayrou", [0.74, 0.63, 0.52], 0.07, 0.42), cote=("pierre", [0.57, 0.51, 0.44], 0.03, 0.15), cerdagne=("pierre", [0.62, 0.58, 0.53], 0.32, 0.62),
               conflent=("pierre", [0.65, 0.58, 0.51], 0.25, 0.58), vallespir=("pierre", [0.58, 0.52, 0.45], 0.20, 0.52), fenouilledes=("pierre", [0.73, 0.68, 0.59], 0.14, 0.45))


def hauteur(b):
    """Hauteur d'égout du plus haut volume qui tient au moins un quart de l'emprise. b.h suit le pourtour : sur une tour posée sur un socle, ou un immeuble en gradins, elle donne le bas."""
    V = {}
    for q, pl, j in b.pans:
        v = V.setdefault(j, [[], 0.0])
        v[0].append(np.asarray(q.exterior.coords)[:-1, :2] @ pl[:2] + pl[2])
        v[1] += q.area
    V = sorted(((float(np.percentile(np.concatenate(z), 30)) - b.sol, a) for z, a in V.values()), reverse=True)
    total, vu = sum(a for _, a in V), 0.0
    for h, a in V:
        vu += a
        if vu >= 0.25 * total:
            return max(b.h, h)
    return b.h


def communes(ctx, L):
    import shapely
    P = [(g, str(p.get("code_insee"))) for g, p in ctx.couche("commune")]
    for b in L:
        b.insee = next((c for g, c in P if g.contains(shapely.Point(b.x, b.y))), None)


def epoque(b, sienne, proches):
    """ancien (avant 1949), moderne (1949-1989), recent (depuis 1990), contemporain (depuis 2012). Sans date : médiane des voisins datés, puis mitoyenneté et vieux coeur."""
    a = sienne or (int(np.median(proches)) if len(proches) >= 2 else None)
    if a is None:
        a = 1900 if b.mitoyen > 0.35 and b.g.area < 300 or b.reel and b.reel.coeur > 0.6 else 1975
    b.annee = a
    return "ancien" if a < 1949 else "moderne" if a < 1990 else "recent" if a < 2012 else "contemporain"


FORTS = ("Château", "Fort, blockhaus, casemate")


def dependances(L):
    """Logis et salles sans logement collés à un château ou à un fort, ou dans sa cour : même pierre que lui, pas un hangar ni une villa."""
    import shapely
    grands = [shapely.Polygon(b.g.exterior) for b in L if b.p.get("nature") in FORTS and b.g.area > 500]
    if not grands:
        return
    u = shapely.union_all(grands).buffer(0.6)
    shapely.prepare(u)
    for b in L:
        b.dependance = b.p.get("nature") == "Indifférenciée" and not int(b.p.get("nombre_de_logements") or 0) and u.intersects(b.g)


def rempart(b):
    """Dans une place forte (Villefranche, Mont-Louis) : grand ouvrage sans usage, sans date et sans logement ; une courtine est longue et étroite, même basse. Il passe avant « public » : ce ne sont pas des bureaux à volets."""
    p, a = b.p, b.g.area
    return p.get("usage_1") == "Indifférencié" and a > 200 and annee(p) is None and not b.mairie and bool(S["monuments"].get(b.insee or "", {}).get("remparts")) and (b.h > 7 or b.g.length ** 2 / a > 60)


def genre(b, alt):
    """Type de bâtiment : clé de « types » dans styles/batiments.json."""
    p = b.p
    if p.get("cleabs") in S["particuliers"]:
        return S["particuliers"][p["cleabs"]]["type"]
    u, n, a, h = p.get("usage_1") or "", p.get("nature") or "", b.g.area, b.h
    if n in ("Eglise", "Chapelle") or (b.__dict__.get("culte") and a > 90 and b.h > 5):
        return "eglise"
    if getattr(b, "dependance", False):
        return "fort"
    if n in FORTS + ("Tour, donjon", "Tour, donjon, moulin", "Moulin à vent", "Monument", "Arc de triomphe", "Arène ou théâtre antique"):
        return "fort"
    if rempart(b):
        return "fort"
    if n == "Serre":
        return "serre"
    if getattr(b, "mags", None) and not (b.annexe and not b.hotes and u == "Résidentiel" and n != "Industriel, agricole ou commercial"):
        return "commerce"                                        # magasin de l'inventaire départemental, ou son annexe ; la maison du gardien reste une maison
    if b.ecole and a > 90:
        return "ecole"
    logements = int(p.get("nombre_de_logements") or 0)
    # une grande surface reste une grande surface, même collée à ses voisines ou au milieu d'un bourg : ni immeuble ni maison
    grande = n == "Industriel, agricole ou commercial" and not logements and h < 13 and a > (350 if u == "Commercial et services" else 600)
    if u == "Agricole":
        return "agricole" if b.epoque != "ancien" else ("grange" if alt > 700 else "grange_plaine")
    if u in ("Industriel", "Commercial et services", "Indifférencié", "Annexe") and h >= 5.5 and 75 <= a < 1500 and (b.densite >= 14 or b.mitoyen > 0.35) and alt < 900 and not grande:
        # au coeur d'un bourg, un hôtel, un restaurant ou un bâtiment public a des fenêtres comme ses voisins : ni entrepôt ni grande surface
        return "immeuble" if h > 9.5 or a > 320 else "ville_ancien"
    if getattr(b, "pied", 0) and not grande and h >= 6.5 and a > 240:    # boutiques au pied du bâtiment (Le Perthus) : des vitrines et des étages, jamais un hangar en tôle
        return "immeuble"
    if n == "Industriel, agricole ou commercial" or u in ("Industriel", "Commercial et services") or (a > 550 and u in ("Indifférencié", "Annexe", "Sportif")):
        if b.epoque == "ancien" and a < 700 and not (grande and annee(p) is None):
            return ("grange" if alt > 700 else "ville_ancien") if h < 14 else "immeuble"
        if u == "Commercial et services" and a > 350:
            return "commerce" if h < 11 or grande else "immeuble"
        if a > 240 and h < 14:
            return "hangar" if u != "Commercial et services" else "commerce"
        if h >= 8.5:
            return "immeuble"
        return "villa" if a > 70 else "annexe"
    if u in ("Annexe", "Indifférencié", "Sportif", "Religieux") and (a < 75 or h < 3.0) and not logements:
        if b.epoque == "ancien" and h > 4.2:
            return "grange" if alt > 700 else "ville_ancien"
        if h > 4.6 and a >= 22 and alt < 900 and (b.densite >= 14 or b.mitoyen > 0.35):
            return "ville_ancien"                                # deux niveaux dans un bourg : une maison, pas un garage aux murs nus
        if a < 16 and b.mitoyen < 0.1:
            return "abri"
        return "annexe"
    if b.epoque == "ancien":
        if alt > 800:
            return "grange" if (u != "Résidentiel" and not logements) else "montagne_ancien"
        if u != "Résidentiel" and not logements and a > 60 and b.mitoyen < 0.3 and b.densite < 12:
            return "grange_plaine"
        return "mas" if b.mitoyen < 0.12 and b.densite < 9 else "ville_ancien"
    if (h > 8.2 and a > 170) or (logements >= 6 and h > 6.5):
        if alt > 1250:
            return "chalet"
        return "hlm" if b.epoque == "moderne" and h > 11 and a > 380 else "immeuble"
    if alt > 800:
        return "chalet" if alt > 1350 and b.mitoyen < 0.4 else "montagne_enduit"
    if b.epoque == "contemporain":
        return "contemporain" if b.plat else "pavillon"
    return "pavillon" if b.epoque == "recent" else "villa"


def vrai_type(b, t):
    """Relit le type donné par genre() : un hangar, un magasin, une maison où les fichiers comptent plusieurs logements, ou qui ont trois niveaux, sont des immeubles.
    La BD TOPO n'a ni logements ni étages pour un bâtiment qu'elle n'a pas su relier aux fichiers fonciers (« Indifférencié » partout) : la BDNB le relie, et sa nature « Indifférenciée » dit déjà que ce n'est pas un hangar."""
    n, u, a, h, R = b.p.get("nature") or "", b.p.get("usage_1") or "", b.g.area, b.haut, b.reel
    propres, tole, banal = int(b.p.get("nombre_de_logements") or 0), t in ("hangar", "commerce"), n != "Industriel, agricole ou commercial"
    ensemble = R.logements_groupe if R and R.collectif else 0
    logements = max(propres, ensemble)
    if getattr(b, "mags", None) or b.p.get("cleabs") in S["particuliers"]:
        return t
    if n == "Serre" or u == "Agricole":                          # petit immeuble noté « Serre » par erreur
        return collectif(b, h, a) if logements >= 5 and h > 6.5 and a < 1500 and remplissage(b, logements) > 0.25 else t
    if n not in ("Indifférenciée", "", "Industriel, agricole ou commercial"):
        return t
    etages = max(int(b.p.get("nombre_d_etages") or 0), R.niveaux_groupe if R else 0)
    if tole and banal and u in ("Annexe", "Indifférencié", "Résidentiel") and ensemble and h < 3.6 and a < 420 and not propres:
        return "annexe"                                          # rangée de garages d'une résidence
    if not tole:
        if t in ("villa", "pavillon", "contemporain", "montagne_enduit", "ville_ancien", "annexe") and b.epoque != "ancien" and h > 6.5 and a > 110 and (logements >= 6 or propres >= 4 or etages >= 4 and h > 9.5 and a > 200):
            return collectif(b, h, a)
        return t
    if u in ("Commercial et services", "Industriel"):
        # hôtel, clinique, bureaux, résidence de tourisme : plusieurs niveaux. Un logement de gardien ne fait pas d'un entrepôt un immeuble
        habite = logements >= 3 and remplissage(b, logements) > 0.25 and h > (3 if banal else 5)
        plusieurs = banal and (etages >= 3 and h > 6.5 or h > 8.5 and a < 1600 or R and R.dpe >= 3 and h > 5.5)
        if banal and t == "commerce" and not (habite or plusieurs):
            return "public"                                      # hôtel bas, restaurant, cabinet, bureaux : la BD TOPO n'y voit pas un bâtiment d'activité et l'inventaire pas un magasin ; des fenêtres et une porte, comme des bureaux
        return collectif(b, h, a) if habite or plusieurs else t
    if banal:                                                    # « Indifférenciée » partout : habitation, sauf un grand volume bas ou une seule salle dans une zone d'activité
        vaste = R and R.usage == "tertiaire" and etages <= 2 and a > 700
        if logements >= 2 or R and R.usage in ("maison", "collectif") or h >= 8.5 or h >= 5.5 and not vaste and u != "Sportif" and a < 2500:
            return collectif(b, h, a)
        return t
    if logements >= 3 and remplissage(b, logements) > (0.14 if logements >= 5 else 0.25):       # anciens ateliers transformés en logements : la nature est restée « Industriel »
        return collectif(b, h, a) if h >= 5 else "annexe"        # dalle de parking, garages en rang au pied des immeubles
    return t


def collectif(b, h, a):
    """Type d'un immeuble ou d'une maison de ville, selon l'âge, la hauteur et l'altitude."""
    if b.epoque == "ancien":
        return "immeuble" if h > 9.5 or a > 320 else "montagne_ancien" if b.alt > 800 else "ville_ancien"
    if b.alt > 1250:
        return "chalet"
    return "hlm" if b.epoque == "moderne" and h > 11 and a > 380 else "immeuble"


def matiere_mur(b, t, com, r, vue=None):
    """(façade sur rue, pignons et arrières). Un vieux mur est enduit sur rue et souvent laissé nu ailleurs, dans la pierre du pays ; les fichiers fonciers disent s'il est de pierre, de brique ou de parpaing.
    Le bois ne se montre que là où une source en voit (chalets : voir batiments_ouvertures.reglages)."""
    R = b.reel
    m = R.mur if R else None
    x = r.random(3)
    noms, poids = zip(*(com or t["matieres"]))
    tire = lambda pris: (lambda L: L[int(x[2] * 0.999 * len(L))])([n for n, p in zip(noms, poids) for _ in range(int(p * 10)) if n in pris] or ["enduit"])
    if b.epoque == "ancien" and b.type in ("ville_ancien", "mas", "montagne_ancien", "grange", "grange_plaine", "annexe", "immeuble", "public", "ecole"):
        nom, _, f, c = PIERRES[b.pays]
        if com:                                                  # commune décrite à la main : part de la pierre apparente
            f = sum(p for n, p in com if n in ("pierre", "cayrou")) / sum(poids)
            c = max(c, f)
        if vue is not None:                                      # part comptée sur les photos de rue du quartier (batiments_couleurs.part_pierre), à la place des parts estimées
            f, c = vue / 1.15, c * (0.25 if b.haut < 9 else 0.17)                  # pignons et arrières d'une maison enduite sur rue : nus une fois sur sept, une sur dix au-dessus de 9 m (307 maisons photographiées des deux côtés)
        elif b.type in ("mas", "grange", "grange_plaine", "montagne_ancien"):
            f, c = max(f, 0.75 if b.type in ("grange", "grange_plaine") else 0.5), max(c, 0.8)
        elif b.type in ("immeuble", "public", "ecole") or b.insee == "66136":
            f, c = f * 0.5, c * 0.5
        k = {"pierre": 1.0 if com else 1.3, "meuliere": 1.0 if com else 1.3, "beton": 0.25, "agglo": 0.0}.get(m, 1.0)
        nu = x[0] < (min(0.5, f * k) if b.type == "montagne_ancien" and vue is None else f * k)
        return nom if nu else tire(("enduit", "rustique")), nom if nu or x[1] < min(0.9, c * k) else "rustique"
    if b.type == "abri":
        return "bois", "bois"
    if m == "bois" and b.type in ("villa", "pavillon", "contemporain", "chalet", "montagne_enduit", "annexe"):
        return "bois", "bois"
    if b.type == "montagne_enduit":
        p = tire(("enduit", "rustique", "pierre") if m in ("pierre", "meuliere") else ("enduit", "rustique"))
        return p, p
    if b.type in ("hangar", "commerce") and b.p.get("nature") != "Industriel, agricole ou commercial" and not getattr(b, "mags", None):
        return "enduit", "enduit"                                # la BD TOPO n'y voit pas un bâtiment d'activité : pas de tôle
    vieux = getattr(b, "cave", False) or b.densite >= 14 and ((R.annee if R else None) or annee(b.p) or 0) < 1975       # au coeur d'un bourg, une grande remise ou un garage sans date récente est maçonné
    if vieux and b.type in ("hangar", "agricole", "commerce") and not getattr(b, "mags", None):
        return "enduit", "enduit"
    p = tire(("enduit", "rustique", "beton", "bardage") if b.type != "annexe" else ("enduit", "rustique"))
    if b.type in ("eglise", "fort"):
        p = PIERRES[b.pays][0]
    return p, p


def teinte_mur(b, mur, col):
    """Teinte d'un mur : celle de l'enduit, ou celle de la pierre du pays, à peine nuancée d'une maison à l'autre."""
    if mur in ("pierre", "cayrou"):
        return 0.12 * col + 0.88 * np.array(PIERRES[b.pays][1]) * (0.86 + 0.26 * (b.graine % 89) / 88)
    return 0.18 * col + 0.82 * np.array([0.70, 0.49, 0.37]) if mur == "brique" else np.array([0.60, 0.47, 0.34]) * (0.8 + 0.4 * col.mean()) if mur == "bois" and b.type != "abri" else col


def patine(col, r, vive=False):
    """Teinte d'un mur au soleil depuis des années : pigments passés, blanc jamais pur, un peu plus clair ou plus sombre d'une maison à l'autre."""
    h, s, v = colorsys.rgb_to_hsv(*np.clip(col, 0, 1))
    s = min(s * (0.86 if vive else 0.72), 0.52 if vive else 0.40) * r.uniform(0.86, 1.12)
    v = min(v, 0.91) * r.uniform(0.86, 1.0)
    return np.array(colorsys.hsv_to_rgb((h + r.uniform(-0.008, 0.008)) % 1, max(s, 0.045), v))


def habille(ctx, b):
    """Complète le bâtiment : matières, couleurs, menuiseries, étages."""
    r = b.r
    t = S["types"].get(b.type) or S["types"]["hangar"]
    com = S["communes"].get(b.insee or "", {}) if b.type in ("ville_ancien", "montagne_ancien") else {}
    b.mur, b.mur2 = matiere_mur(b, t, com.get("matieres"), r, batiments_couleurs.part_pierre(b, ctx))
    b.mur, b.mur2 = batiments_couleurs.matiere(b, ctx, PIERRES[b.pays][0])        # ce que la photo de rue montre
    pal = com.get("facades") or t["facades"]
    b.col = hexa(pal[r.integers(len(pal))])
    mon = S["monuments"].get(b.insee or "") if b.type in ("fort", "eglise") else None
    if mon:
        mon = mon.get("eglise", mon) if b.type == "eglise" else mon
        b.mur, b.col = mon["matiere"], hexa(mon["teintes"][b.graine % len(mon["teintes"])])
    seul = S["particuliers"].get(b.p.get("cleabs"))
    if seul:
        b.mur, b.col, b.pas, b.facades = seul["matiere"], hexa(seul["teinte"]), seul.get("pas"), seul.get("facades")
    if mon or seul:
        b.mur2, b.col = b.mur, np.clip(b.col * r.uniform(0.93, 1.02), 0, 1)
        b.col2 = b.col
    else:
        vieilli = lambda mur: np.clip(teinte_mur(b, mur, base) * f, 0, 1) if b.type in BARDES or mur in ("pierre", "cayrou", "brique", "bois") else patine(base, r, b.insee in VIVES)
        base, f = b.col, r.uniform(0.92, 1.04)
        b.col = vieilli(b.mur)
        b.col2 = b.col if b.mur2 == b.mur else vieilli(b.mur2)
        if b.mur2 == "rustique" and b.mur != "rustique":         # arrière au crépi plus gris et plus terne que la façade
            b.col2 = 0.6 * b.col2 + 0.4 * np.array([0.78, 0.72, 0.63])
    b.machicoulis = S["machicoulis"].get(b.p.get("cleabs"), 0)
    vol = seul and seul.get("volets") or com.get("volets") or t["volets"]
    b.volets = S["volets"][vol[r.integers(len(vol))]]
    vrai = None if mon or seul else batiments_couleurs.couleur(b, ctx)      # teinte relevée sur les photos de rue, ou tirée des fréquences du territoire
    if vrai and vrai.mur is not None:
        b.col, b.col2, b.menuiserie = vrai.mur, vrai.arriere, S["volets"][vrai.menuiseries]
        b.volets = S["volets"][vrai.volets] if vrai.volets else b.menuiserie
    batiments_couverture.habille(ctx, b)
    n = int(b.p.get("nombre_d_etages") or 0)
    haut = 3.15 if b.type in ("ville_ancien", "immeuble") and b.epoque == "ancien" else 3.3 if b.type == "public" else 2.8
    if not (n and 2.25 <= b.haut / n <= 4.1):                    # étages déclarés incohérents avec la hauteur mesurée
        n = max(1, int(round(b.haut / haut)))
    if b.type in ("hangar", "commerce", "agricole", "serre", "eglise", "fort"):
        n = 1
    elif b.type == "public" and b.public == "salle" and b.haut < 10:             # gymnase, salle des fêtes : un grand volume, des fenêtres hautes
        n = 1 if b.haut < 4.6 else 2
    b.niv = seul and seul.get("niveaux") or n
    b.socle = bool(b.type in ("ville_ancien", "mas", "ecole", "public", "immeuble", "montagne_enduit") and b.mur in ("enduit", "rustique") and r.random() < 0.5)
    if vrai and vrai.soubassement is not None and b.mur in ("enduit", "rustique"):
        b.socle = vrai.soubassement
    b.cadres = b.machicoulis > 0 or bool(b.type in ("ville_ancien", "montagne_ancien", "mas", "ecole", "montagne_enduit") and r.random() < 0.45) or b.type == "public" and b.epoque == "ancien"
    if getattr(b, "mags", None) and b.type == "commerce":
        from batiments_magasins import habille as magasin
        magasin(b)
        b.mur2, b.col2 = b.mur, b.col                            # un magasin est du même bardage sur ses quatre côtés : sans cela, pignons et arrière gardaient la matière tirée pour un commerce ordinaire


def voisinage(L, P):
    """Ce que les diagnostics disent des bâtiments de même époque et de même sorte à moins de 90 m : (oui, connus) pour le balcon et pour les volets roulants. Un immeuble de plus n'est compté
    que s'il est d'un autre ensemble, et un immeuble sans balcon déclaré ne pèse que selon le nombre de ses diagnostics.
    Les maisons d'un lotissement se ressemblent : c'est la meilleure indication quand un bâtiment n'a pas de diagnostic."""
    sorte = lambda b: (b.epoque, b.type in ("immeuble", "hlm"))
    G = {}
    for i, b in enumerate(L):
        b.v_balcon = b.v_roulants = (0, 0)
        if b.reel and (b.reel.balcon is not None or b.reel.volets or b.reel.sans_balcon and b.reel.principal):
            G.setdefault(sorte(b), []).append(i)
    arbres = {k: cKDTree(P[v]) for k, v in G.items()}
    for i, b in enumerate(L):
        k = sorte(b)
        if k in arbres and b.g.area > 35:
            V = [L[G[k][j]].reel for j in arbres[k].query_ball_point(P[i], 90) if G[k][j] != i]
            doute = [1 - muets(r.sans_balcon) for r in V if r.sans_balcon and r.principal]
            bal, vol = [r.balcon for r in V if r.balcon is not None], [r.volets for r in V if r.volets in ("battants", "roulants")]
            b.v_balcon, b.v_roulants = (sum(bal), len(bal) + sum(doute)), (vol.count("roulants"), len(vol))


def prepare(ctx, L, lab):
    """Attributs communs à tous les bâtiments, puis style de chacun."""
    for b in L:
        b.commerces, b.ecole, b.mairie = [], False, False
        b.r = ctx.alea(b.x, b.y)
        b.graine = int(b.r.integers(1 << 30))
        b.alt = b.sol
        b.reel = ctx.reel(b.p)
        b.haut = hauteur(b)
    commerces(ctx, L)
    from batiments_magasins import charge
    charge(ctx, L, lab)
    ecoles(ctx, L)
    publics(ctx, L)
    batiments_couverture.sans_photo(L)
    communes(ctx, L)
    dependances(L)
    P = np.array([[b.x, b.y] for b in L]).reshape(-1, 2)
    T = cKDTree(P)
    ans = {i: a for i, a in enumerate(b.reel.annee if b.reel else annee(b.p) for b in L) if a}
    voisins = T.query_ball_point(P, 45) if len(L) else []
    for i, b in enumerate(L):
        b.densite = sum(L[k].g.area > 40 for k in voisins[i])
        b.pays = pays(ctx, b)
        b.epoque = epoque(b, ans.get(i), [ans[k] for k in voisins[i] if k in ans and L[k].g.area > 40])          # pose aussi b.annee
        b.epoque = S["particuliers"].get(b.p.get("cleabs"), {}).get("epoque") or b.epoque
        b.type = "public" if b.public and not rempart(b) and not getattr(b, "dependance", False) and not getattr(b, "mags", None) else vrai_type(b, genre(b, b.alt))
        habille(ctx, b)
    batiments_couleurs.annexes(ctx, L)
    voisinage(L, P)
