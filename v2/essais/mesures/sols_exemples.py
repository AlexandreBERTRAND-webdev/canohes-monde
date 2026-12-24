"""Exemples pour apprendre la matière du sol (nature_sol_dur.py), et points tirés au hasard à juger à l'oeil. À lancer sur GitHub.
Usage : python v2/essais/mesures/sols_exemples.py <communs> <données> <sortie> <points par genre, 0 = aucun> ix_iy ...
Les étiquettes viennent de fichiers publics (routes goudronnées et chemins BD TOPO, RPG, végétation, revêtements OpenStreetMap, cimetières), jamais de l'oeil.
Écrit <bloc>.npz : X, y (exemples) ; P, Q (points tirés et mesures autour d'eux, 25 x 25 pixels de 2 m) ; o (OCS GE autour d'eux), pk (1 = parking, 2 = parking noté non goudronné)."""
import json, os, subprocess, sys, urllib.parse
import numpy as np
ICI = os.path.dirname(os.path.abspath(__file__)); GEN = os.path.join(ICI, "..", "..", "generateur"); sys.path.insert(0, GEN)
from scipy import ndimage as ndi
from contexte import COTE, MARGE, Ctx
from nature_outils import actif, niveau, plaque
import nature_sol_dur as N
sys.path.insert(0, os.path.join(ICI, "..", "..", ".."))
import fetch
from nature_sol_dur import BIT, CLA, GRA, TER, VEG

COM, DON, SOR, NP, *BLOCS = sys.argv[1:]; NP = int(NP); os.makedirs(SOR, exist_ok=True)
SURE = {"concrete": CLA, "concrete:plates": CLA, "paving_stones": CLA, "sett": CLA, "cobblestone": CLA, "tiles": CLA, "gravel": GRA, "fine_gravel": GRA, "compacted": GRA, "pebblestone": GRA, "asphalt": BIT, "sand": TER, "dirt": TER, "ground": TER, "earth": TER, "grass": VEG}


def etiquettes(ctx, hm, nd, cl):
    y = np.full(hm.shape, -1, np.int8)
    veg, rpg, route, osm = ctx.couche("zone_de_vegetation"), ctx.couche("rpg"), ctx.couche("troncon_de_route"), N.osm(ctx)
    surf = [(g, p) for g, p in osm if p.get("genre") == "surface"]
    code = lambda p: str(p.get("code_group"))
    met = lambda G, k, m=True: y.__setitem__(plaque(G) & m, k)
    met([g.buffer(-3) for g, p in veg if p.get("nature") not in ("Vigne", "Verger")] + [g.buffer(-2) for g, p in surf if p.get("landuse") in ("grass", "village_green") or p.get("natural") in ("scrub", "grassland", "heath")], VEG)
    met([g.buffer(-4) for g, p in rpg if code(p) in ("16", "17", "18", "19")], VEG)
    met([g.buffer(-4) for g, p in rpg if code(p) in ("14", "15", "20", "21", "24", "25")], TER, nd < 0.15)
    bas = hm < 0.6
    met([g.buffer(0.8) for g, p in route if p.get("nature") in ("Chemin", "Route empierrée")], TER, bas & (nd < 0.2))
    met([g.buffer(-3) for g, p in ctx.couche("cimetiere", True)], GRA, bas & (nd < 0.12))
    met([g.buffer(-3) for g, p in surf if p.get("natural") in ("beach", "sand")], TER, bas & (nd < 0.1))
    for s, k in SURE.items():
        met([g.buffer(-1.2) for g, p in surf if p.get("surface") == s and p.get("building") in (None, "no") and p.get("leisure") != "swimming_pool"] + ([g.buffer(1.1) for g, p in osm if p.get("genre") == "ligne" and p.get("surface") == s and p.get("highway") in ("pedestrian", "track", "service", "living_street")] if k in (CLA, GRA) else []), k,
            bas & ((nd < 0.14) | (k == VEG)))
    met([g.buffer(1.2) for g, p in route if p.get("nature") in N.GOUDRON and actif(p) and niveau(p) == 0], BIT, bas)
    y[cl < 0.24] = -1                                             # à l'ombre, la photo ne dit rien
    y[plaque([g.buffer(1.5) for g, _ in ctx.couche("batiment")])] = -1
    return y


