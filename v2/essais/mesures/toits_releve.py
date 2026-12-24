"""Relevé des toits d'un ou plusieurs blocs : ce que le générateur a choisi, et ce que disent le laser, les fichiers fonciers et la photo à 20 cm.
Usage : python v2/essais/mesures/toits_releve.py <communs> <sortie> ix_iy [ix_iy ...]
Écrit <sortie>/toits_<bloc>.json.gz : une fiche par bâtiment (emprise, attributs, volumes choisis, pentes laser, échantillons de couleur).
Aucune décision n'est prise ici : voir toits_bilan.py et toits_regle.py. Une seule requête à la fois vers l'IGN."""
import gzip, io, json, os, subprocess, sys, time, urllib.parse
import numpy as np
import shapely
from scipy import ndimage as ndi
from PIL import Image

ICI = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.join(os.path.dirname(os.path.dirname(ICI)), "generateur")
sys.path[:0] = [GEN, os.path.dirname(os.path.dirname(os.path.dirname(ICI)))]
import fetch  # noqa: E402
import batiments_formes as F, batiments_loin as LO, batiments_releve as R, batiments_styles as ST, leger  # noqa: E402
import batiments as B  # noqa: E402
from contexte import Ctx  # noqa: E402

PX = 0.2                                                       # m par pixel de la photo
NE = 150                                                       # couleurs gardées par bâtiment
NV = 60                                                        # et par volume


def ortho(ctx, couche="ORTHOIMAGERY.ORTHOPHOTOS"):
    """Photo aérienne du bloc à 20 cm (marge comprise), par carrés de 460 m."""
    n = int((ctx.COTE + 2 * ctx.MARGE) / PX)
    A, t = np.zeros((n, n, 3), np.uint8), 2300
    for r in range(0, n, t):
        for c in range(0, n, t):
            x0, y1 = ctx.XO - ctx.MARGE + c * PX, ctx.YO + ctx.COTE + ctx.MARGE - r * PX
            p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS=couche, STYLES="", CRS="EPSG:2154", BBOX=f"{x0},{y1 - t * PX},{x0 + t * PX},{y1}", WIDTH=t, HEIGHT=t, FORMAT="image/jpeg")
            for essai in range(6):
                try:
                    A[r:r + t, c:c + t] = np.asarray(Image.open(io.BytesIO(fetch.get(fetch.WMSR + "?" + urllib.parse.urlencode(p)))).convert("RGB"))
                    break
                except Exception as e:
                    print("photo : nouvel essai", essai, e, file=sys.stderr); time.sleep(4 * 2 ** essai)
            else:
                raise RuntimeError("photo à 20 cm indisponible")
    return A


def pentes_laser(ctx, lab, k=2):
    """Pente locale (plan ajusté sur 2,5 m x 2,5 m) et défaut de planéité, là où toute la fenêtre est dans le même bâtiment."""
    z = ctx.mns - ctx.mns.mean()
    n = 2 * k + 1
    x = (np.arange(n) - k) * 0.5
    un, vx = np.ones(n), x / (x ** 2).sum() / n
    gx = ndi.correlate1d(ndi.correlate1d(z, vx, 1), un, 0)
    gy = ndi.correlate1d(ndi.correlate1d(z, vx, 0), un, 1)
    m = ndi.uniform_filter(z, n)
    v = np.maximum(ndi.uniform_filter(z * z, n) - m * m - (gx ** 2 + gy ** 2) * (x ** 2).mean(), 0)
    d = (ndi.minimum_filter(lab, n) == ndi.maximum_filter(lab, n)) & (lab > 0)
    return np.hypot(gx, gy), np.sqrt(v), d


def raster(L, ctx, res, dtype="int32"):
    from rasterio import features
    from rasterio.transform import from_origin
    n = int((ctx.COTE + 2 * ctx.MARGE) / res)
    g = [(q, i + 1) for i, q in enumerate(L) if not q.is_empty]
    return features.rasterize(g, out_shape=(n, n), transform=from_origin(-ctx.MARGE, ctx.COTE + ctx.MARGE, res, res), fill=0, dtype=dtype) if g else np.zeros((n, n), dtype)


