"""Mesure : défauts de façade qu'un œil relève, jugés sans se fier aux étiquettes du générateur (face, public) : seulement ce qui est dessiné, la BD TOPO et les fichiers.
Usage : python v2/essais/mesures/defauts_facades.py <communs> <dossier des couches geo_<bloc>> <relevé murs_<bloc>.csv> ...  (--liste : chaque cas avec ses coordonnées)
  tole     bâtiments d'au moins 2 logements dessinés en hangar, commerce ou bardage ; et, à part, ceux d'au moins 5 logements et 6,5 m
  publics  bâtiments dans une zone publique de la BD TOPO (mairie, gendarmerie, école, poste...) dessinés en hangar, commerce ou bardage
  rue      maisons qui touchent une vraie rue (axe à moins de 12 m, rien entre les deux) : murs sans rien, maisons sans aucune ouverture sur la rue
  balcons  part des immeubles d'habitation depuis 1949 qui ont un balcon ou une loggia, par nombre de logements ; diagnostics « oui » sans balcon, « non » avec ; balcons sans logement
  bouche   fenêtres dont le devant est bouché par un autre bâtiment de la BD TOPO à moins de 1,9 m, au moins aussi haut que le mur (un mur posé sur un toit plus bas se compte depuis le sol)"""
import collections, csv, json, os, sys
import numpy as np
import shapely
from shapely.geometry import shape

MAISONS = ("ville_ancien", "villa", "pavillon", "contemporain", "montagne_ancien", "montagne_enduit", "chalet", "mas")
TOLE = ("hangar", "commerce", "agricole", "serre")
ZONES = {"Mairie", "Poste", "Gendarmerie", "Police", "Caserne de pompiers", "Caserne", "Maison de retraite", "Etablissement hospitalier", "Hôpital", "Etablissement thermal", "Structure d'accueil pour personnes handicapées", "Musée", "Ecomusée",
         "Centre de documentation", "Office de tourisme", "Salle de spectacle ou conférence", "Salle de danse ou de jeux", "Complexe sportif couvert", "Piscine", "Divers public ou administratif", "Siège d'EPCI", "Palais de justice", "Sous-préfecture",
         "Autre service déconcentré de l'Etat", "Université", "Enseignement supérieur", "Enseignement primaire", "Collège", "Lycée", "Maison du parc", "Capitainerie", "Science", "Autre établissement d'enseignement"}
ROUTES = ("Route à 1 chaussée", "Route à 2 chaussées", "Rond-point", "Route empierrée", "Bretelle")
TRANCHES = ((3, 5), (6, 9), (10, 19), (20, 59), (60, 9999))
F = lambda r, k: float(r.get(k) or 0)


def couche(f):
    return [(shapely.force_2d(shape(q["geometry"])), q["properties"]) for q in json.load(open(f))["features"] if q["geometry"]]


def murs_sur_rue(L, bati, routes, portee=12):
    """Trois regards perpendiculaires par mur : au moins deux doivent toucher l'axe d'une rue avant tout bâtiment."""
    G, TB, TR = [g for g, _ in bati], shapely.STRtree([g for g, _ in bati]), shapely.STRtree([g for g, _ in routes])
    P, N, lg = np.array([[F(r, "x"), F(r, "y")] for r in L]), np.array([[F(r, "nx"), F(r, "ny")] for r in L]), np.array([F(r, "long") for r in L])
    T, vu = np.stack([-N[:, 1], N[:, 0]], 1), np.zeros(len(L), int)
    for q in (-0.3, 0, 0.3):
        a = P + T * (lg * q)[:, None] + N * 0.45
        ray = shapely.linestrings(np.stack([a, a + N * portee], 1))
        i, j = TR.query(ray, predicate="intersects")
        d = np.full(len(L), 99.0)
        if len(i):
            np.minimum.at(d, i, shapely.distance(shapely.points(a[i]), shapely.intersection(ray[i], np.array([routes[k][0] for k in j], object))))
        c = np.flatnonzero(d < 90)
        b, _ = TB.query(shapely.linestrings(np.stack([a[c], a[c] + N[c] * d[c][:, None]], 1)), predicate="intersects")
        ok = d < 90
        ok[c[b]] = False
        vu += ok
    return vu >= 2


