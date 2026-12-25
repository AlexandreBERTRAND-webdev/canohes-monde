"""Ce que les fichiers publics savent de chaque bâtiment du département. Usage : python v2/departement/batiments_reels.py <communs>
Sources (Licence Ouverte) : Base nationale des bâtiments 2025-07-a, dép. 66 (fichiers fonciers, diagnostics énergétiques, lien avec la BD TOPO, CSTB) ;
parcelles des personnes morales, situation 2026 (DGFiP). Rien n'est téléchargé en entier : seules les tables utiles sont lues dans les archives (environ 100 Mo).

<communs>/batiments_reels.npz, une valeur par bâtiment BD TOPO, triée par « cle » (partie numérique du cleabs). On la lit par ctx.reel(p) (v2/generateur/reels.py) :
  annee        année des fichiers fonciers, sinon du diagnostic (0 = inconnue) ; source : 1 fonciers, 2 année du diagnostic, 3 période du diagnostic
  coeur        part (%) des dix voisins datés les plus proches construits avant 1949, pondérée par la distance ; mitoyen : part (%) du contour qui touche un autre bâtiment
  dpe_ancien   1 si le diagnostic dit « avant 1948 »
  douteuse     1 si l'année est sans doute celle d'une rénovation (voir douteuse())
  mur, mur2    matières (MURS) ; toit, toit2 : couvertures (TOITS) ; haut : 1 combles, 2 terrasse (dalle béton sous le ciel), d'après le diagnostic
  niveaux, logements, usage (USAGES), principal (1 = plus grand bâtiment de son groupe : balcon, vitrages et logements parlent de lui)
  balcon       1 si un diagnostic au moins en voit un, 0 si aucun, 255 inconnu ; bal_oui, bal_non : nombre de diagnostics de chaque avis (un diagnostic ne parle que de son logement) ;
  groupe       numéro commun aux bâtiments d'un même ensemble (une résidence) ; vitres : côtés vitrés, bits est 1, nord 2, ouest 4, sud 8 (255 inconnu) ; vitrage : m2 de fenêtres d'un logement moyen (0 inconnu)
  volets       VOLETS ; menuiserie : 1 PVC, 2 bois, 3 métal ; dpe : nombre de diagnostics
  proprio      propriétaire du terrain s'il est public ou bailleur (PROPRIOS), 0 sinon
<communs>/parcelles_publiques.npz : « idu » du cadastre et « groupe » (PROPRIOS) des parcelles de l'État, des collectivités, des bailleurs et des établissements publics."""
import csv, hashlib, io, os, re, sys, time, urllib.request, zipfile
from collections import Counter
import numpy as np

BDNB = "https://open-data.s3.fr-par.scw.cloud/bdnb_millesime_2025-07-a/millesime_2025-07-a_dep66/open_data_millesime_2025-07-a_dep66_csv.zip"
DGFIP = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/fichiers-des-locaux-et-des-parcelles-des-personnes-morales/attachments/fichiers_des_parcelles_dpts_61_a_976_situation_2026zip"
MURS = {"PIERRE": 1, "MEULIERE": 2, "BETON": 3, "BRIQUES": 4, "AGGLOMERE": 5, "BOIS": 6, "AUTRES": 9}
TOITS = {"TUILES": 1, "ARDOISES": 2, "ZINC ALUMINIUM": 3, "BETON": 4, "AUTRES": 9}
USAGES = {"Résidentiel individuel": 1, "Résidentiel collectif": 2, "Tertiaire & Autres": 3, "Dépendance": 4, "Secondaire": 5}
VOLETS = {"battants": 1, "roulants": 2, "aucun": 3}
PROPRIOS = {1: "État", 2: "Région", 3: "Département", 4: "Commune", 5: "bailleur social", 9: "établissement public"}
MILIEU = {"avant 1948": 1920, "1948-1974": 1965, "1975-1977": 1976, "1978-1982": 1980, "1983-1988": 1986, "1989-2000": 1995, "2001-2005": 2003, "2006-2012": 2008, "2013-2021": 2016, "après 2021": 2022}
VRAI = ("True", "true", "t", "1", "1.0")
csv.field_size_limit(1 << 30)