def tire(lab, n, combien, rng):
    """Indices de `combien` pixels au plus pour chaque étiquette 1..n."""
    k = np.flatnonzero(lab.ravel())
    v = lab.ravel()[k]
    o = np.lexsort((rng.random(len(k), dtype=np.float32), v))
    k, v = k[o], v[o]
    deb = np.searchsorted(v, np.arange(1, n + 2))
    return [k[deb[i]:min(deb[i + 1], deb[i] + combien)] for i in range(n)], np.diff(deb)


def fiches(ctx):
    L, lab = R.releve(ctx)
    Z = R.grille_toits(ctx, L, lab)
    R.mesure_erreurs(ctx, L, lab, Z)
    print("erreur des toits :", R.bilan(ctx, L), flush=True)
    R.mitoyennete(ctx, L, lab)
    ST.prepare(ctx, L, lab)
    P, res, d = pentes_laser(ctx, lab)
    photo = ortho(ctx)
    rng = np.random.default_rng(1)
    vol = [(i, j, F.tourne_poly(m.Q, -m.ang), m) for i, b in enumerate(L) for j, m in enumerate(b.modeles)]
    lb = raster([b.g.buffer(-0.5, join_style="mitre") for b in L], ctx, PX)
    ib, nb = tire(lb, len(L), NE, rng)
    lv = raster([q.buffer(-0.4, join_style="mitre") for _, _, q, _ in vol], ctx, PX)
    iv, nv = tire(lv, len(vol), NV, rng)
    del lb, lv
    plat = photo.reshape(-1, 3)
    lv5 = raster([q for _, _, q, _ in vol], ctx, 0.5)
    lv5[~d | (res > 0.12)] = 0                                 # fenêtres planes, dans un seul bâtiment
    # pente laser médiane par bâtiment et par volume, part franchement en pente
    def resume(l, n):
        k = np.flatnonzero(l)
        v, p = l.ravel()[k], P.ravel()[k]
        o = np.lexsort((p, v)); v, p = v[o], p[o]
        deb = np.searchsorted(v, np.arange(1, n + 2))
        c = np.concatenate([[0], np.cumsum(p > 0.12)])
        c5 = np.concatenate([[0], np.cumsum(p < 0.05)])
        nn = np.diff(deb)
        return [(int(nn[i]), round(float(p[(deb[i] + deb[i + 1]) // 2]), 3), round(float((c[deb[i + 1]] - c[deb[i]]) / nn[i]), 3), round(float((c5[deb[i + 1]] - c5[deb[i]]) / nn[i]), 3)) if nn[i] else (0, None, None, None) for i in range(n)]
    lb5 = np.where(d & (res <= 0.12), lab, 0)
    sb, sv = resume(lb5, len(L)), resume(lv5, len(vol))
    par = {}
    for k, (i, j, q, m) in enumerate(vol):
        s = m.aretes[1] if m.genre == "squelette" else float(np.hypot(m.plans[:, 0], m.plans[:, 1]).max())
        b = L[i]
        propre = getattr(b, "vol", {}).get(j)
        par.setdefault(i, []).append(dict(mat=propre[0] if propre else b.toit, col=[round(float(t), 4) for t in (propre[1] if propre else b.coltoit)], parapet=(id(m) in b.surs) if hasattr(b, "surs") else None,
                                          genre=m.genre, aire=round(q.area, 1), pente=round(s, 3), pans=len(m.plans), n=m.n, err=round(float(np.sqrt(max(0, m.err))), 3) if m.err else 0, z=round(float(m.plans[0][2]), 2) if m.genre == "plat" else None,
                                          laser=sv[k], g=shapely.to_wkt(q, rounding_precision=2), rvb=plat[iv[k]].ravel().tolist(), npx=int(nv[k])))
    F_ = []
    for i, b in enumerate(L):
        if not ctx.dedans(b.x, b.y):
            continue
        p = b.p
        toujours = LO.toujours(b)
        loin = []
        for q, h in LO.volumes(b):
            r = LO.rectangle(q) if q.area >= 14 else None
            if r:
                loin.append((round(q.area, 1), bool(not b.plat and r[2] < 20)))
        F_.append(dict(id=p.get("cleabs"), x=round(b.x + ctx.XO, 1), y=round(b.y + ctx.YO, 1), aire=round(b.g.area, 1), h=round(b.h, 2), sol=round(b.sol, 1), hbd=p.get("hauteur"), usage=p.get("usage_1"), usage2=p.get("usage_2"), nature=p.get("nature"),
                       date=str(p.get("date_d_apparition") or "")[:10], mmur=p.get("materiaux_des_murs"), mtoit=p.get("materiaux_de_la_toiture"), etages=p.get("nombre_d_etages"), logements=p.get("nombre_de_logements"),
                       legere=bool(p.get("construction_legere")), rnb=p.get("identifiants_rnb"), zmintoit=p.get("altitude_minimale_toit"), zmaxtoit=p.get("altitude_maximale_toit"), app=p.get("origine_du_batiment"),
                       mesure=bool(b.mesure), pixels=getattr(b, "pixels", 0), err=round(b.err or 0, 3), errb=round(b.err_brute or 0, 3), souci=getattr(b, "souci", None),
                       plat=bool(b.plat), toit=b.toit, type=b.type, annee=b.annee, epoque=b.epoque, mitoyen=round(b.mitoyen, 2), densite=int(b.densite), insee=b.insee, col=[round(float(v), 4) for v in b.coltoit], mur=[round(float(v), 4) for v in b.col],
                       photo=[round(float(v), 4) for v in b.photo], laser=sb[i], rvb=plat[ib[i]].ravel().tolist(), npx=int(nb[i]), volumes=par.get(i, []), toujours=bool(toujours), loin=loin, g=shapely.to_wkt(b.g, rounding_precision=2)))
    # version légère (au-delà du détail) : boîtes à deux pans, boîtes plates, grands bâtiments extrudés à toit plat
    ctx._bati = [b for b in L if ctx.dedans(b.x, b.y)]
    V = sorted((v for v in B.simplifiee(ctx) if v[0].area >= leger.SURFACE_MIN), key=lambda v: -v[0].area)
    lg = []
    for q, zb, zh, toit, mur in V:
        r, a, l, juste = leger.rectangle(q)
        if r is None:
            continue
        c = q.representative_point()
        lg.append([round(c.x, 1), round(c.y, 1), round(q.area, 1), "boite" if juste or q.area < leger.GRAND else "extrude", bool(min(a, l) < leger.PENTE_MAX), [round(float(t), 3) for t in toit]])
    return F_, lg


def main():
    com, sortie, blocs = sys.argv[1], sys.argv[2], sys.argv[3:]
    os.makedirs(sortie, exist_ok=True)
    for bl in blocs:
        ix, iy = bl.split("_")
        d = os.path.join(os.environ.get("RUNNER_TEMP", sortie), "d_" + bl)
        t = time.time()
        for essai in range(3):
            if subprocess.run([sys.executable, os.path.join(GEN, "donnees.py"), com, d, ix, iy]).returncode == 0:
                break
        try:
            f, lg = fiches(Ctx(d, com, ix, iy))
            with gzip.open(os.path.join(sortie, f"toits_{bl}.json.gz"), "wt") as s:
                json.dump(dict(bloc=bl, batiments=f, leger=lg), s, ensure_ascii=False)
            print(bl, len(f), "bâtiments,", round(time.time() - t), "s", flush=True)
        except Exception:
            import traceback
            traceback.print_exc()
            print(bl, "ECHEC", flush=True)
        subprocess.run(["rm", "-rf", d])


if __name__ == "__main__":
    main()
