"""Routes : version de départ, rubans posés sur le relief. Domaine Routes : à remplacer (profils, chaussées, marquages, ponts...)."""
import numpy as np
from shapely.geometry import LineString
from contexte import quads

NAT = {"Route à 1 chaussée": 0, "Route à 2 chaussées": 1, "Type autoroutier": 2, "Bretelle": 3, "Rond-point": 4}


def construire(ctx):
    res = []
    for g, p in ctx.couche("troncon_de_route"):
        if p["nature"] not in NAT or p.get("acces_vehicule_leger") not in ("Libre", "A péage") or p.get("etat_de_l_objet") != "En service":
            continue
        for ln in getattr(g, "geoms", [g]):
            c = np.asarray(ln.coords)
            a, b = (f"{round(q[0] + ctx.XO)},{round(q[1] + ctx.YO)}" for q in (c[0], c[-1]))
            k = LineString(c[:, :2]).intersection(ctx.cadre)
            for l2 in getattr(k, "geoms", [k]):
                if l2.geom_type != "LineString" or l2.length < 0.5:
                    continue
                P = np.array([l2.interpolate(t).coords[0] for t in np.linspace(0, l2.length, max(2, int(l2.length / 4) + 1))])
                z = ctx.z(P) + 0.12
                w = max(3.0, float(p.get("largeur_de_chaussee") or 4))
                T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9
                Nn = np.column_stack([-T[:, 1], T[:, 0]]) * w / 2
                G, D = np.column_stack([P + Nn, z]), np.column_stack([P - Nn, z])
                ctx.ajoute("chaussee", quads(D[:-1], D[1:], G[1:], G[:-1]), [0.28, 0.29, 0.31])
                niv = str(p.get("position_par_rapport_au_sol") or "0")
                res.append(dict(p=np.round(np.column_stack([P, z]), 2).ravel().tolist(), l=w, n=NAT[p["nature"]], s={"Sens direct": 1, "Sens inverse": -1}.get(p.get("sens_de_circulation"), 0),
                                nom=p.get("nom_voie_ban_gauche") or p.get("nom_voie_ban_droite") or "", num=p.get("cpx_numero") or "", niv=int(niv) if niv.lstrip("-").isdigit() else 0,
                                imp=int(p.get("importance") or 5), urb=bool(p.get("urbain")), v=int(p.get("vitesse_moyenne_vl") or 30), vo=int(p.get("nombre_de_voies") or 0), a=a, b=b))
    ctx.meta["routes"] = res