def dit(*a):
    print(*a, flush=True)


class Distant(io.RawIOBase):
    """Fichier lu à distance, morceau par morceau : le zip n'est jamais téléchargé en entier."""

    def __init__(self, url):
        self.url, self.p = url, 0
        self.n = int(self._lit(0, 0)[1].split("/")[1])

    def _lit(self, a, b):
        for k in range(6):
            try:
                with urllib.request.urlopen(urllib.request.Request(self.url, headers={"Range": f"bytes={a}-{b}"}), timeout=120) as r:
                    return r.read(), r.headers["Content-Range"]
            except Exception as e:
                dit("  nouvel essai", k, e)
                time.sleep(4 * 2 ** k)
        raise RuntimeError(self.url)

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.p

    def seek(self, o, w=0):
        self.p = o if w == 0 else self.p + o if w == 1 else self.n + o
        return self.p

    def readinto(self, b):
        if self.p >= self.n:
            return 0
        d, _ = self._lit(self.p, min(self.n, self.p + len(b)) - 1)
        b[: len(d)] = d
        self.p += len(d)
        return len(d)


def archive(url):
    return zipfile.ZipFile(io.BufferedReader(Distant(url), 1 << 22))


def lignes(Z, nom, codage="utf-8"):
    with Z.open(nom) as f:
        yield from csv.DictReader(io.TextIOWrapper(f, codage, newline=""), delimiter=";")


