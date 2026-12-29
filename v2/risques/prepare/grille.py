"""Range tout ce qu'il faut au calcul dans des carreaux de 8 km (320 x 320 cases de 25 m), lus par le navigateur. Usage : python grille.py <r25> <communs> <donnees du jeu> <sortie>
Conteneur : gzip de [u32 longueur du JSON, JSON, bourrage à 4 octets, tableaux], référence d'un tableau : [décalage, nombre, type]. Ligne 0 = sud."""
import gzip
import json
import os
import sys

import numpy as np
import rasterio
from pyproj import Transformer
from scipy import ndimage as ndi
from relief import NX, NY, PAS, X0, Y0

R, C, J, S = sys.argv[1:]
T = 320
os.makedirs(S, exist_ok=True)
lis = lambda n: np.load(f"{R}/{n}.npy", mmap_mode="r")
z = np.array(lis("z25"))

# ── mer : bathymétrie EMODnet (115 m), raccordée au relief de l'IGN ──
d = rasterio.open(f"{R}/emod.tif")
bat = d.read(1).astype("f4")
P = Transformer.from_crs(2154, 4326, always_xy=True)
jj, ii = np.nonzero((np.isnan(z) | (z < 0.05)))
x, y = X0 + (ii + 0.5) * PAS, Y0 + (jj + 0.5) * PAS
g = x > 690000
jj, ii, x, y = jj[g], ii[g], x[g], y[g]
lo, la = P.transform(x, y)
c, r = ~d.transform * (lo, la)
b = ndi.map_coordinates(np.nan_to_num(bat, nan=0), [r - 0.5, c - 0.5], order=1, mode="nearest")
zz = np.where(b < -0.5, b, np.where(np.isnan(z[jj, ii]), -0.5, z[jj, ii]))
z[jj, ii] = zz
bas = z < 0.05
lab, n = ndi.label(bas)
tailles = np.bincount(lab.ravel())
mer = lab == (tailles[1:].argmax() + 1)  # la nappe reliée au large ; les étangs gardent leur relief
print("mer :", round(float(mer.sum()) * 625e-6), "km²")
z = np.where(np.isnan(z), 9999, z)

# ── digues : seuil au-dessus des deux cases, là où le terrain est calme ──
ex = np.zeros((2, NY, NX), "u1")
for a, nom, ax in ((0, "est25", 1), (1, "nord25", 0)):
    s = np.array(lis(nom))
    v = np.roll(z, -1, ax)
    e = s - np.maximum(z, v)
    ok = (np.abs(z - v) < 1.5) & (e > 0.25) & (z < 9000) & (v < 9000)
    ex[a] = np.where(ok, np.clip(e * 10, 0, 250), 0)
    print(nom, int((ex[a] > 0).sum()), "seuils")

tfv, liste = lis("tfv"), [c[0] for c in json.load(open(f"{R}/tfv.json"))]
couv, pct = lis("couv"), np.minimum(lis("bati_pct"), 100)
# végétation : 1..99 poste de la BD Forêt (rang dans vegetation.json), 100 + type de couverture ailleurs
veg = np.where((tfv > 0) & (pct < 60), tfv, 100 + couv).astype("u1")
aire = lis("aire")
aire8 = np.where(aire >= 0.5, np.clip(np.round(20 * np.log2(np.maximum(aire, 0.5) / 0.5)) + 1, 1, 255), 0).astype("u1")
dirs = lis("dir")
bassin = lis("bassin")
tri = {k: lis("tri_" + k) for k in ("01_01FOR", "01_02MOY", "01_04FAI", "03_01FOR", "03_02MOY", "03_03MCC", "03_04FAI") if os.path.exists(f"{R}/tri_{k}.npy")}

B = np.load(f"{R}/bati.npz")
bx, by = B["x"], B["y"]
an, log = B["an"], B["log"]

# ── population : habitants de la commune (INSEE, donnée du jeu) partagés entre ses logements ──
from shapely import STRtree, points
from shapely.geometry import Polygon

com = json.load(open(f"{J}/communes.json"))
pol, qui = [], []
for k, q in enumerate(com):
    for a in q["c"]:
        p = np.cumsum(np.array(a, "f8").reshape(-1, 2), axis=0)
        pol.append(Polygon(p).buffer(0))
        qui.append(k)
arbre = STRtree(pol)
pt, po = arbre.query(points(bx, by), predicate="within")
cb = np.full(len(bx), -1)
cb[pt] = np.array(qui)[po]
habitable = np.where(log > 0, log, 0)
tot = np.bincount(cb[cb >= 0], weights=habitable[cb >= 0], minlength=len(com))
pop = np.zeros(len(bx))
o = cb >= 0
pop[o] = habitable[o] / np.maximum(tot[cb[o]], 1) * np.array([q["h"] or 0 for q in com])[cb[o]]
print("population répartie :", int(pop.sum()), "sur", sum(q["h"] or 0 for q in com), "; bâtiments du 66 :", int(o.sum()))
garde = o & (B["aire"] >= 15)

poids, index = 0, []


