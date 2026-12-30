"""Copie datée des sources ouvertes du lot « secours, accueil, routes », pour pouvoir tout refaire quand un site est fermé.
Usage : python sources.py <dossier> [georisques] [sdis] [accueil] [camping] [bdtopo] (rien = tout). Un manifeste (sources.json) garde l'adresse, la date, la licence et l'empreinte de chaque fichier.
Le dépôt est public : chaque fichier est réduit aux champs utiles AVANT d'être écrit. Ni nom de personne, ni téléphone, ni adresse électronique, ni commentaire libre.
Géorisques est fermé du 31/12/2026 au 03/01/2027 : la copie du 30/12/2026, trop lourde pour le dépôt, est dans l'artefact du calcul cité dans prepare/SOURCES.md."""
import csv
import datetime
import gzip
import hashlib
import io
import json
import os
import sys
import time
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

LO = "Licence Ouverte 2.0"
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36"}  # le site du SDIS répond 404 aux agents trop courts
BOITE = "42.3,1.7,42.95,3.25,urn:ogc:def:crs:EPSG::4326"
TRI = [f"ISO_HT_{a}" for a in ("01_01FOR", "01_02MOY", "01_04FAI", "03_01FOR", "03_02MOY", "03_03MCC", "03_04FAI")] + [f"ALEA_SYNT_{a}" for a in ("01_01FOR", "01_02MOY", "01_04FAI", "03_01FOR", "03_02MOY", "03_03MCC", "03_04FAI")] + ["LIMITETRI", "COMMUNE"]


def lit(url, essais=5):
    for k in range(essais):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300).read()
        except Exception as e:  # noqa: BLE001
            print("  nouvel essai", url[:90], e, file=sys.stderr)
            time.sleep(5 * 2**k)
    raise RuntimeError(url)


def ecrit(S, nom, objet, source, url, licence, date_donnees, note=""):
    t = json.dumps(objet, ensure_ascii=False, separators=(",", ":")).encode()
    f = os.path.join(S, nom)
    os.makedirs(os.path.dirname(f), exist_ok=True)
    b = gzip.compress(t, 9, mtime=0) if nom.endswith(".gz") else t
    open(f, "wb").write(b)
    m = os.path.join(S, "sources.json")
    M = json.load(open(m)) if os.path.exists(m) else {}
    M[nom] = {"source": source, "adresse": url, "licence": licence, "date_des_donnees": date_donnees, "copie_le": datetime.date.today().isoformat(), "octets": len(b), "sha256": hashlib.sha256(b).hexdigest(), **({"note": note} if note else {})}
    json.dump(dict(sorted(M.items())), open(m, "w"), ensure_ascii=False, indent=1)
    print(nom, round(len(b) / 1e3), "ko", flush=True)


def wfs(base, couche, n=1000, **q):
    r = []
    while True:
        p = dict(SERVICE="WFS", VERSION="2.0.0", REQUEST="GetFeature", TYPENAMES=couche, COUNT=n, STARTINDEX=len(r), **q)
        for k in range(6):  # page d'erreur en texte : on patiente
            try:
                f = json.loads(lit(base + "?" + urllib.parse.urlencode(p)))["features"]
                break
            except ValueError:
                time.sleep(5 * 2**k)
        else:
            raise RuntimeError(couche)
        r += f
        if len(f) < n:
            return r


def arrondi(c, d):
    if not c:  # contour vide dans la source
        return []
    return [q for q in (arrondi(x, d) for x in c) if q] if isinstance(c[0], (list, tuple)) else [round(v, d) for v in c[:2]]


def georisques(S):
    B = "https://www.georisques.gouv.fr/services"

    def couche(t):
        F = wfs(B, f"ms:{t}_FXX", n=500, BBOX=BOITE, OUTPUTFORMAT="application/json; subtype=geojson; charset=utf-8")
        return t, [{"type": "Feature", "properties": {k: v for k, v in f["properties"].items() if v not in (None, "")}, "geometry": {"type": f["geometry"]["type"], "coordinates": arrondi(f["geometry"]["coordinates"], 5)}} for f in F if f["geometry"] and f["geometry"]["coordinates"]]

    with ThreadPoolExecutor(3) as ex:
        for t, L in ex.map(couche, TRI):
            ecrit(S, f"georisques/{t}.geojson.gz", {"type": "FeatureCollection", "features": L}, "Géorisques, cartes des territoires à risque important d'inondation (rapportage 2020)", f"{B}?REQUEST=GetFeature&TYPENAMES=ms:{t}_FXX&BBOX={BOITE}", LO, "2020", f"{len(L)} objets, WGS 84, arrondi au mètre")