def points(ctx, hm, o, cles, rng):
    """Points au sol, hors bâtiments et chaussées : dans un parking, en sol imperméable selon l'IGN, ailleurs près d'une rue."""
    bat = plaque([g.buffer(1) for g, _ in ctx.couche("batiment")]); rou = plaque([g.buffer((float(p.get("largeur_de_chaussee") or 0) or 4) / 2) for g, p in ctx.couche("troncon_de_route") if p.get("nature") in N.GOUDRON])
    pk = plaque([g for g, _ in N.parkings(ctx)]) & ~bat & ~rou; dur = np.isin(o, [i for i, c in enumerate(cles) if c.startswith("CS1.1.1.2")]) & ~bat & ~rou & ~pk
    libre = ~bat & ~rou & ~dur & ~pk & (ndi.distance_transform_edt(~(bat | rou)) * 2 < 40)
    m = np.zeros(pk.shape, bool); a = MARGE // 2 + 13; m[a:-a, a:-a] = True; P = []
    for q, n, g in ((pk, NP, "p"), (dur, NP, "d"), (libre, NP, "h")):
        r, c = np.nonzero(q & m)
        P += [(int(r[i]), int(c[i]), g) for i in (rng.choice(len(r), min(n, len(r)), replace=False) if len(r) else ())]
    return P


for b in BLOCS:
    ix, iy = b.split("_"); D = f"{DON}/d_{b}"
    deja = os.path.exists(f"{D}/v_photo.npy")                      # données déjà là : on ne les retélécharge ni ne les efface
    if not deja and subprocess.run([sys.executable, os.path.join(GEN, "donnees.py"), COM, D, ix, iy], timeout=1200).returncode:
        print(b, "données indisponibles"); continue
    ctx = Ctx(D, COM, ix, iy); X, hm, nd, cl = N.mesures(ctx); y = etiquettes(ctx, hm, nd, cl); o, cles = N.ocsge(ctx)
    rng = np.random.default_rng(int(ix) * 10007 + int(iy)); XT, YT = [], []
    for k in range(5):
        i = np.flatnonzero(y.ravel() == k); i = rng.choice(i, min(len(i), 6000), replace=False) if len(i) else i
        XT.append(X.reshape(-1, X.shape[-1])[i].astype(np.float16)); YT.append(np.full(len(i), k, np.int8))
    P = points(ctx, hm, o, cles, rng) if NP else []
    v = json.load(open(os.path.join(ICI, "sols_verite.json")))["points"]
    P += [(int((ctx.YO + COTE + MARGE - w[2]) // 2), int((w[1] - ctx.XO + MARGE) // 2), "v") for w in v if w[0] == b] if NP else []
    dur = plaque([g for g, _ in N.parkings(ctx)]).astype(np.uint8); dur[plaque([g for g, p in N.parkings(ctx) if N.SURFACES.get(p.get("surface"), BIT) != BIT])] = 2
    e = 12; f = lambda a: np.stack([a[r - e:r + e + 1, c - e:c + e + 1] for r, c, _ in P]) if P else np.zeros(0)
    np.savez_compressed(f"{SOR}/{b}.npz", X=np.concatenate(XT), y=np.concatenate(YT), P=np.array([(ctx.XO - MARGE + c * 2 + 1, ctx.YO + COTE + MARGE - r * 2 - 1) for r, c, _ in P]).reshape(-1, 2), g=np.array([g for *_, g in P]), Q=f(X.astype(np.float16)), o=f(o), pk=f(dur), cles=np.array(cles))
    for k, (r, c, g) in enumerate(P):                             # vignettes de 40 m à 20 cm, pour juger à l'oeil (sols_planche_points.py)
        x, y1 = ctx.XO - MARGE + c * 2 + 1, ctx.YO + COTE + MARGE - r * 2 - 1
        q = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS="ORTHOIMAGERY.ORTHOPHOTOS", STYLES="", CRS="EPSG:2154", BBOX=f"{x - 20},{y1 - 20},{x + 20},{y1 + 20}", WIDTH=200, HEIGHT=200, FORMAT="image/jpeg")
        try:
            open(f"{SOR}/v_{b}_{k:02d}.jpg", "wb").write(fetch.get(fetch.WMSR + "?" + urllib.parse.urlencode(q)))
        except Exception as e:
            print("vignette", b, k, e)
    print(b, "exemples", np.bincount(y[y >= 0].ravel(), minlength=5).tolist(), "points", len(P), flush=True)
    if not deja:
        subprocess.run(["rm", "-rf", D])