def ecrit(nom, entete, tabs):
    global poids
    blob, dec = [], 0
    for k, a in tabs.items():
        a = np.ascontiguousarray(a)
        t = {"u1": "u8", "u2": "u16", "i2": "i16", "f4": "f32"}[a.dtype.str[1:]]
        entete[k] = [dec, int(a.size), t]
        q = a.tobytes()
        q += b"\0" * (-len(q) % 4)
        blob.append(q)
        dec += len(q)
    j = json.dumps(entete, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    f = gzip.compress(len(j).to_bytes(4, "little") + j + b"".join(blob), 9, mtime=0)
    open(f"{S}/{nom}.bin", "wb").write(f)
    poids += len(f)


for tj in range(0, NY // T):
    for ti in range(0, NX // T):
        s = np.s_[tj * T : (tj + 1) * T, ti * T : (ti + 1) * T]
        q = z[s]
        if (q > 9000).all():
            continue
        x0, y0 = X0 + ti * T * PAS, Y0 + tj * T * PAS
        h = np.where(q > 9000, 65535, np.round((q + 3000) * 10)).astype("i4")
        # écart à la prédiction (gauche + dessous - diagonale), signe replié, octets séparés
        pr = np.zeros_like(h)
        pr[0, 1:] = h[0, :-1]
        pr[1:, 0] = h[:-1, 0]
        pr[1:, 1:] = h[1:, :-1] + h[:-1, 1:] - h[:-1, :-1]
        e = (h - pr).ravel()
        e = (np.where(e >= 0, 2 * e, -2 * e - 1)).astype("u4")
        tabs = {"z0": (e & 255).astype("u1"), "z1": ((e >> 8) & 255).astype("u1"), "z2": (e >> 16).astype("u1"), "est": ex[0][s], "nord": ex[1][s], "veg": veg[s], "bati": np.asarray(pct[s]), "dir": np.asarray(dirs[s]),
                "aire": aire8[s], "bas": np.asarray(bassin[s]), "mer": np.packbits(mer[s].ravel(), bitorder="little")}
        for k, a in tri.items():
            if a[s].any():
                tabs["t" + k] = np.asarray(a[s])
        m = garde & (bx >= x0) & (bx < x0 + 8000) & (by >= y0) & (by < y0 + 8000)
        if m.any():
            i = np.nonzero(m)[0]
            i = i[np.lexsort((bx[i], (by[i] // 100)))]
            a = an[i]
            per = np.select([a == 0, a < 1919, a < 1946, a < 1971, a < 1991, a < 2012], [0, 1, 2, 3, 4, 5], 6)
            tabs |= {"bx": np.round((bx[i] - x0) * 8).astype("u2"), "by": np.round((by[i] - y0) * 8).astype("u2"), "ba": np.minimum(B["aire"][i], 65535).astype("u2"), "bh": np.clip(B["h"][i] * 5, 0, 255).astype("u1"),
                     "be": np.clip(B["et"][i], 0, 60).astype("u1"), "bl": np.clip(log[i], 0, 65535).astype("u2"), "bp": np.round(np.minimum(pop[i] * 20, 65535)).astype("u2"), "ban": per.astype("u1"), "bm": B["mur"][i].astype("u1"),
                     "bu": B["usage"][i].astype("u1"), "bc": cb[i].astype("u1")}
        ecrit(f"{ti}_{tj}", {"x0": x0, "y0": y0, "n": T, "pas": PAS}, tabs)
        index.append(f"{ti}_{tj}")

# ── établissements : BD TOPO, noms publics ──
GENRES = {"Enseignement primaire": "ecole", "Collège": "college", "Lycée": "lycee", "Université": "universite", "Hôpital": "hopital", "Etablissement hospitalier": "hopital", "Maison de retraite": "retraite",
          "Structure d'accueil pour personnes handicapées": "handicap", "Camping": "camping", "Caserne de pompiers": "pompiers", "Gendarmerie": "gendarmerie", "Mairie": "mairie", "Station d'épuration": "epuration",
          "Hébergement de loisirs": "hebergement", "Aire d'accueil des gens du voyage": "voyageurs", "Salle de spectacle ou conférence": "salle", "Complexe sportif couvert": "salle"}
from shapely.geometry import shape

E = []
for f in json.load(open(f"{C}/zone_d_activite_ou_d_interet.geojson"))["features"]:
    k = GENRES.get(f["properties"]["nature"])
    if k and f["properties"]["etat_de_l_objet"] == "En service":
        c = shape(f["geometry"]).centroid
        w = arbre.query(c, predicate="within")
        if len(w):
            E.append([k, f["properties"]["toponyme"] or "", round(c.x), round(c.y), int(qui[w[0]])])
json.dump({"x0": X0, "y0": Y0, "pas": PAS, "n": T, "carreaux": index, "vegetation": json.load(open(f"{R}/tfv.json")), "communes": [[q["n"], q["i"], q["h"]] for q in com], "etablissements": E, "tri": list(tri)},
          open(f"{S}/index.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(len(index), "carreaux,", round(poids / 1e6, 1), "Mo ;", len(E), "établissements")
