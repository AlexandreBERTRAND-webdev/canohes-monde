"""Ce que la Base nationale des bâtiments (BDNB, CSTB, licence ouverte) dit des toits du département.
Usage : python v2/essais/mesures/bdnb_toits.py <sortie>
Télécharge le CSV du 66 (323 Mo), liste les tables et colonnes qui parlent de toit, mesure leur remplissage et écrit <sortie>/bdnb_toits.csv.gz
(une ligne par groupe de bâtiments : matière, année, plancher haut, identifiants BD TOPO)."""
import csv, gzip, io, os, re, sys, urllib.request, zipfile
from collections import Counter

URL = "https://open-data.s3.fr-par.scw.cloud/bdnb_millesime_2025-07-a/millesime_2025-07-a_dep66/open_data_millesime_2025-07-a_dep66_csv.zip"
MOTS = re.compile(r"toit|plancher_haut|terrasse|balcon|combles|mat_mur|annee_construction|nb_niveau|vitrage|materiau", re.I)
csv.field_size_limit(1 << 30)


def main():
    sortie = sys.argv[1]
    os.makedirs(sortie, exist_ok=True)
    f = os.path.join(os.environ.get("RUNNER_TEMP", sortie), "bdnb66.zip")
    urllib.request.urlretrieve(URL, f)
    Z = zipfile.ZipFile(f)
    garde = {}
    for n in Z.namelist():
        if not n.endswith(".csv"):
            continue
        with Z.open(n) as s:
            r = csv.reader(io.TextIOWrapper(s, "utf-8", newline=""), delimiter=",")
            tete = next(r)
            if len(tete) == 1:
                s.close()
                r = csv.reader(io.TextIOWrapper(Z.open(n), "utf-8", newline=""), delimiter=";")
                tete = next(r)
            cols = [i for i, c in enumerate(tete) if MOTS.search(c)]
            nom = os.path.basename(n)[:-4]
            if not cols and nom not in ("rel_batiment_groupe_bdtopo_bat", "batiment_construction", "batiment_groupe"):
                print(nom, "colonnes :", len(tete), "(rien sur les toits)")
                continue
            vus, tot = [Counter() for _ in cols], 0
            cle = tete.index("batiment_groupe_id") if "batiment_groupe_id" in tete else None
            relie = nom in ("batiment_groupe_ffo_bat", "batiment_groupe_dpe_representatif_logement", "batiment_groupe_bdtopo_bat")
            for l in r:
                tot += 1
                for k, i in enumerate(cols):
                    if l[i] not in ("", "NULL", "\\N"):
                        vus[k][l[i][:60]] += 1
                if relie and cle is not None:
                    d = garde.setdefault(l[cle], {})
                    for i in cols:
                        d[f"{nom[16:]}.{tete[i]}"] = l[i]
            print(f"\n== {nom} : {tot} lignes ; colonnes : {', '.join(tete)[:1500]}")
            for k, i in enumerate(cols):
                print(f"   {tete[i]} : rempli {sum(vus[k].values()) / max(1, tot):.1%} ; {vus[k].most_common(14)}")
            sys.stdout.flush()
    # lien entre groupe BDNB et bâtiment BD TOPO
    lien = {}
    for n in Z.namelist():
        if os.path.basename(n) == "batiment_construction.csv":
            for sep in ",;":
                r = csv.DictReader(io.TextIOWrapper(Z.open(n), "utf-8", newline=""), delimiter=sep)
                if len(r.fieldnames) > 1:
                    break
            print("\nbatiment_construction :", r.fieldnames)
            for l in r:
                lien.setdefault(l.get("batiment_groupe_id"), []).append(l.get("batiment_construction_id") or "")
    noms = sorted({c for d in garde.values() for c in d})
    with gzip.open(os.path.join(sortie, "bdnb_toits.csv.gz"), "wt", newline="") as s:
        w = csv.writer(s)
        w.writerow(["batiment_groupe_id", "constructions"] + noms)
        for g, d in garde.items():
            w.writerow([g, "|".join(lien.get(g, []))] + [d.get(c, "") for c in noms])
    os.remove(f)


if __name__ == "__main__":
    main()
