"""Panneaux de localisation et d'indication : cours d'eau, cols, points de repère, écoles, passages piétons, parkings, hôpitaux, points de vue,
frontière, limite du département, péages, autoroute, sites touristiques, chutes de pierres et animaux en montagne."""
import json, math, os
import numpy as np
import shapely
from shapely.geometry import LineString, shape
from signalisation_reseau import ecart, flux
from signalisation_regles import gamme, pose_sur

ICI = os.path.dirname(os.path.abspath(__file__))
NUM = lambda t: t.classee and t.nat in (0, 1)


def deux_sens(R, L, t, s, avant, plaques, g=None, **k):
    """Pose le même panneau pour les deux sens de marche, `avant` mètres avant le point (t, s)."""
    n = 0
    for sens in (1, -1):
        if t.permis(sens):
            m = R.recule(t, sens, s, avant) if avant else (t, sens, s)
            n += bool(m and pose_sur(L, R, m, plaques, g, **k))
    return n


def pose_tout(R, L, pts, communs, dep, dedans, dire):
    dire("points de repère", reperes(R, L, communs, dedans))
    dire("cours d'eau", rivieres(R, L, communs))
    dire("cols", cols(R, L, pts, communs))
    dire("écoles", ecoles(R, L, pts))
    dire("passages piétons", pietons(R, L, pts))
    dire("lieux utiles", services(R, L, pts))
    dire("limites", limites(R, L, dep))
    dire("autoroute", autoroute(R, L, communs))
    dire("montagne", montagne(R, L))
    dire("priorité", prioritaires(R, L))


def reperes(R, L, communs, dedans):
    """Bornes kilométriques : jaunes sur les départementales, rouges sur les nationales ; plaquettes PR sur l'autoroute."""
    n = 0
    for f in json.load(open(os.path.join(communs, "point_de_repere.geojson")))["features"]:
        p = f["properties"]
        num = str(p.get("numero") or "")
        if p.get("type_de_pr") not in ("PR", "PR0") or not num.isdigit():
            continue
        x, y = f["geometry"]["coordinates"][:2]
        if not dedans(x, y):
            continue
        q = R.proches(x, y, 15, lambda t: t.num == p["route"] and t.nat in (0, 1, 2))
        if not q:
            continue
        _, t, s = q[0]
        sens = t.sens or (1 if t.a < t.b else -1)
        if t.niv == 0:
            n += pose_sur(L, R, (t, sens, s), [["PR", p["route"], num]], 1, ecart_mini=60)
    return n


def rivieres(R, L, communs):
    """E32 au franchissement des cours d'eau qui ont un nom et une certaine taille, sur les routes numérotées."""
    seg, noms = [], []
    for f in flux(os.path.join(communs, "troncon_hydrographique.geojson")):
        p = f["properties"]
        nom = p.get("cpx_toponyme_de_cours_d_eau") or p.get("toponyme") or ""
        ordre = str(p.get("numero_d_ordre") or "0")
        if not nom or str(p.get("position_par_rapport_au_sol") or "0") not in ("0", "-1") or not (ordre.isdigit() and int(ordre) >= 3 or p.get("nature") == "Canal"):
            continue
        g = shape(f["geometry"])
        seg.append(shapely.force_2d(g))
        noms.append(nom.split("/")[0])
    if not seg:
        return 0
    A = shapely.STRtree(seg)
    n = 0
    for t in R.T:
        if not NUM(t) or t.imp > 4 or (t.niv <= 0 and t.L > 400 and t.urb):
            continue
        ln = LineString(t.P[:, :2])
        for i in A.query(ln, predicate="intersects"):
            q = ln.intersection(seg[i])
            if q.geom_type != "Point":
                continue
            n += deux_sens(R, L, t, ln.project(q), 22, [["E32", noms[i][0].upper() + noms[i][1:]]], ecart_mini=400)
    return n


