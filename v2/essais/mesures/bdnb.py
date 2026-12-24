"""Mesure : que vaut la Base nationale des bâtiments (BDNB, dép. 66) pour habiller les façades du jeu ?
Usage (machine GitHub) : pip install pandas scikit-learn && python v2/essais/mesures/bdnb.py communs sortie ix_iy ...
1. remplissage des colonnes utiles sur tout le département ; 2. appariement avec les bâtiments BD TOPO des blocs demandés (cleabs, RNB) et années gagnées ;
3. référence statistique : balcons, terrasses, vitrages, volets par époque et type d'après les diagnostics énergétiques ; 4. époque devinée quand la date manque : règle du jeu contre un modèle appris.
Sorties : sortie/bdnb.json (chiffres), sortie/bati_<bloc>.csv (une ligne par bâtiment du bloc)."""
import json, os, sys, urllib.request, zipfile
import numpy as np, pandas as pd, shapely
from shapely.geometry import shape
from shapely.strtree import STRtree

URL = "https://open-data.s3.fr-par.scw.cloud/bdnb_millesime_2025-07-a/millesime_2025-07-a_dep66/open_data_millesime_2025-07-a_dep66_csv.zip"
RAC = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
sys.path.insert(0, RAC)
COM, SORTIE, BLOCS = sys.argv[1], sys.argv[2], sys.argv[3:]
TMP = os.environ.get("RUNNER_TEMP", "/tmp")
os.makedirs(SORTIE, exist_ok=True)
RES = {}


def dit(*a):
    print(*a, flush=True)


def lit(nom, cols=None):
    with Z.open(f"csv/{nom}.csv") as f:
        return pd.read_csv(f, sep=";", usecols=cols, dtype=str, on_bad_lines="skip", low_memory=False)


f = os.path.join(TMP, "bdnb66.zip")
if not os.path.exists(f):
    urllib.request.urlretrieve(URL, f)
Z = zipfile.ZipFile(f)

# ---------- 1. remplissage sur le département ----------
ffo = lit("batiment_groupe_ffo_bat", ["batiment_groupe_id", "nb_niveau", "annee_construction", "usage_niveau_1_txt", "mat_mur_txt", "mat_toit_txt", "nb_log"]).drop_duplicates("batiment_groupe_id").set_index("batiment_groupe_id")
rel = lit("rel_batiment_groupe_bdtopo_bat", ["bdtopo_bat_cleabs", "batiment_groupe_id"])
grp = lit("batiment_groupe", ["batiment_groupe_id"])
rep = lit("batiment_groupe_dpe_representatif_logement", ["batiment_groupe_id"])
DC = ["identifiant_dpe", "type_dpe", "type_batiment_dpe", "periode_construction_dpe", "annee_construction_dpe", "nombre_niveau_immeuble", "type_vitrage", "type_materiaux_menuiserie", "type_fermeture", "surface_vitree_nord", "surface_vitree_sud",
      "surface_vitree_ouest", "surface_vitree_est", "presence_balcon", "pourcentage_surface_baie_vitree_exterieur", "materiaux_structure_mur_exterieur", "surface_mur_exterieur", "type_plancher_haut_deperditif", "type_adjacence_principal_plancher_haut", "plusieurs_facade_exposee", "traversant"]
dpe = lit("dpe_logement", DC).drop_duplicates("identifiant_dpe").set_index("identifiant_dpe")
rd = lit("rel_batiment_groupe_dpe_logement", ["batiment_groupe_id", "identifiant_dpe", "fiabilite_geocodage", "type_appariement"])
rnb = lit("rel_batiment_construction_rnb", ["rnb_id", "batiment_construction_id"])
rel_c = lit("rel_batiment_groupe_bdtopo_bat", ["batiment_construction_id", "batiment_groupe_id"]).drop_duplicates("batiment_construction_id").set_index("batiment_construction_id")["batiment_groupe_id"]
n = len(grp)
indet = lambda s: s.notna() & ~s.fillna("").str.contains("INDETERMINE|^AUTRES$|^$", regex=True)
R = dict(groupes=n, batiments_bdtopo_relies=len(rel), fichiers_fonciers=dict(lignes=len(ffo), annee=int(ffo.annee_construction.notna().sum()), nb_niveau=int(ffo.nb_niveau.notna().sum()), mur=int(indet(ffo.mat_mur_txt).sum()), toit=int(indet(ffo.mat_toit_txt).sum())),
         dpe=dict(diagnostics=len(dpe), groupes_avec=int(rd.batiment_groupe_id.nunique()), representatifs=len(rep), rempli={c: round(float(dpe[c].notna().mean()), 3) for c in DC[1:]}))