def main():
    liste, A = "--liste" in sys.argv, [a for a in sys.argv[1:] if a != "--liste"]
    com, geo, fichiers = A[0], A[1], A[2:]
    zones = [(g, p) for g, p in couche(os.path.join(com, "zone_d_activite_ou_d_interet.geojson")) if p.get("nature") in ZONES and g.geom_type.endswith("Polygon")]
    TZ, C, cas = shapely.STRtree([g for g, _ in zones]), collections.Counter(), collections.defaultdict(list)
    for f in fichiers:
        bloc = os.path.basename(f)[5:-4]
        L, B = list(csv.DictReader(open(f))), {}
        for r in L:
            r["nu"] = F(r, "vraies") + F(r, "petites") + F(r, "porte") + F(r, "garage") == 0
            q = B.setdefault((r["cleabs"], r["aire"]), dict(r, P=[], mats=collections.Counter(), bal=0, murs=[]))
            q["P"].append((F(r, "x"), F(r, "y")))
            q["mats"][r.get("mur")] += F(r, "long")
            q["bal"] += F(r, "loggia") + F(r, "balcon")
            q["murs"].append(r)
        for q in B.values():
            p, log = shapely.MultiPoint(q["P"]).convex_hull.centroid, int(F(q, "logts"))
            ici = (bloc, round(p.x), round(p.y), q["type"], q["mats"].most_common(1)[0][0], f"{log} logts", f"{q['h']} m", f"{q['niv']} niv", f"{q['aire']} m2", q["usage"], q.get("nature"))
            tole = q["type"] in TOLE or q["mats"].most_common(1)[0][0] == "bardage"
            C["batiments"] += 1
            if tole and log >= 2:
                C["tole_2logts"] += 1
                if log >= 5 and F(q, "h") >= 6.5:
                    C["tole_5logts_haut"] += 1
                    C["tole_logements"] += log
                cas["tole"].append(ici)
            if F(q, "aire") >= 90:
                z = sorted({zones[k][1]["nature"] for k in TZ.query(p, predicate="intersects")})
                C["publics"] += bool(z)
                if z and tole:
                    C["publics_tole"] += 1
                    cas["publics"].append(ici + tuple(z))
            if q["epoque"] != "ancien" and q["type"] in ("immeuble", "hlm", "chalet", "villa", "pavillon", "contemporain") and int(q["niv"]) >= 3 or q["type"] in ("immeuble", "hlm"):
                if log >= 3 and q["epoque"] != "ancien":
                    t = next(f"{a}+" for a, b in TRANCHES if a <= log <= b)
                    C["imm", t] += 1
                    C["imm_balcon", t] += q["bal"] > 0
                if log == 0 and not int(F(q, "logts_groupe")):
                    C["imm_sans_logement"] += 1
                    if q["bal"]:
                        C["imm_sans_logement_balcon"] += 1
                        cas["balcon_sans_logement"].append(ici)
            if q.get("diag") and log >= 1:
                d = q["diag"][:3]
                C["diag", d] += 1
                C["diag_balcon", d] += q["bal"] > 0
                if d == "oui" and not q["bal"] and sum(F(r, "pfv_etage") + F(r, "baie_etage") for r in q["murs"]) == 0:
                    cas["diag_oui_sans_rien"].append(ici)
        d = os.path.join(geo, f"geo_{bloc}")
        if not os.path.isdir(d):
            continue
        bati = couche(os.path.join(d, "batiment.geojson"))
        vu = murs_sur_rue(L, bati, [(g, p) for g, p in couche(os.path.join(d, "troncon_de_route.geojson")) if str(p.get("position_par_rapport_au_sol")) == "0" and p.get("nature") in ROUTES])
        R = collections.defaultdict(list)
        for r, v in zip(L, vu):
            if v and r["type"] in MAISONS and F(r, "long") >= 4 and F(r, "haut") >= 2.3 and r["dessus"] == "0":
                R[r["cleabs"]].append(r)
        C["rue_murs"] += sum(map(len, R.values()))
        C["rue_murs_nus"] += sum(r["nu"] for q in R.values() for r in q)
        C["rue_maisons"] += len(R)
        for q in R.values():
            if all(r["nu"] for r in q):
                C["rue_maisons_nues"] += 1
                r = max(q, key=lambda r: F(r, "long"))
                cas["rue"].append((bloc, r["x"], r["y"], r["type"], r["face"], f"limite {r['limite']}", f"bouché {r['bouche']}", f"{r['long']} m", f"jour {r.get('jour')}", r.get("mur")))
        G, TB = [p for _, p in bati], shapely.STRtree([g for g, _ in bati])
        for r in L:
            n = F(r, "vraies") + F(r, "pfv_etage") + F(r, "baie_etage")
            if n and r["type"] not in ("annexe", "abri", "hangar"):
                P, N = np.array((F(r, "x"), F(r, "y"))), np.array((F(r, "nx"), F(r, "ny")))
                T, k = np.array((-N[1], N[0])), 0
                for u in (-0.3, 0, 0.3):
                    a = P + T * F(r, "long") * u
                    k += any(G[i].get("cleabs") != r["cleabs"] and float(G[i].get("hauteur") or 0) >= F(r, "haut") + (F(r, "bas") if r["dessus"] == "1" else 0) - 1 for i in TB.query(shapely.LineString([a + N * 0.35, a + N * 1.9]), predicate="intersects"))
                C["fenetres"] += n
                C["fenetres_bouchees"] += n * (k >= 2)
    P = lambda a, b: round(100 * C[a] / max(1, C[b]), 2)
    print(json.dumps(dict(batiments=C["batiments"], tole=dict(deux_logements=C["tole_2logts"], cinq_logements_hauts=C["tole_5logts_haut"], logements=C["tole_logements"]), publics=dict(batiments=C["publics"], en_tole=C["publics_tole"]),
                          rue=dict(murs=C["rue_murs"], nus_pct=P("rue_murs_nus", "rue_murs"), maisons=C["rue_maisons"], sans_ouverture_sur_rue_pct=P("rue_maisons_nues", "rue_maisons")),
                          balcons={f"{a}+": dict(immeubles=C["imm", f"{a}+"], avec_pct=round(100 * C["imm_balcon", f"{a}+"] / max(1, C["imm", f"{a}+"]))) for a, _ in TRANCHES},
                          sans_logement=dict(immeubles=C["imm_sans_logement"], avec_balcon=C["imm_sans_logement_balcon"]), diagnostics={d: dict(batiments=C["diag", d], avec_balcon_pct=round(100 * C["diag_balcon", d] / max(1, C["diag", d]))) for d in ("oui", "non")},
                          diag_oui_sans_rien=len(cas["diag_oui_sans_rien"]), fenetres=int(C["fenetres"]), bouchees_pct=P("fenetres_bouchees", "fenetres")), ensure_ascii=False, indent=1))
    if liste:
        for k, v in cas.items():
            print("==", k, len(v))
            for c in sorted(v, key=lambda c: (c[0], c[1])):
                print("  ", *c)


if __name__ == "__main__":
    main()