def cols(R, L, pts, communs):
    """Panneau de sommet : nom du col et altitude, là où une route numérotée y passe."""
    C = [(x, y, t["name"], t.get("ele")) for x, y, t in pts if t.get("natural") == "saddle" and t.get("name")]
    for f in json.load(open(os.path.join(communs, "detail_orographique.geojson")))["features"]:
        p = f["properties"]
        if p["nature"] == "Col" and p.get("toponyme"):
            x, y = f["geometry"]["coordinates"][:2]
            C.append((x, y, p["toponyme"], None))
    n, faits = 0, []
    for x, y, nom, alt in C:
        q = R.proches(x, y, 90 if alt else 140, lambda t: NUM(t) and t.niv == 0)
        if not q or any(math.hypot(x - a, y - b) < 500 for a, b in faits):
            continue
        _, t, s = q[0]
        z = np.interp(s, t.S, t.P[:, 2])
        alt = "".join(c for c in str(alt or "").split(".")[0] if c.isdigit())
        alt = int(alt) if alt else int(round(z)) if np.isfinite(z) else 0
        if alt < 250 or np.isfinite(z) and abs(z - alt) > 25:
            continue
        faits.append((x, y))
        nom = nom.split(" (")[0].split(" ou ")[0]
        n += deux_sens(R, L, t, s, 4, [["COL", nom, f"alt. {alt} m"]], ecart_mini=300)
    return n


def ecoles(R, L, pts):
    n = 0
    for x, y, t in pts:
        if t.get("amenity") in ("school", "kindergarten"):
            q = R.proches(x, y, 90, lambda t: t.nat in (0, 1) and t.niv == 0 and t.urb and t.imp <= 5)
            if q:
                n += deux_sens(R, L, q[0][1], q[0][2], 55, [["A13a"]], 0, ecart_mini=220)
    return n


def pietons(R, L, pts):
    """C20a au droit des passages piétons des rues principales ; A13b en amont hors agglomération."""
    n = 0
    for x, y, t in pts:
        if t.get("highway") != "crossing" or t.get("crossing") in ("traffic_signals", "unmarked", "no"):
            continue
        q = R.proches(x, y, 6, lambda t: t.nat in (0, 1) and t.niv == 0 and t.imp <= 4)
        if not q:
            continue
        _, a, s = q[0]
        if a.urb:
            n += deux_sens(R, L, a, s, 2.8, [["C20a"]], 0, ecart_mini=130)
        else:
            n += deux_sens(R, L, a, s, 120, [["A13b"]], 1, ecart_mini=300)
    return n


def services(R, L, pts):
    """Parkings, hôpitaux, points de vue, arrêts de bus."""
    n = 0
    route = lambda t: t.nat in (0, 1) and t.niv == 0
    for x, y, t in pts:
        am, code, d, av, e = t.get("amenity"), None, 60, 6, 150
        if am == "parking" and t.get("access") not in ("private", "customers", "no") and (t.get("name") or (t.get("capacity") or "0").isdigit() and int(t.get("capacity") or 0) >= 25):
            code = "C1a"
        elif am == "hospital":
            code, d, av, e = "HOP", 300, 60, 500
        elif t.get("tourism") == "viewpoint":
            code, d, av, e = "CE21", 60, 60, 600
        elif t.get("highway") == "bus_stop":
            q = R.proches(x, y, 14, route)
            if q:
                _, a, s = q[0]
                u = np.array([x, y]) - a.point(s)
                c = a.cap(s)
                sens = a.sens or (1 if u @ [math.sin(c), -math.cos(c)] > 0 else -1)
                n += pose_sur(L, R, (a, sens, s), [["C6"]], 0, ecart_mini=25)
            continue
        if not code:
            continue
        q = R.proches(x, y, d, lambda t: route(t) and t.imp <= 5)
        if q:
            n += deux_sens(R, L, q[0][1], q[0][2], av, [[code]], None, ecart_mini=e)
    return n


def limites(R, L, dep):
    """Entrée dans le département, et frontière espagnole."""
    b = shapely.segmentize(dep.boundary, 500)
    shapely.prepare(b)
    n = 0
    for t in R.T:
        if not NUM(t) and not t.num.startswith("A") or t.imp > 3 or t.nat > 2 or t.niv < 0:
            continue
        ln = LineString(t.P[:, :2])
        if not b.intersects(ln):
            continue
        q = b.intersection(ln)
        if q.is_empty:
            continue
        q = q.representative_point()
        s = ln.project(q)
        for sens in (1, -1):
            if t.permis(sens) and dep.contains(shapely.Point(*t.point(s + 15 * sens))):
                n += pose_sur(L, R, (t, sens, min(max(s + 12 * sens, 0), t.L)), [["E36", "Pyrénées-Orientales", "Pirineus Orientals"]], ecart_mini=600)
    return n