def nombre(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def matieres(v, codes):
    """« BRIQUES - PIERRE » → (4, 1) ; « INDETERMINE » ou vide → (0, 0)."""
    L = [codes[m] for m in (v or "").split(" - ") if m in codes]
    L = [m for m in L if m != 9] + [m for m in L if m == 9]
    return (L + [0, 0])[:2]


def volet(v):
    v = v or ""
    return 0 if not v else 3 if "bscence de fermeture" in v else 2 if "roulant" in v or v.startswith("Fermeture") else 1


def centre_et_forme(wkt):
    """Polygone d'une construction (Lambert 93)."""
    import shapely
    return shapely.force_2d(shapely.from_wkt(wkt[wkt.index(";") + 1:] if wkt.startswith("SRID") else wkt))


def douteuse(annee, coeur, mitoyen, pierre, dpe_ancien, logements=0):
    """L'année donnée est-elle celle d'une rénovation ? Vrai pour une maison datée d'après 1949, serrée entre de vieilles maisons du même âge que le village.
    Contrôle sur 7 blocs avec les photos aériennes de 1950 : la photo montre déjà le bâtiment dans 88 % des cas (voir CONTRAT.md)."""
    if annee < 1949 or logements >= 6 and not pierre:
        return False
    return (coeur > 50 and (mitoyen > 35 or pierre or dpe_ancien)) or (dpe_ancien and (pierre or coeur >= 30))


def fonciers(Z):
    F = {}
    for r in lignes(Z, "csv/batiment_groupe_ffo_bat.csv"):
        F.setdefault(r["batiment_groupe_id"], (int(nombre(r["annee_construction"]) or 0), *matieres(r["mat_mur_txt"], MURS), *matieres(r["mat_toit_txt"], TOITS),
                                               int(nombre(r["nb_niveau"]) or 0), int(nombre(r["nb_log"]) or 0), USAGES.get(r["usage_niveau_1_txt"], 0)))
    return F


def diagnostics(Z):
    """Un résumé par groupe de bâtiments : année, période, balcon, côtés vitrés, surface vitrée, volets, menuiseries, plafond."""
    de = {}
    for r in lignes(Z, "csv/rel_batiment_groupe_dpe_logement.csv"):
        de.setdefault(r["identifiant_dpe"], r["batiment_groupe_id"])
    G, vus = {}, set()
    for r in lignes(Z, "csv/dpe_logement.csv"):
        i = r["identifiant_dpe"]
        g = de.get(i)
        if g is None or i in vus:
            continue
        vus.add(i)
        d = G.setdefault(g, dict(n=0, an=[], per=Counter(), bal=[], cotes=[], ferm=Counter(), men=Counter(), haut=Counter(), mur=Counter()))
        d["n"] += 1
        a = nombre(r["annee_construction_dpe"])
        if a and 1000 < a < 2100:
            d["an"].append(a)
        d["per"][r["periode_construction_dpe"]] += 1
        if r["presence_balcon"]:
            d["bal"].append(r["presence_balcon"] in VRAI)
        c = [nombre(r["surface_vitree_" + k]) for k in ("est", "nord", "ouest", "sud")]
        if any(v is not None for v in c) and sum(v or 0 for v in c) >= 2:
            d["cotes"].append([v or 0 for v in c])
        d["ferm"][volet(r["type_fermeture"])] += 1
        m = r["type_materiaux_menuiserie"] or ""
        d["men"][1 if "pvc" in m.lower() else 2 if "bois" in m.lower() else 3 if "tal" in m else 0] += 1
        h, k = r["type_plancher_haut_deperditif"] or "", r["type_adjacence_principal_plancher_haut"] or ""
        d["haut"][1 if "comble" in k or "comble" in h or "rampant" in h or "solive" in h else 2 if "dalle b" in h and k.startswith("ext") else 0] += 1
        s = r["materiaux_structure_mur_exterieur"] or ""
        d["mur"][1 if "pierre" in s else 3 if "banch" in s or s == "murs en béton" else 4 if "briques" in s else 5 if "blocs de b" in s else 6 if "bois" in s or "ossature" in s else 0] += 1
    return G


def principal(c, defaut=0):
    """Valeur la plus fréquente, l'inconnu (0) ne comptant pas."""
    c = [(n, v) for v, n in c.items() if v not in (0, "", None)]
    return max(c)[1] if c else defaut


def parcelles_publiques(DEST):
    P = {}
    Z = archive(DGFIP)
    nom = next(i.filename for i in Z.infolist() if re.search(r"NB_660\.csv$", i.filename))
    for r in csv.reader(io.TextIOWrapper(Z.open(nom), "utf-8", newline=""), delimiter=";"):
        if r[0] != "66" or not r[17].startswith("P"):          # propriétaire seulement
            continue
        g = int(r[20][:1]) if r[20][:1].isdigit() else 0
        if g in PROPRIOS:
            P["66" + r[2].strip().zfill(3) + (r[4].strip() or "000").zfill(3) + r[5].strip().zfill(2) + r[6].strip().zfill(4)] = g
    idu = np.array(sorted(P), "S14")
    np.savez_compressed(os.path.join(DEST, "parcelles_publiques.npz"), idu=idu, groupe=np.array([P[i.decode()] for i in idu], "u1"))
    dit("parcelles publiques :", len(P), dict(Counter(PROPRIOS[g] for g in P.values())))
    return P


def main(DEST):
    import shapely
    from scipy.spatial import cKDTree
    t0, sortie = time.time(), os.path.join(DEST, "batiments_reels.npz")
    version = int(hashlib.sha256(open(os.path.abspath(__file__), "rb").read()).hexdigest()[:12], 16)
    if os.path.exists(sortie) and int(np.load(sortie).get("version", 0)) == version:
        return dit("bâtiments réels : déjà calculés")
    P = parcelles_publiques(DEST)
    Z = archive(BDNB)
    F, D = fonciers(Z), diagnostics(Z)
    dit(f"fichiers fonciers {len(F)} groupes, diagnostics {len(D)} groupes, {time.time() - t0:.0f} s")
    lien, cons = {}, {}
    for r in lignes(Z, "csv/rel_batiment_groupe_bdtopo_bat.csv"):
        c = r["bdtopo_bat_cleabs"]
        if c[-16:].isdigit():
            lien.setdefault(int(c[-16:]), (r["batiment_groupe_id"], r["batiment_construction_id"]))
            cons.setdefault(r["batiment_construction_id"], None)
    for r in lignes(Z, "csv/batiment_construction.csv"):
        if r["batiment_construction_id"] in cons:
            cons[r["batiment_construction_id"]] = r["WKT"]
    geom = {k: centre_et_forme(v) for k, v in cons.items() if v}
    dit(f"{len(lien)} bâtiments BD TOPO, {len(geom)} formes, {time.time() - t0:.0f} s")
    gpar = {}
    for r in lignes(Z, "csv/rel_batiment_groupe_parcelle.csv"):
        gpar.setdefault(r["batiment_groupe_id"], []).append((r["parcelle_principale"] in VRAI, r["parcelle_id"]))
    cles = np.array(sorted(lien), "u8")
    n = len(cles)
    T = {k: np.zeros(n, t) for k, t in dict(annee="u2", source="u1", coeur="u1", mitoyen="u1", dpe_ancien="u1", douteuse="u1", mur="u1", mur2="u1", toit="u1", toit2="u1", haut="u1", niveaux="u1", logements="u2", usage="u1",
                                            principal="u1", balcon="u1", vitres="u1", vitrage="u1", volets="u1", menuiserie="u1", dpe="u1", proprio="u1", bal_oui="u1", bal_non="u1", groupe="u4").items()}
    T["balcon"][:] = T["vitres"][:] = 255
    G = np.array([geom.get(lien[c][1]) for c in cles.tolist()], object)
    aire = np.nan_to_num(shapely.area(G))
    xy = np.nan_to_num(np.column_stack([shapely.get_x(shapely.centroid(G)), shapely.get_y(shapely.centroid(G))]))
    grand = {}
    for i, c in enumerate(cles.tolist()):
        g = lien[c][0]
        if g not in grand or aire[i] > aire[grand[g]]:
            grand[g] = i
    rang = {g: k + 1 for k, g in enumerate(sorted(grand))}
    for i, c in enumerate(cles.tolist()):
        g = lien[c][0]
        f, d = F.get(g), D.get(g)
        T["principal"][i], T["groupe"][i] = grand[g] == i, rang[g]
        if f:
            T["annee"][i], T["source"][i] = (f[0], 1) if 1000 < f[0] < 2100 else (0, 0)
            for k, v in zip(("mur", "mur2", "toit", "toit2", "niveaux", "logements", "usage"), f[1:]):
                T[k][i] = min(v, 255 if k != "logements" else 60000)
        if d:
            T["dpe"][i] = min(255, d["n"])
            per = principal(d["per"], "")
            T["dpe_ancien"][i] = per == "avant 1948"
            if not T["annee"][i]:
                if d["an"]:
                    T["annee"][i], T["source"][i] = int(np.median(d["an"])), 2
                elif per in MILIEU:
                    T["annee"][i], T["source"][i] = MILIEU[per], 3
            if d["bal"]:
                T["balcon"][i] = any(d["bal"])
                T["bal_oui"][i], T["bal_non"][i] = min(255, sum(d["bal"])), min(255, len(d["bal"]) - sum(d["bal"]))
            if d["cotes"]:
                v = np.array(d["cotes"])
                T["vitres"][i] = sum(1 << k for k in range(4) if v[:, k].max() >= 0.3)
                T["vitrage"][i] = min(255, round(float(v.sum(1).mean())))
            T["volets"][i], T["menuiserie"][i], T["haut"][i] = principal(d["ferm"]), principal(d["men"]), principal(d["haut"])
            if T["mur"][i] in (0, 9):
                m = principal(d["mur"])
                if m:
                    T["mur"][i], T["mur2"][i] = m, T["mur"][i]
        L = sorted(gpar.get(g, []), reverse=True)
        T["proprio"][i] = next((P[q] for _, q in L[:1] if q in P), 0)
    # voisins : part de maisons d'avant 1949 autour, contour partagé
    K = np.flatnonzero((T["annee"] > 0) & (aire > 40))
    dist, j = cKDTree(xy[K]).query(xy, k=11, distance_upper_bound=400, workers=-1)
    an = np.r_[T["annee"][K], 0][j]
    moi = np.r_[K, -1][j] == np.arange(n)[:, None]
    w = np.where(np.isfinite(dist) & ~moi, 1 / (dist + 5), 0)
    T["coeur"] = np.round(100 * (w * (an < 1949)).sum(1) / np.maximum(w.sum(1), 1e-9)).astype("u1")
    ok = np.flatnonzero(aire > 0)
    A = shapely.STRtree(G[ok])
    a, b = A.query(G[ok], predicate="dwithin", distance=0.4)
    a, b = ok[a[a != b]], ok[b[a != b]]
    lg = shapely.length(shapely.intersection(shapely.boundary(G[a]), shapely.buffer(G[b], 0.4, quad_segs=2)))
    mit = np.bincount(a, lg, n) / np.maximum(np.nan_to_num(shapely.length(G)), 1e-6)
    T["mitoyen"] = np.round(100 * np.clip(mit, 0, 1)).astype("u1")
    pierre = np.isin(T["mur"], (1, 2)) | np.isin(T["mur2"], (1, 2))
    for i in np.flatnonzero(T["annee"] >= 1949):
        T["douteuse"][i] = douteuse(int(T["annee"][i]), int(T["coeur"][i]), int(T["mitoyen"][i]), bool(pierre[i]), bool(T["dpe_ancien"][i]), int(T["logements"][i]))
    np.savez_compressed(sortie, version=version, cle=cles, **T)
    q = aire > 40
    part = lambda m: f"{100 * float(np.mean(m[q])):.1f} %"
    dit(f"{n} bâtiments, dont {int(q.sum())} de plus de 40 m2 ; date {part(T['annee'] > 0)}, mur {part(~np.isin(T['mur'], (0, 9)))}, toit {part(~np.isin(T['toit'], (0, 9)))}, balcon {part(T['balcon'] < 255)}, côtés vitrés {part(T['vitres'] < 255)}, "
        f"volets {part(T['volets'] > 0)}, terrain public {part(np.isin(T['proprio'], (1, 2, 3, 4, 9)))}, date de rénovation {part(T['douteuse'] > 0)}")
    dit(f"batiments_reels.npz {os.path.getsize(sortie) / 1e6:.1f} Mo, parcelles_publiques.npz {os.path.getsize(os.path.join(DEST, 'parcelles_publiques.npz')) / 1e6:.2f} Mo, {time.time() - t0:.0f} s")
    # matière des murs d'avant 1949 par carré de 20 km : sert à régler l'habitude du territoire
    v = (T["annee"] > 0) & (T["annee"] < 1949) & q
    for X, Y in sorted({(int(x // 20000), int(y // 20000)) for x, y in xy[v]}):
        m = v & (xy[:, 0] // 20000 == X) & (xy[:, 1] // 20000 == Y)
        if m.sum() > 150:
            dit(f"  carré {X * 20}_{Y * 20} km : {int(m.sum())} anciens ;", {k: round(float(np.mean(T["mur"][m] == c)), 2) for k, c in MURS.items()}, "inconnu", round(float(np.mean(T["mur"][m] == 0)), 2), "seconde matière", dict(Counter(T["mur2"][m].tolist()).most_common(4)))


if __name__ == "__main__":
    main(os.path.abspath(sys.argv[1]))
