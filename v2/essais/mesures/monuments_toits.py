"""Toits de toutes les églises, chapelles, châteaux, forts, tours, monuments et mairies du département : ce que le générateur dessine, à côté de la photo aérienne.
Usage : python v2/essais/mesures/monuments_toits.py <communs> <sortie> k n          la part k (0 à n - 1) des lieux ; environ six secondes par lieu
        python v2/essais/mesures/monuments_toits.py planche <dossier> <sortie.jpg> <identifiants...>      les vignettes choisies, douze par ligne de 2 400 pixels
Chaque lieu est un petit bloc de 80 m et sa marge (toits_mini.contexte_mini) : le code des toits est celui du jeu, avec la teinte et la clarté de photo de son vrai bloc de 2 km.
Écrit <sortie>/monuments_<k>.json (une fiche par bâtiment, avec ce qu'il faut pour rejouer batiments_couverture.couverture) et <sortie>/vues/<cleabs>.jpg (photo | jeu). Une requête IGN à la fois."""
import io, json, os, shutil, sys, time, urllib.parse
import numpy as np
import shapely
from shapely.geometry import shape

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(os.path.dirname(ICI)))
sys.path[:0] = [ICI, os.path.join(RACINE, "v2", "generateur"), RACINE]
C, M = 80, 150
NATURES = ("Eglise", "Chapelle", "Château", "Fort, blockhaus, casemate", "Tour, donjon", "Tour, donjon, moulin", "Monument", "Arène ou théâtre antique", "Arc de triomphe", "Moulin à vent")


def ortho(bb, l, h):
    from PIL import Image
    import fetch
    p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS="ORTHOIMAGERY.ORTHOPHOTOS", STYLES="", CRS="EPSG:2154", BBOX=",".join(map(str, bb)), WIDTH=l, HEIGHT=h, FORMAT="image/jpeg")
    for e in range(5):
        try:
            return np.asarray(Image.open(io.BytesIO(fetch.get(fetch.WMSR + "?" + urllib.parse.urlencode(p)))).convert("RGB"))
        except OSError:
            time.sleep(4 * 2 ** e)
    raise RuntimeError("photo indisponible")


class Commun:
    """Une couche commune du département, lue une fois."""

    def __init__(self, f):
        L = json.load(open(f, encoding="utf-8"))["features"] if os.path.exists(f) else []
        L = [(shapely.force_2d(shape(o["geometry"])), o.get("properties") or {}) for o in L if o.get("geometry")]
        self.g, self.p = [g for g, _ in L], [p for _, p in L]
        self.T = shapely.STRtree(self.g)

    def dans(self, boite, X, Y):
        return [(shapely.transform(self.g[k], lambda c: c - [X, Y]), self.p[k]) for k in self.T.query(boite, predicate="intersects")]