R["usage"] = ffo.usage_niveau_1_txt.value_counts().to_dict()
R["mur_txt"] = ffo.mat_mur_txt.value_counts().head(15).to_dict()
R["toit_txt"] = ffo.mat_toit_txt.value_counts().head(12).to_dict()
RES["departement"] = R
dit(json.dumps(R, ensure_ascii=False, indent=1))

# ---------- 3. référence statistique d'après les diagnostics ----------
d = rd.merge(dpe, left_on="identifiant_dpe", right_index=True).merge(ffo, left_on="batiment_groupe_id", right_index=True, how="left")
an = pd.to_numeric(d.annee_construction, errors="coerce")
per = d.periode_construction_dpe
d["ep"] = np.select([(an < 1949) | an.isna() & (per == "avant 1948"), (an < 1990) | an.isna() & per.isin(["1948-1974", "1975-1977", "1978-1982", "1983-1988"]), (an < 2012) | an.isna() & per.isin(["1989-2000", "2001-2005", "2006-2012"]), (an >= 2012) | per.isin(["2013-2021", "après 2021"])],
                    ["ancien", "moderne", "recent", "contemporain"], "?")
d["genre"] = np.where(d.type_batiment_dpe.fillna("").str.contains("maison"), "maison", "collectif")
d["bal"] = d.presence_balcon.map({"True": 1, "t": 1, "true": 1, "1": 1, "1.0": 1, "False": 0, "f": 0, "false": 0, "0": 0, "0.0": 0})
d["vit"] = pd.to_numeric(d.pourcentage_surface_baie_vitree_exterieur, errors="coerce")
for c in ("nord", "sud", "ouest", "est"):
    d["v_" + c] = pd.to_numeric(d["surface_vitree_" + c], errors="coerce")
d["smur"] = pd.to_numeric(d.surface_mur_exterieur, errors="coerce")
dit("valeurs brutes presence_balcon", d.presence_balcon.value_counts(dropna=False).to_dict())
REF = {}
for (g, e), k in d.groupby(["genre", "ep"]):
    v = k[["v_nord", "v_sud", "v_ouest", "v_est"]]
    m = v.notna().any(axis=1)
    v0 = v[m].fillna(0)
    o = dict(n=len(k), balcon=round(float(k.bal.mean()), 3), n_balcon_connu=int(k.bal.notna().sum()), vitrage_pct_median=round(float(k.vit.median()), 3), orientations_sans_vitrage=round(float((v0 < 0.3).sum(axis=1).mean()), 2),
             vitree_m2_median=round(float(v0.sum(axis=1).median()), 1), haut=k.type_plancher_haut_deperditif.value_counts(normalize=True).head(5).round(3).to_dict(), haut_contact=k.type_adjacence_principal_plancher_haut.value_counts(normalize=True).head(4).round(3).to_dict(),
             fermeture=k.type_fermeture.str[:60].value_counts(normalize=True).head(6).round(3).to_dict(), menuiserie=k.type_materiaux_menuiserie.value_counts(normalize=True).head(4).round(3).to_dict(), mur=k.materiaux_structure_mur_exterieur.value_counts(normalize=True).head(5).round(3).to_dict())
    REF[f"{g} {e}"] = o
RES["reference_dpe"] = REF
dit(json.dumps(REF, ensure_ascii=False, indent=1))

