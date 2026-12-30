"""Lieux d'accueil possibles et campings. Usage : python accueil.py <sources> <donnees>
Salles : gymnases et salles polyvalentes couverts de 400 m² et plus (Data ES). Une salle n'est un lieu d'accueil que si la mairie le dit : statut « supposé ».
Places théoriques : surface divisée par 5,5 puis par 4,5 m² par personne (repère du HCR pour un abri par temps froid).
Campings : contours de la BD TOPO ; les emplacements de la commune (Insee) sont partagés selon la surface des contours : statut « estimé ».
Moins de 200 m² (carré de 5 m) : la BD TOPO ne connaît que la position. Ni contour ni surface ; pour le partage, ce camping compte comme un camping moyen de sa commune."""
import gzip
import json
import re
import sys

from pyproj import Transformer
from shapely import make_valid
from shapely.geometry import shape

S, D = sys.argv[1:]
T = Transformer.from_crs(4326, 2154, always_xy=True).transform
M = json.load(open(f"{S}/sources.json"))
COM = {c[1]: k for k, c in enumerate(json.load(open(f"{D}/index.json"))["communes"])}
# jamais ouvert au public, quoi que dise le fichier
FERME = re.compile(r"p[ée]nitenc|centre de secours", re.I)
PETITS = {"De", "Du", "Des", "La", "Le", "Les", "Et", "Aux", "Au", "En"}
ACCENTS = {"College": "Collège", "Lycee": "Lycée", "Fetes": "Fêtes", "Prive": "Privé", "Departementale": "Départementale", "Cote": "Côte", "Congres": "Congrès", "Motricite": "Motricité", "Interieur": "Intérieur", "Termanal": "Terminal", "Mutisports": "Multisports", "Activites": "Activités", "Multiactivites": "Multiactivités",
           "Multifonctionelle": "Multifonctionnelle", "Francois": "François", "Andre": "André", "Jose": "José", "Irenee": "Irénée", "Jaures": "Jaurès", "Mendes": "Mendès", "Chateau": "Château", "Fouche": "Fouché", "Entrainement": "Entraînement", "Exupery": "Exupéry"}
SIGLES = {"Cfa": "CFA", "Btp": "BTP", "Creps": "CREPS", "Legta": "LEGTA", "Ii": "II"}


def propre(t):
    """« GYMNASE DE LA PLAGE » devient « Gymnase de la Plage » ; un mot déjà en minuscules n'est pas touché."""
    t = re.sub(r"\s+-\s*|\s*-\s+", " - ", " ".join((t or "").replace('"', "").split()))
    m = [SIGLES.get(w, w) for w in re.sub(r"[^\W\d_]{2,}", lambda k: k.group().capitalize() if k.group().isupper() else k.group(), t).split(" ")]
    t = " ".join(w.lower() if k and w in PETITS else w for k, w in enumerate(m))
    t = re.sub(r"[^\W\d_]+", lambda k: ACCENTS.get(k.group(), k.group()), t)
    t = re.sub(r"(?<=[\w ])\b([DL])'(?=\w)", lambda k: k.group(1).lower() + "'", t)
    return t[:1].upper() + t[1:]


salles, ecartes = [], []
for q in json.load(open(f"{S}/data_es_66.json")):
    s = q["equip_surf"] or 0
    if s < 400 or q["equip_nature"] != "Intérieur":
        continue
    lieu, piece = propre(q["inst_nom"]), propre(q["equip_nom"])
    if FERME.search(q["inst_nom"]):
        ecartes.append(lieu)
        continue
    x, y = T(q["equip_coordonnees"]["lon"], q["equip_coordonnees"]["lat"])
    simple = {w for w in re.findall(r"\w+", piece.lower()) if len(w) > 2} <= {w for w in re.findall(r"\w+", lieu.lower())}
    e = {"nom": lieu if simple else f"{lieu} ({piece.lower() if piece.lower() in ('gymnase', 'salle multisports', 'salle polyvalente', 'salle des fêtes', 'halle des sports') else piece})", "genre": "gymnase" if "gymnase" in q["equip_type_name"] else "salle",
         "commune": COM[q["new_code"]], "x": round(x), "y": round(y), "m2": round(s)}
    if s > 3000:  # plus grand que trois terrains de handball : faute de saisie probable, aucune place annoncée
        e["m2_a_verifier"] = 1
    else:
        e["places"] = [int(s / 5.5), int(s / 4.5)]
    salles.append(e)