def lieux(communs):
    """Petits blocs (coin sud-ouest) qui contiennent un monument ou une mairie, et leurs bâtiments."""
    import fetch
    dep = shape(json.load(open(os.path.join(RACINE, "dept", "departement66.geojson"), encoding="utf-8"))["geometry"])
    shapely.prepare(dep)
    x0, y0, x1, y1 = dep.bounds
    B = fetch.wfs("BDTOPO_V3:batiment", cql="nature IN (" + ",".join("'" + n + "'" for n in NATURES) + f") AND BBOX(geometrie,{x0},{y0},{x1},{y1},'EPSG:2154')", name="m_monuments")
    P = [shape(o["geometry"]).representative_point() for o in B if o["properties"].get("etat_de_l_objet") not in ("Détruit", "En ruine", "En projet")]
    P += [shape(o["geometry"]).representative_point() for o in json.load(open(os.path.join(communs, "zone_d_activite_ou_d_interet.geojson"), encoding="utf-8"))["features"] if o["properties"].get("nature") == "Mairie"]
    return sorted({(int(p.x // C) * C, int(p.y // C) * C) for p in P if dep.contains(shapely.Point(p.x, p.y))})


def donnees(D, X, Y):
    """Ce que les toits lisent d'un bloc : bâtiments, routes, laser, photo."""
    import fetch
    shutil.rmtree(D, ignore_errors=True)
    os.makedirs(D)
    fetch.D = D
    bb = [X - M, Y - M, X + C + M, Y + C + M]
    json.dump(dict(bbox=[X, Y, X + C, Y + C], marge=M), open(os.path.join(D, "bloc.json"), "w"))
    for couche in ("batiment", "troncon_de_route"):
        fetch.wfs("BDTOPO_V3:" + couche, bbox=bb)
    mnt = fetch.raster("IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93", bb, 1.0, "v_mnt")
    mns = fetch.raster("IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93", bb, 0.5, "v_mns")
    trou = (mnt < -50) | ~np.isfinite(mnt)
    if trou.mean() > 0.0005:
        mnt[trou] = fetch.raster("ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES", bb, 1.0, "v_secours")[trou]
        big = np.repeat(np.repeat(trou, 2, 0), 2, 1)
        mns[big] = np.repeat(np.repeat(mnt, 2, 0), 2, 1)[big]
        np.save(os.path.join(D, "v_mnt.npy"), mnt)
        np.save(os.path.join(D, "v_mns.npy"), mns)
    np.save(os.path.join(D, "v_photo.npy"), ortho(bb, C + 2 * M, C + 2 * M))


def teinte_du_bloc(PR, routes, X, Y, vus):
    """(blancs, expo) du vrai bloc de 2 km, lus sur ses chaussées dans la photo à 1 m."""
    ix, iy = X // 2000, Y // 2000
    if (ix, iy) not in vus:
        x0, y1 = ix * 2000 - 150, iy * 2000 + 2150
        A = ortho([x0, y1 - 2300, x0 + 2300, y1], 2300, 2300)

        class Bloc:
            XO, YO = ix * 2000, iy * 2000

            def couche(self, nom):
                return routes.dans(shapely.box(x0, y1 - 2300, x0 + 2300, y1), self.XO, self.YO)

        class Photo:
            def points(self, a, b):
                r, c = np.clip((2150 - b).astype(int), 0, 2299), np.clip((a + 150).astype(int), 0, 2299)
                return A[r, c]
        vus[ix, iy] = PR.vrais_blancs(Bloc(), Photo())
    return vus[ix, iy]


def fiche(ctx, b, tous):
    li = lambda l: None if l is None else dict(coul=l.coul.round(1).tolist(), npx=int(l.npx), moy=l.moy.round(1).tolist(), bas=round(l.bas, 1), part=round(l.part, 2), cuit=None if l.cuit is None else l.cuit.round(1).tolist(), pcuit=round(l.pcuit, 2), vert=round(l.vert, 2), uni=l.uni.round(1).tolist(), puni=round(l.puni, 2), n=int(l.n))
    pente = lambda m: round(m.aretes[1] if m.genre == "squelette" else float(np.hypot(m.plans[:, 0], m.plans[:, 1]).max()), 2)
    r = ctx.reel(b.p)
    V = [v for v in tous if v is not b and v.g.area > 30 and abs(v.x - b.x) + abs(v.y - b.y) < 120]
    return dict(id=b.p.get("cleabs"), x=round(b.x + ctx.XO, 1), y=round(b.y + ctx.YO, 1), alt=round(b.alt), aire=round(b.g.area), h=round(b.h, 1), nature=b.p.get("nature"), type=b.type, annee=b.annee, graine=b.graine, mairie=bool(b.mairie or b.public == "mairie"), insee=b.insee,
                nom=b.p.get("toponyme"), fichiers=str(b.p.get("materiaux_de_la_toiture") or "")[:1] or (r.toit if r else None), plat=bool(b.plat), expo=round(ctx.expo, 1), lu=li(b.lu), toit=b.toit, col=[round(float(v), 3) for v in b.coltoit],
                volumes=[dict(genre=m.genre, aire=round(m.Q.area, 1), pente=pente(m), sur=m.sur, mat=m.mat, col=[round(float(v), 3) for v in m.col], lu=li(m.lu)) for m in b.modeles],
                voisins=dict(n=len(V), gris=sum(v.toit in ("ardoise", "lauze") for v in V), tuiles=sum(v.toit in ("canal", "mecanique") for v in V)))


def vue(ctx, L, b, f):
    """Photo et toits dessinés, même cadre."""
    from PIL import Image
    import photo20
    import toits_mini as TM
    d = max(36.0, 1.25 * max(b.g.bounds[2] - b.g.bounds[0], b.g.bounds[3] - b.g.bounds[1])) / 2
    x, y = (b.g.bounds[0] + b.g.bounds[2]) / 2, (b.g.bounds[1] + b.g.bounds[3]) / 2
    px = 240 / (2 * d)
    A = Image.fromarray(photo20.Photo(ctx.D).fenetre(x - d, y - d, x + d - 0.01, y + d - 0.01)[0]).resize((240, 240))
    B = TM.dessine(ctx, L, px, (x - d, y - d, x + d, y + d))
    S = Image.new("RGB", (484, 240))
    S.paste(A, (0, 0)); S.paste(B.crop((0, 0, 240, 240)), (244, 0))
    S.save(f, quality=88)


def main():
    communs, sortie, k, n = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
    os.makedirs(os.path.join(sortie, "vues"), exist_ok=True)
    tmp = os.path.join(os.environ.get("RUNNER_TEMP", sortie), "m")
    os.makedirs(tmp, exist_ok=True)
    os.environ["DONNEES"] = tmp
    import fetch
    fetch.D = tmp
    import contexte, reels
    import batiments_couleurs as BC, batiments_preuves as PR
    import toits_mini as TM
    fetch.wfs("BDTOPO_V3:commune", cql="code_insee_du_departement='66'", name="commune")
    couches, une = {"commune": Commun(os.path.join(tmp, "commune.geojson"))}, contexte.Ctx.couche

    def couche(self, nom, commun=False):
        if not commun and nom != "commune":
            return une(self, nom, False)
        if nom not in couches:
            couches[nom] = Commun(os.path.join(communs, nom + ".geojson"))
        return couches[nom].dans(shapely.box(self.XO - M, self.YO - M, self.XO + C + M, self.YO + C + M), self.XO, self.YO)
    contexte.Ctx.couche = couche
    routes, vus, PR.vrais_blancs = Commun(os.path.join(communs, "troncons.geojson")), {}, PR.blancs
    PR.blancs = lambda ctx, photo: teinte_du_bloc(PR, routes, ctx.XO, ctx.YO, vus)
    tables, teintes = reels.Tables(communs), BC.Table(communs)
    osm = json.load(open(os.path.join(communs, "osm_points.json"), encoding="utf-8"))
    from pyproj import Transformer
    ox, oy = Transformer.from_crs(4326, 2154, always_xy=True).transform([q[0] for q in osm], [q[1] for q in osm])
    ox, oy = np.array(ox), np.array(oy)
    F, deja, L_, t0 = [], set(), lieux(communs), time.time()
    print(len(L_), "lieux", flush=True)
    muet = open(os.devnull, "w")
    for i, (X, Y) in enumerate(L_[k::n]):
        D = os.path.join(tmp, "d")
        try:
            sys.stdout = muet
            donnees(D, X, Y)
            j = np.flatnonzero((np.abs(ox - X - C / 2) < C / 2 + M) & (np.abs(oy - Y - C / 2) < C / 2 + M))
            json.dump([[round(ox[a] - X, 2), round(oy[a] - Y, 2), osm[a][2]] for a in j], open(os.path.join(D, "osm.json"), "w"), ensure_ascii=False)
            ctx = TM.contexte_mini(communs, D)
            ctx.journal = lambda *a: None
            ctx._reels, ctx._teintes_vues = tables, teintes
            L, _ = TM.toits(ctx)
            for b in L:
                c = b.p.get("cleabs")
                if c in deja or not ctx.dedans(b.x, b.y) or not (b.type in ("eglise", "fort") or b.monument or b.mairie or b.public == "mairie") or b.g.area < 12:
                    continue
                deja.add(c)
                F.append(fiche(ctx, b, L))
                vue(ctx, L, b, os.path.join(sortie, "vues", c + ".jpg"))
        except Exception as e:
            sys.stdout = sys.__stdout__
            print("ECHEC", X, Y, repr(e)[:300], flush=True)
        finally:
            sys.stdout = sys.__stdout__
        if i % 20 == 0:
            print(i, "lieux,", len(F), "bâtiments,", round(time.time() - t0), "s", flush=True)
            json.dump(F, open(os.path.join(sortie, f"monuments_{k}.json"), "w"), ensure_ascii=False)
    json.dump(F, open(os.path.join(sortie, f"monuments_{k}.json"), "w"), ensure_ascii=False)
    print("FINI", len(F), "bâtiments,", round(time.time() - t0), "s")


def planche():
    from PIL import Image, ImageDraw
    d, sortie, ids = sys.argv[2], sys.argv[3], sys.argv[4:]
    nl = -(-len(ids) // 4)
    P = Image.new("RGB", (4 * 492, nl * 262), "white")
    dd = ImageDraw.Draw(P)
    for i, c in enumerate(ids):
        c, _, t = c.partition("=")
        x, y = i % 4 * 492, i // 4 * 262
        P.paste(Image.open(os.path.join(d, c + ".jpg")), (x, y + 16))
        dd.text((x + 3, y + 2), f"{i} {t}"[:80], fill="black")
    P.save(sortie, quality=85)


if __name__ == "__main__":
    planche() if sys.argv[1] == "planche" else main()