# ---------- 2. appariement avec les bâtiments du jeu ----------
os.environ["DONNEES"] = os.path.join(TMP, "bt")
os.makedirs(os.environ["DONNEES"], exist_ok=True)
import fetch  # noqa: E402
par_cle = rel.drop_duplicates("bdtopo_bat_cleabs").set_index("bdtopo_bat_cleabs")["batiment_groupe_id"]
par_rnb = rnb.assign(g=rnb.batiment_construction_id.map(rel_c)).dropna(subset=["g"]).drop_duplicates("rnb_id").set_index("rnb_id")["g"]
psit = lit("parcelle_sitadel", ["parcelle_id", "annee_construction_obsolete", "nouvelle_construction", "annee_premiere_dau_identifiee", "annee_derniere_dau_identifiee"]).drop_duplicates("parcelle_id").set_index("parcelle_id")
rgp = lit("rel_batiment_groupe_parcelle", ["batiment_groupe_id", "parcelle_id", "parcelle_principale"])
# année d'après un permis « nouveau bâtiment exclusif » sur la parcelle du bâtiment
pn = rgp.merge(psit[psit.nouvelle_construction.fillna("").str.contains("exclusif")], left_on="parcelle_id", right_index=True)
permis = pd.to_numeric(pn.annee_derniere_dau_identifiee, errors="coerce").groupby(pn.batiment_groupe_id).max()
dg = d.assign(a=pd.to_numeric(d.annee_construction_dpe, errors="coerce")).sort_values("date" if "date" in d else "identifiant_dpe").groupby("batiment_groupe_id").agg(a_dpe=("a", "median"), per=("periode_construction_dpe", "first"), balcon=("bal", "mean"), vit=("vit", "median"), ferm=("type_fermeture", "first"), menuis=("type_materiaux_menuiserie", "first"), haut=("type_plancher_haut_deperditif", "first"), contact=("type_adjacence_principal_plancher_haut", "first"), nord=("v_nord", "mean"), sud=("v_sud", "mean"), ouest=("v_ouest", "mean"), est=("v_est", "mean"))
EP = lambda a: "ancien" if a < 1949 else "moderne" if a < 1990 else "recent" if a < 2012 else "contemporain"
MIL = {"avant 1948": 1920, "1948-1974": 1965, "1975-1977": 1976, "1978-1982": 1980, "1983-1988": 1986, "1989-2000": 1995, "2001-2005": 2003, "2006-2012": 2008, "2013-2021": 2016, "après 2021": 2022}
tous = []
for bloc in BLOCS:
    ix, iy = map(int, bloc.split("_"))
    F = fetch.wfs("BDTOPO_V3:batiment", bbox=[ix * 2000 - 150, iy * 2000 - 150, ix * 2000 + 2150, iy * 2000 + 2150], name="b_" + bloc)
    L = []
    for o in F:
        p, g = o["properties"], shapely.force_2d(shape(o["geometry"]))
        c = g.representative_point()
        a = str(p.get("date_d_apparition") or "")[:4]
        r = [x for x in str(p.get("identifiants_rnb") or "").replace("/", ",").split(",") if x]
        L.append(dict(bloc=bloc, cleabs=p["cleabs"], x=c.x, y=c.y, aire=g.area, per=g.length, somm=len(shapely.get_coordinates(g)), h=float(p.get("hauteur") or 0), usage=p.get("usage_1"), nature=p.get("nature"), etages=p.get("nombre_d_etages"), logts=p.get("nombre_de_logements") or 0,
                      a_topo=int(a) if a.isdigit() and 1000 < int(a) < 2100 else None, mur=str(p.get("materiaux_des_murs") or ""), toit=str(p.get("materiaux_de_la_toiture") or ""), rnb=r[0] if r else None, leger=bool(p.get("construction_legere")), g=g))
    T = pd.DataFrame(L)
    G = T.g.tolist()
    tr = STRtree(G)
    mit = []
    for i, g in enumerate(G):
        v = [G[j] for j in tr.query(g.buffer(0.4)) if j != i]
        mit.append(shapely.intersection(g.boundary, shapely.union_all(v).buffer(0.4)).length / g.length if v else 0)
    T["mitoyen"] = mit
    T["grp_cle"] = T.cleabs.map(par_cle)
    T["grp_rnb"] = T.rnb.map(par_rnb)
    T["grp"] = T.grp_cle.fillna(T.grp_rnb)
    T["a_ffo"] = pd.to_numeric(T.grp.map(ffo.annee_construction), errors="coerce")
    T["niv_ffo"], T["mur_ffo"], T["toit_ffo"], T["usage_ffo"] = (T.grp.map(ffo[c]) for c in ("nb_niveau", "mat_mur_txt", "mat_toit_txt", "usage_niveau_1_txt"))
    T["a_permis"] = T.grp.map(permis)
    T = T.join(dg.rename(columns={"per": "per_dpe"}), on="grp")
    T["a_dpe2"] = T.a_dpe.fillna(T.per_dpe.map(MIL))
    T["dedans"] = T.x.between(ix * 2000, ix * 2000 + 2000, inclusive="left") & T.y.between(iy * 2000, iy * 2000 + 2000, inclusive="left")
    D = T[T.dedans]
    sel = {"tous": D, "plus de 40 m2": D[D.aire > 40], "résidentiel": D[D.usage == "Résidentiel"]}
    RES[bloc] = {}
    for k, q in sel.items():
        m = q.a_topo.notna() & q.a_ffo.notna()
        RES[bloc][k] = dict(n=len(q), relie_cleabs=round(float(q.grp_cle.notna().mean()), 3), relie_rnb=round(float(q.grp_rnb.notna().mean()), 3), relie=round(float(q.grp.notna().mean()), 3), date_topo=round(float(q.a_topo.notna().mean()), 3), date_ffo=round(float(q.a_ffo.notna().mean()), 3),
                            date_topo_ou_ffo=round(float((q.a_topo.notna() | q.a_ffo.notna()).mean()), 3), date_avec_dpe=round(float((q.a_topo.notna() | q.a_ffo.notna() | q.a_dpe2.notna()).mean()), 3), date_avec_permis=round(float((q.a_topo.notna() | q.a_ffo.notna() | q.a_dpe2.notna() | q.a_permis.notna()).mean()), 3),
                            accord_10ans=round(float((q.a_topo[m] - q.a_ffo[m]).abs().le(10).mean()), 3) if m.any() else None, accord_epoque=round(float((q.a_topo[m].map(EP) == q.a_ffo[m].map(EP)).mean()), 3) if m.any() else None,
                            dpe=round(float(q.per_dpe.notna().mean()), 3), balcon_connu=round(float(q.balcon.notna().mean()), 3), mur_topo=round(float(q.mur.str[:1].isin(list("123456")).mean()), 3), mur_ffo=round(float(indet(q.mur_ffo).mean()), 3), toit_topo=round(float(q.toit.str[:1].isin(list("1234")).mean()), 3), toit_ffo=round(float(indet(q.toit_ffo).mean()), 3),
                            fermeture=round(float(q.ferm.notna().mean()), 3))
    dit(bloc, json.dumps(RES[bloc], ensure_ascii=False))
    T.drop(columns=["g"]).to_csv(os.path.join(SORTIE, f"bati_{bloc}.csv"), index=False)
    tous.append(T)

