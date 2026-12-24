"""Style de chaque bâtiment d'après les données : usage, nature, époque, matériaux des fichiers fonciers, altitude, commune, photo, OpenStreetMap.
Les palettes sont dans styles/batiments.json."""
import colorsys, json, math, os
import numpy as np
from scipy.spatial import cKDTree
from contexte import RACINE, hexa

S = json.load(open(os.path.join(RACINE, "styles", "batiments.json"), encoding="utf-8"))

# matériaux de mur (3 bits de sty) et de toit : même ordre que dans v2/jeu/src/rendu/batiments.js
MUR = dict(enduit=0, rustique=1, pierre=2, cayrou=3, brique=4, bardage=5, beton=6, bois=7)
TOIT = dict(canal=0, mecanique=1, ardoise=2, lauze=3, bac=4, gravier=5, verre=6, dalle=7)

COMMERCES = {"restaurant", "bar", "cafe", "pub", "fast_food", "pharmacy", "bank", "ice_cream", "post_office", "cinema", "nightclub", "driving_school", "veterinary", "doctors", "dentist", "clinic", "bureau_de_change"}
BARDES = ("hangar", "commerce", "agricole", "serre", "abri")
VIVES = ("66053", "66016", "66148", "66048")                   # Côte Vermeille : façades de couleur franche
ECOLES = {"school", "kindergarten", "college", "university", "music_school"}


def annee(p):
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


def couleurs_photo(ctx, L, lab):
    """Couleur moyenne du toit de chaque bâtiment sur la photo aérienne (0..1)."""
    from scipy import ndimage as ndi
    l1 = lab[::2, ::2]
    ix = np.arange(1, len(L) + 1)
    n = np.maximum(ndi.sum(l1 > 0, l1, ix), 1)
    C = np.stack([ndi.sum(ctx.photo[..., k].astype(np.float32), l1, ix) / n / 255 for k in range(3)], 1)
    for b, c, k in zip(L, C, n):
        b.photo = c if k > 3 else ctx.teinte(b.x, b.y, 1)


def communes(ctx, L):
    import shapely
    P = [(g, str(p.get("code_insee"))) for g, p in ctx.couche("commune")]
    for b in L:
        b.insee = next((c for g, c in P if g.contains(shapely.Point(b.x, b.y))), None)


def epoque(b, ans, proches):
    """ancien (avant 1949), moderne (1949-1989), recent (depuis 1990), contemporain (depuis 2012). Sans date : d'après les voisins et la mitoyenneté."""
    a = annee(b.p) or (int(np.median([ans[k] for k in proches])) if len(proches) >= 2 else None)
    if a is None:
        a = 1900 if b.mitoyen > 0.35 and b.g.area < 300 else 1975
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
    if u == "Indifférencié" and a > 200 and annee(p) is None and S["monuments"].get(b.insee or "", {}).get("remparts"):
        if b.h > 7 or b.g.length ** 2 / a > 60:                  # courtine : longue et étroite, même basse
            return "fort"
    if n == "Serre":
        return "serre"
    if getattr(b, "mags", None):                                 # magasin de l'inventaire départemental, ou son annexe
        return "commerce"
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


def matiere_mur(b, t, r):
    """Matériau des murs : fichiers fonciers si le mur est de ceux qu'on laisse apparents, sinon tirage selon le type."""
    m = str(b.p.get("materiaux_des_murs") or "")[:1]
    if m == "1" and b.type in ("ville_ancien", "mas", "montagne_ancien", "grange", "grange_plaine") and r.random() < 0.45:
        return "pierre" if b.alt > 600 or r.random() < 0.4 else "cayrou"
    if m == "6" and b.type not in ("ville_ancien", "immeuble", "hlm"):
        return "bois"
    noms, poids = zip(*t["matieres"])
    return noms[int(r.choice(len(noms), p=np.array(poids) / sum(poids)))]


def matiere_toit(b):
    """Couverture : fichiers fonciers, puis couleur vue sur la photo et altitude."""
    c = b.photo
    rouge = c[0] / max(c[2], 0.05)
    m = str(b.p.get("materiaux_de_la_toiture") or "")[:1]
    if b.type == "serre":
        return "verre"
    if b.plat:
        return "dalle" if b.type in ("ville_ancien", "fort", "eglise") else "gravier"
    if b.type in ("hangar", "commerce", "agricole"):
        return "mecanique" if rouge > 1.45 and b.g.area < 900 else "bac"
    if b.alt > 850 and rouge < 1.28 or m == "2":
        return "lauze" if b.type in ("grange", "montagne_ancien", "eglise", "fort") else "ardoise"
    if m == "3" and rouge < 1.25:
        return "bac"
    if rouge < 1.08 and m != "1" and b.type in ("annexe", "abri", "contemporain"):
        return "bac"
    if b.type in ("villa", "pavillon", "contemporain", "chalet", "montagne_enduit", "annexe", "abri", "ecole") and b.annee > 1960:
        return "mecanique" if (b.graine % 100) < (45 if b.annee < 1990 else 65) else "canal"
    return "canal"