def sdis(S):
    u = "https://www.sdis66.fr/wp-json/wpgmza/v1/markers/"
    L = []
    for m in json.loads(lit(u)):  # les fiches portent des noms et des téléphones : seuls le titre et la position sont lus
        t = " ".join(m["title"].split())
        if t[:3] in ("CIS", "CSP"):  # ni la direction, ni le centre d'appels
            L.append({"titre": t, "lon": round(float(m["lng"]), 6), "lat": round(float(m["lat"]), 6)})
    ecrit(S, "sdis66_centres.json", sorted(L, key=lambda q: q["titre"]), "SDIS 66, carte des centres d'incendie et de secours", "https://www.sdis66.fr/nous-connaitre/carte-des-centres-dintervention-de-secours/", "non précisée : nom et position seulement, à confirmer auprès du SDIS 66", datetime.date.today().isoformat(), "titre et position seulement ; tous les autres champs sont écartés à la lecture")


def accueil(S):
    champs = "equip_numero,equip_maj_date,inst_nom,equip_nom,new_name,new_code,equip_type_name,equip_coordonnees,equip_nature,equip_surf,equip_prop_type"
    u = "https://equipements.sports.gouv.fr/api/explore/v2.1/catalog/datasets/data-es/exports/json?" + urllib.parse.urlencode({"where": "dep_code='66' and (equip_type_name like 'gymnase' or equip_type_name like 'polyvalentes')", "select": champs})
    L = json.loads(lit(u))
    ecrit(S, "data_es_66.json", sorted(L, key=lambda q: q["equip_numero"]), "Ministère des Sports, recensement des équipements sportifs (Data ES)", u, LO, max(q["equip_maj_date"] or "" for q in L), "gymnases et salles polyvalentes ; propriétaire réduit à sa catégorie, commentaires écartés")


def camping(S):
    u = "https://api.insee.fr/melodi/file/DS_TOUR_CAP/DS_TOUR_CAP_2026_CSV_FR"
    L = {}
    with zipfile.ZipFile(io.BytesIO(lit(u))) as Z:
        nom = next(n for n in Z.namelist() if n.endswith("_data.csv"))
        for q in csv.DictReader(io.TextIOWrapper(Z.open(nom), "utf-8-sig"), delimiter=";"):
            if q["GEO_OBJECT"] in ("COM", "DEP") and q["GEO"].startswith("66") and q["ACTIVITY"] == "I553" and q["UNIT_LOC_RANKING"] == "_T":
                L.setdefault(q["GEO_OBJECT"] + q["GEO"], {})[f'{q["TOUR_MEASURE"]}_{q["L_STAY"]}'] = round(float(q["OBS_VALUE"]))
    ecrit(S, "insee_campings_66.json", dict(sorted((k, v) for k, v in L.items() if any(v.values()))), "Insee, capacité des communes en hébergement touristique 2026", u, LO, "2026-01-01", "UNIT_LOC : campings ; PLACE : emplacements ; _T tous, SHORT de passage, LONG loués à l'année")


def bdtopo(S):
    u = "https://data.geopf.fr/wfs/ows"
    F = wfs(u, "BDTOPO_V3:zone_d_activite_ou_d_interet", OUTPUTFORMAT="application/json", SRSNAME="EPSG:2154", CQL_FILTER="nature IN ('Camping','Caserne de pompiers') AND BBOX(geometrie,590000,6130000,716000,6212000,'EPSG:2154')")
    garde = ("cleabs", "nature", "toponyme", "etat_de_l_objet", "insee_commune", "code_insee_du_departement", "date_modification")
    L = [{"type": "Feature", "properties": {k: f["properties"].get(k) for k in garde if f["properties"].get(k) and not (k == "toponyme" and f["properties"]["nature"] != "Camping")}, "geometry": {"type": f["geometry"]["type"], "coordinates": arrondi(f["geometry"]["coordinates"], 1)}} for f in F]
    ecrit(S, "bdtopo_campings_casernes.geojson.gz", {"type": "FeatureCollection", "features": L}, "IGN, BD TOPO, zones d'activité ou d'intérêt", u + " BDTOPO_V3:zone_d_activite_ou_d_interet", LO, max(q["properties"].get("date_modification", "") for q in L)[:10], "Lambert-93 ; pas de nom pour les casernes, certaines portent celui d'une personne")


if __name__ == "__main__":
    S, *quoi = sys.argv[1:]
    for f in (georisques, sdis, accueil, camping, bdtopo):
        if not quoi or f.__name__ in quoi:
            f(S)