# ---------- 4. époque quand la date manque ----------
from scipy.spatial import cKDTree
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import GroupKFold
A = pd.concat(tous, ignore_index=True)
A["vrai"] = A.a_topo.fillna(A.a_ffo)
P = A[["x", "y"]].to_numpy()
V = A.vrai.to_numpy()
ok = ~np.isnan(V)
K = np.flatnonzero(ok & (A.aire > 40).to_numpy())
arbre = cKDTree(P[K])
jeu, feat = [], []
for i in range(len(A)):
    ds, js = arbre.query(P[i], k=13)
    m = (K[js] != i) & (A.grp.to_numpy()[K[js]] != A.grp.iat[i])      # ni lui-même ni un bâtiment du même groupe : la date serait la même
    ds, js = ds[m][:10], K[js[m]][:10]
    pr = js[ds < 45]
    jeu.append(np.median(V[pr]) if len(pr) >= 2 else (1900 if A.mitoyen.iat[i] > 0.35 and A.aire.iat[i] < 300 else 1975))
    w = 1 / (ds + 5)
    y = V[js]
    feat.append([*(y[:5] if len(y) >= 5 else [1975] * 5), np.median(y), (w * y).sum() / w.sum(), (w * (y < 1949)).sum() / w.sum(), (w * (y >= 1990)).sum() / w.sum(), ds[0], ds[4], np.std(y)])
C = np.column_stack([A.aire, A.per ** 2 / A.aire, A.somm, A.h, A.mitoyen, A.etages.fillna(-1).astype(float), A.logts.astype(float), A.usage.eq("Résidentiel"), A.leger, np.array(feat)])
E = np.array([EP(a) if a == a else "" for a in V])
J = np.array([EP(a) for a in jeu])
S = np.flatnonzero(ok & (A.aire > 40).to_numpy() & (A.usage == "Résidentiel").to_numpy() & A.dedans.to_numpy())
grp = (P[:, 0] // 200).astype(int) * 100000 + (P[:, 1] // 200).astype(int)      # validation par carrés de 200 m
pred = np.empty(len(A), object)
for tr_, te in GroupKFold(5).split(C[S], E[S], grp[S]):
    r = RandomForestClassifier(400, min_samples_leaf=3, n_jobs=-1, random_state=1, class_weight="balanced_subsample").fit(C[S][tr_], E[S][tr_])
    pred[S[te]] = r.predict(C[S][te])
o = dict(n=len(S), regle_du_jeu=round(float((J[S] == E[S]).mean()), 3), modele=round(float((pred[S] == E[S]).mean()), 3), ancien_ou_non_jeu=round(float(((J[S] == "ancien") == (E[S] == "ancien")).mean()), 3), ancien_ou_non_modele=round(float(((pred[S] == "ancien") == (E[S] == "ancien")).mean()), 3), par_bloc={})
for b in BLOCS:
    s = S[(A.bloc.to_numpy()[S] == b)]
    o["par_bloc"][b] = dict(n=len(s), jeu=round(float((J[s] == E[s]).mean()), 3), modele=round(float((pred[s] == E[s]).mean()), 3), parts=pd.Series(E[s]).value_counts(normalize=True).round(3).to_dict())
o["confusion_jeu"] = pd.crosstab(E[S], J[S]).to_dict("index")
o["confusion_modele"] = pd.crosstab(E[S], pred[S].astype(str)).to_dict("index")
RES["epoque"] = o
dit(json.dumps(o, ensure_ascii=False, indent=1))
json.dump(RES, open(os.path.join(SORTIE, "bdnb.json"), "w"), ensure_ascii=False, indent=1)