def couleur_toit(b, r):
    """Teinte de la couverture : la photo donne la nuance, une couleur de référence évite les toits noirs d'ombre ou blancs de soleil."""
    ref = dict(canal=[0.63, 0.46, 0.33], mecanique=[0.62, 0.42, 0.30], ardoise=[0.36, 0.38, 0.42], lauze=[0.50, 0.48, 0.45], bac=[0.62, 0.65, 0.67],
               gravier=[0.70, 0.69, 0.66], verre=[0.80, 0.88, 0.88], dalle=[0.72, 0.62, 0.53])[b.toit]
    c, ref = np.clip(b.photo, 0.04, 1), np.array(ref)
    cible = 0.5 * ref.mean() + 0.5 * min(0.8, max(0.28, float(c.mean())))
    c = c / c.mean() * cible
    k = 0.5 if b.toit in ("canal", "mecanique") else 0.25             # tôles et graviers restent gris : la photo les voit souvent rosés
    return np.clip((c * k + ref / ref.mean() * cible * (1 - k)) * r.uniform(0.86, 1.06), 0.05, 0.98)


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
    b.mur = matiere_mur(b, {**t, **({"matieres": com["matieres"]} if "matieres" in com else {})}, r)
    pal = com.get("facades") or t["facades"]
    b.col = hexa(pal[r.integers(len(pal))])
    mon = S["monuments"].get(b.insee or "") if b.type in ("fort", "eglise") else None
    if mon:
        mon = mon.get("eglise", mon) if b.type == "eglise" else mon
        b.mur, b.col = mon["matiere"], hexa(mon["teintes"][b.graine % len(mon["teintes"])])
    seul = S["particuliers"].get(b.p.get("cleabs"))
    if seul:
        b.mur, b.col = seul["matiere"], hexa(seul["teinte"])
    if b.mur in ("pierre", "cayrou", "brique") and not mon:      # la teinte d'enduit deviendrait criarde sur un mur apparent
        b.col = 0.18 * b.col + 0.82 * np.array([0.71, 0.64, 0.53] if b.mur != "brique" else [0.70, 0.49, 0.37])
    b.col = np.clip(b.col * r.uniform(0.93, 1.02), 0, 1) if b.type in BARDES or mon or seul else patine(b.col, r, b.insee in VIVES)
    b.machicoulis = S["machicoulis"].get(b.p.get("cleabs"), 0)
    vol = com.get("volets") or t["volets"]
    b.volets = S["volets"][vol[r.integers(len(vol))]]
    b.toit = matiere_toit(b)
    b.coltoit = couleur_toit(b, r)
    n = int(b.p.get("nombre_d_etages") or 0)
    haut = 3.15 if b.type in ("ville_ancien", "immeuble") and b.epoque == "ancien" else 2.8
    if not (n and 2.25 <= b.h / n <= 4.1):                       # étages déclarés incohérents avec la hauteur mesurée
        n = max(1, int(round(b.h / haut)))
    if b.type in ("hangar", "commerce", "agricole", "serre", "eglise", "fort"):
        n = 1
    b.niv = n
    b.socle = bool(b.type in ("ville_ancien", "mas", "ecole", "immeuble", "montagne_enduit") and b.mur in ("enduit", "rustique") and r.random() < 0.5)
    b.cadres = b.machicoulis > 0 or bool(b.type in ("ville_ancien", "montagne_ancien", "mas", "ecole", "montagne_enduit") and r.random() < 0.45)
    if getattr(b, "mags", None) and b.type == "commerce":
        from batiments_magasins import habille as magasin
        magasin(b)


def prepare(ctx, L, lab):
    """Attributs communs à tous les bâtiments, puis style de chacun."""
    for b in L:
        b.commerces, b.ecole, b.mairie = [], False, False
        b.r = ctx.alea(b.x, b.y)
        b.graine = int(b.r.integers(1 << 30))
        b.alt = b.sol
    commerces(ctx, L)
    from batiments_magasins import charge
    charge(ctx, L, lab)
    ecoles(ctx, L)
    couleurs_photo(ctx, L, lab)
    communes(ctx, L)
    dependances(L)
    P = np.array([[b.x, b.y] for b in L]).reshape(-1, 2)
    T = cKDTree(P)
    ans = {i: a for i, a in enumerate(annee(b.p) for b in L) if a}
    voisins = T.query_ball_point(P, 45) if len(L) else []
    for i, b in enumerate(L):
        b.densite = sum(L[k].g.area > 40 for k in voisins[i])
        b.epoque = epoque(b, ans, [k for k in voisins[i] if k in ans and L[k].g.area > 40])
        b.type = genre(b, b.alt)
        habille(ctx, b)
