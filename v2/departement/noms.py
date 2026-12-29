"""Noms de lieux du département pour la recherche du jeu et de Risques 66, prêts à lire : plus besoin d'interroger le géocodage pour un nom de plage, de sommet ou de quartier.
Usage : python v2/departement/noms.py <communs> <sortie>      écrit <sortie>/noms.json

{ "communes": [nom, ...], "genres": [nature, ...], "noms": [[nom, x, y, commune, genre], ...] } en Lambert 93, les plus importants d'abord.
Source : BD TOPO (IGN), celle de l'index « poi » de la Géoplateforme."""
import json, os, sys
from collections import Counter
from pyproj import Transformer
from shapely import STRtree, points
from shapely.geometry import shape

COMMUNS, SORTIE = map(os.path.abspath, sys.argv[1:3])
COUCHES = ("noms_habites", "zone_d_activite_ou_d_interet", "detail_orographique", "plan_d_eau", "lieu_dit_non_habite", "aerodrome", "equipement_de_transport")
# équipements sans intérêt pour se rendre quelque part
SANS = {"Borne frontière", "Station de pompage", "Station d'épuration", "Borne", "Service dédié aux véhicules", "Carrefour", "Bloc rocheux isolé", "Arbre", "Parking", "Divers industriel", "Usine", "Centrale électrique"}
L93 = Transformer.from_crs(4326, 2154, always_xy=True)


def entites(nom):
    f = os.path.join(COMMUNS, nom + ".geojson")
    return json.load(open(f))["features"] if os.path.exists(f) else []


def lambert(x, y):
    """Les couches sont soit en degrés, soit déjà en Lambert 93."""
    return L93.transform(x, y) if abs(x) < 180 else (x, y)


C = [(f["properties"].get("nom_officiel") or f["properties"].get("nom"), shape(f["geometry"])) for f in entites("commune66")]
if not os.path.exists(os.path.join(COMMUNS, "noms_habites.geojson")):   # quartiers, hameaux, stations : seule couche que les blocs n'utilisent pas en entier
    os.environ["DONNEES"] = COMMUNS; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    import fetch
    B = [g.bounds for _, g in C]; b = [f(q[i] for q in B) for i, f in enumerate((min, min, max, max))]; b = [*lambert(b[0], b[1]), *lambert(b[2], b[3])]
    fetch.wfs("BDTOPO_V3:zone_d_habitation", cql="toponyme IS NOT NULL AND BBOX(geometrie,%d,%d,%d,%d,'EPSG:2154')" % tuple(b), name="noms_habites")
noms_c = sorted({n for n, _ in C}); arbre = STRtree([g for _, g in C])
vus, sortie, genres = set(), [], []
for couche in COUCHES:
    for f in entites(couche):
        p = f["properties"]; nom = (p.get("toponyme") or "").strip()
        if len(nom) < 3 or p.get("nature") in SANS or p.get("nature_detaillee") in SANS or p.get("etat_de_l_objet") not in (None, "En service"):
            continue
        q = shape(f["geometry"]).representative_point(); ici = arbre.query(points(q.x, q.y), predicate="within")
        if not len(ici):
            continue                                                 # hors du département
        commune = C[ici[0]][0]; cle = (nom.lower(), commune)
        if cle in vus:
            continue
        vus.add(cle); x, y = lambert(q.x, q.y); genre = p.get("nature") or couche
        if genre not in genres:
            genres.append(genre)
        sortie.append((int(p.get("importance") or 5), [nom, round(x), round(y), noms_c.index(commune), genres.index(genre)]))
sortie.sort(key=lambda t: t[0])
os.makedirs(SORTIE, exist_ok=True)
f = os.path.join(SORTIE, "noms.json")
json.dump({"communes": noms_c, "genres": genres, "noms": [n for _, n in sortie]}, open(f, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(sortie), "noms de lieux,", os.path.getsize(f) // 1024, "ko", Counter(genres[n[4]] for _, n in sortie).most_common(12))
if len(sortie) < 5000 or len(noms_c) != 226:
    sys.exit("noms.json incomplet : %d noms, %d communes" % (len(sortie), len(noms_c)))
