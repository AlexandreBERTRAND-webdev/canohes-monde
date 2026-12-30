"""Les 41 centres d'incendie et de secours : nom et position, rien d'autre (CDC-49). Usage : python secours.py <sources> <donnees>
La LISTE est celle du SDIS 66. Ses points sont posés à l'adresse la plus proche, parfois à un kilomètre du bâtiment : la POSITION est celle du bâtiment dans la BD TOPO de l'IGN.
Contrôle du 30/12/2026 sur photo aérienne des 16 centres où les deux s'écartent de plus de 120 m : le bâtiment de l'IGN est le bon partout.
Jamais ici : effectif, garde, téléphone, nom de personne, centre d'appels, engins."""
import gzip
import json
import sys

from pyproj import Transformer
from shapely.geometry import Point, shape

S, D = sys.argv[1:]
NOMS = {"Agly": "Agly (Estagel)", "Argeles": "Argelès-sur-Mer", "Banyuls sur Mer": "Banyuls-sur-Mer", "Canet": "Canet-en-Roussillon", "Capcir": "Capcir", "Caudies": "Caudiès-de-Fenouillèdes", "Cerdagne": "Basse Cerdagne",
        "Ceret": "Céret", "Côte Vermeille": "Côte Vermeille (Port-Vendres)", "Ille sur Tet": "Ille-sur-Têt", "Le Barcares": "Le Barcarès", "Les ASPRES": "Les Aspres", "Palau": "Palau-del-Vidre", "Porte": "Porté-Puymorens",
        "Prats de Mollo": "Prats-de-Mollo-la-Preste", "Riberal": "Ribéral", "Saint Cyprien": "Saint-Cyprien", "Saint Laurent de Cerdans": "Saint-Laurent-de-Cerdans", "Saint Paul": "Saint-Paul-de-Fenouillet",
        "Salses": "Salses-le-Château", "Vallespir": "Vallespir (Arles-sur-Tech)", "Vernet": "Vernet-les-Bains"}
# Centres reconstruits ailleurs : l'IGN garde l'ancien bâtiment et le nouveau, on prend le nouveau.
BATIMENT = {"Côte Vermeille": "SURFACTI0000002480740981", "Vallespir": "SURFACTI0000002479173122"}
# Absent de la BD TOPO : position lue sur la photo aérienne de l'IGN, à 135 m du point du SDIS.
PHOTO = {"Banyuls sur Mer": (3.11722, 42.4766)}

T = Transformer.from_crs(4326, 2154, always_xy=True).transform
G = {}
for f in json.load(gzip.open(f"{S}/bdtopo_campings_casernes.geojson.gz"))["features"]:
    p = f["properties"]
    if p["nature"] == "Caserne de pompiers" and p.get("etat_de_l_objet") == "En service":
        G[p["cleabs"]] = shape(f["geometry"])
L, pris = [], set()
for q in json.load(open(f"{S}/sdis66_centres.json")):
    court = q["titre"][4:]
    p = Point(T(q["lon"], q["lat"]))
    if court in PHOTO:
        c, d = Point(T(*PHOTO[court])), 0
    else:
        k = BATIMENT.get(court) or min(G, key=lambda k: G[k].distance(p))
        c, d = G[k].centroid, G[k].distance(p)
        assert k not in pris, f"deux centres dans le même bâtiment : {court}"
        pris.add(k)
    # au-delà, le bâtiment de l'IGN n'est plus celui de ce centre
    assert c.distance(p) < (2100 if court in BATIMENT else 1200), (court, round(c.distance(p)))
    L.append({"nom": NOMS.get(court, court), "x": round(c.x), "y": round(c.y)})
    print(f'{L[-1]["nom"]:32} écart au point du SDIS : {round(c.distance(p))} m')
assert len(L) == 41, len(L)
M = json.load(open(f"{S}/sources.json"))
json.dump({"titre": "Centres d'incendie et de secours", "statut": "officiel", "date": M["sdis66_centres.json"]["copie_le"], "source": "SDIS 66 (liste des centres) ; IGN, BD TOPO (position du bâtiment)", "licence": "Licence Ouverte 2.0 pour les positions",
           "centres": sorted(L, key=lambda q: q["nom"])}, open(f"{D}/secours.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(len(L), "centres")