def autoroute(R, L, communs):
    """Péage annoncé, début (C207) et fin (C208) d'autoroute aux gares de péage des bretelles."""
    n = 0
    for f in json.load(open(os.path.join(communs, "equipement_de_transport.geojson")))["features"]:
        if f["properties"]["nature"] != "Péage":
            continue
        c = shape(f["geometry"]).centroid
        for _, t, s in R.proches(c.x, c.y, 40, lambda t: t.nat in (2, 3))[:8]:
            for sens in (1, -1):
                if not t.permis(sens):
                    continue
                pleine = t.nat == 2
                for d in (1500, 500) if pleine else (250,):
                    m = R.recule(t, sens, s, d)
                    n += bool(m and pose_sur(L, R, m, [["C64", f"{d} m"]], 3 if pleine else 2, ecart_mini=120))
                if not pleine:                                      # après le péage : vers l'autoroute ou vers la ville ?
                    m = R.marche(t, sens, s, 70)
                    k = R.marche(t, sens, s, 900)
                    if m and k:
                        n += bool(pose_sur(L, R, m, [["C207" if k[0].nat == 2 else "C208"]], 2, ecart_mini=90))
    return n


def montagne(R, L):
    """A19 (chutes de pierres) et A15b, A15a1 (cerfs, vaches) : de loin en loin sur les routes de montagne. Le bloc vérifie la pente du versant."""
    n = 0
    for t in R.T:
        if not NUM(t) or t.urb or t.niv or t.imp > 4 or t.L < 60:
            continue
        z = np.nanmean(t.P[:, 2]) if np.isfinite(t.P[:, 2]).any() else 0
        if z < 260:
            continue
        s = t.L / 2
        for sens in (1, -1):
            if t.permis(sens):
                n += pose_sur(L, R, (t, sens, s), [["A19", "si pente"]], 1, ecart_mini=2600)
                if z > 750 and t.id % 7 == 0:
                    n += pose_sur(L, R, (t, sens, s * 0.6), [["A15a1" if 1100 < z < 1750 and t.id % 2 else "A15b"]], 1, ecart_mini=4500, famille="A15")
    return n


def prioritaires(R, L):
    """AB6 (route à caractère prioritaire) sur les grands axes, de loin en loin."""
    n = 0
    for t in R.T:
        if NUM(t) and not t.urb and t.imp <= 2 and t.L > 120 and t.niv == 0:
            for sens in (1, -1):
                if t.permis(sens):
                    n += pose_sur(L, R, (t, sens, t.L * 0.5), [["AB6"]], ecart_mini=3000)
    return n


def touristiques(R, J, L, dire):
    """Panneaux marron : à l'approche de chaque site, sur la dernière route numérotée du trajet depuis les villes voisines."""
    from scipy.sparse.csgraph import dijkstra
    from scipy.spatial import cKDTree
    f = os.path.join(os.path.dirname(ICI), "jeu", "public", "monuments66.json")
    if not os.path.exists(f):
        return
    M = json.load(open(f))
    k = cKDTree(R.xy)
    dep = [v for v in J.V if v[0] in ("Perpignan", "Prades", "Font-Romeu", "Céret", "Argelès-sur-Mer", "Rivesaltes", "Narbonne", "Barcelone", "Le Boulou", "Cerbère", "Bourg-Madame", "Saint-Paul-de-Fenouillet")]
    but = [int(k.query([m["x"], m["y"]])[1]) for m in M]
    D, suiv = dijkstra(R.graphe(inverse=True), indices=but, return_predecessors=True)
    n = 0
    for i, m in enumerate(M):
        if not m.get("marron"):
            continue
        for v in dep:
            u, chemin = v[2], []
            while u != but[i] and suiv[i][u] >= 0 and len(chemin) < 6000:
                w = int(suiv[i][u])
                chemin.append(R.arete(u, w))
                u = w
            reste = 0.0
            for q in reversed(chemin):
                if q is None:
                    break
                t, s = q
                d = math.hypot(*(t.point(t.L / 2) - [m["x"], m["y"]]))
                if NUM(t) and not t.urb and t.imp <= 4 and t.L > 60 and reste > 250 and d < 9000 and t.niv == 0:
                    km = reste / 1000
                    n += pose_sur(L, R, (t, s, t.L * (0.6 if s > 0 else 0.4)), [["H", m["marron"], m.get("dessin", ""), f"{km:.0f} km" if km > 1.5 else ""]], ecart_mini=1200)
                    break
                reste += t.L
    dire("panneaux marron", n)