salles.sort(key=lambda e: (e["commune"], e["nom"]))
print(len(salles), "salles,", sum(e["m2"] for e in salles if "places" in e), "m²,", [sum(e["places"][k] for e in salles if "places" in e) for k in (0, 1)], "places ; écartées :", ecartes, "; surface à vérifier :", [e["nom"] for e in salles if "places" not in e])

I = {k[3:]: v for k, v in json.load(open(f"{S}/insee_campings_66.json")).items() if k.startswith("COM")}
C, POINT = {}, 200  # m² : en dessous, un point et non un contour
for f in json.load(gzip.open(f"{S}/bdtopo_campings_casernes.geojson.gz"))["features"]:
    p = f["properties"]
    if p["nature"] == "Camping" and p.get("etat_de_l_objet") == "En service" and p.get("insee_commune") in COM:
        g = make_valid(shape(f["geometry"]))
        C.setdefault(p["insee_commune"], []).append((p.get("toponyme") or "", g, p["cleabs"]))
campings, sans_contour = [], []
for i, v in I.items():
    if i not in C:
        sans_contour.append({"commune": COM[i], "campings": v["UNIT_LOC__T"], "emplacements": v["PLACE__T"]})
for i, L in C.items():
    vrais, v = [g.area for _, g, _ in L if g.area >= POINT], I.get(i)
    moyen = sum(vrais) / len(vrais) if vrais else 1
    tot = sum(vrais) + moyen * (len(L) - len(vrais))
    for nom, g, _ in L:
        c, point = g.representative_point(), g.area < POINT
        e = {"nom": propre(nom) or "Camping sans nom", "commune": COM[i], "x": round(c.x), "y": round(c.y)}
        if point:
            e["position_seule"] = 1
        else:
            q = g.simplify(3)
            P = max(getattr(q, "geoms", [q]), key=lambda a: a.area)
            e |= {"m2": round(g.area), "contour": [round(w) for a in list(P.exterior.coords)[:-1] for w in a[:2]]}
        if v:
            e["emplacements"] = round(v["PLACE__T"] * (moyen if point else g.area) / tot)
        campings.append(e)
campings.sort(key=lambda e: (e["commune"], e["nom"]))
print(len(campings), "campings, dont", sum("position_seule" in e for e in campings), "connus par leur seule position,", sum(e.get("emplacements", 0) for e in campings), "emplacements placés sur", sum(v["PLACE__T"] for v in I.values()), "; communes sans contour :", len(sans_contour), "; sans emplacement connu :", sum("emplacements" not in e for e in campings))
json.dump({
    "salles": {"statut": "supposé", "date": M["data_es_66.json"]["date_des_donnees"], "source": "Ministère des Sports, Data ES", "licence": "Licence Ouverte 2.0", "m2_par_personne": [5.5, 4.5], "a_dire": "Places théoriques. Aucune de ces salles n'est un lieu d'accueil tant que la mairie ne l'a pas confirmé.", "liste": salles},
    "campings": {"statut": "estimé", "date": M["insee_campings_66.json"]["date_des_donnees"], "source": "IGN, BD TOPO (contours) ; Insee, capacité 2026 (emplacements de la commune, partagés selon la surface)", "licence": "Licence Ouverte 2.0", "liste": campings, "sans_contour": sans_contour},
}, open(f"{D}/accueil.json", "w"), ensure_ascii=False, separators=(",", ":"))
