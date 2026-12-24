"""Contrôle des blocs calculés.
verifie.py <dossier d'un bloc> <fiche.json> [secondes]       relit d.bin, n.bin, l.bin et p.jpg d'un bloc et écrit sa fiche (appelé par lot.sh)
verifie.py --reste <journaux> <artefacts.json> <blocs...>    liste les blocs demandés à refaire : sans fiche correcte, ou dont l'artefact a disparu
verifie.py --complet <journaux> <artefacts.json> <sortie.json> <blocs...>
    journaux : <numéro du calcul>/<journaux-X>/<bloc>.json, du plus ancien calcul au plus récent ; artefacts.json : {calcul: {nom: octets}}.
    Dit ce qui manque, où prendre chaque bloc, le poids total et une répartition en 6 sites. Code de sortie 1 s'il manque un bloc."""
import collections, glob, gzip, json, os, struct, subprocess, sys, tempfile

OCTETS = dict(i8=1, u8=1, i16=2, u16=2, i32=4, u32=4, f32=4)
SITES, PLAFOND = 6, 950e6


def conteneur(f):
    """En-tête JSON du fichier ; erreur si le fichier est tronqué ou si un tableau sort de ses bornes."""
    b = gzip.decompress(open(f, "rb").read())
    n = struct.unpack("<I", b[:4])[0]
    j = json.loads(b[4:4 + n])
    place = len(b) - (4 + n + 3) // 4 * 4

    def vois(o):
        if isinstance(o, list) and len(o) in (3, 4) and isinstance(o[2], str) and o[2] in OCTETS:
            if o[0] < 0 or o[0] + o[1] * OCTETS[o[2]] > place:
                raise ValueError(f"tableau hors du fichier : {o}")
        elif isinstance(o, dict):
            for v in o.values():
                vois(v)
        elif isinstance(o, list) and o and isinstance(o[0], (list, dict)):
            for v in o:
                vois(v)

    vois(j)
    for c in j.get("couches", []):
        nt = sum(t[2] for t in c["t"])
        if c["r"][1] != 3 * nt:
            raise ValueError(f"couche {c['nom']} incomplète")
    return j


MESURE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "essais", "mesures", "murs_sur_route.mjs")
COMPTEURS = ("clôture sur route", "clôture sur chemin", "portail", "ouvrage", "talus ou trottoir", "bâtiment", "clôture en travers du goudron")


def sur_la_route(dossier):
    """Ce qui barre une surface roulable, relu dans les fichiers du bloc (v2/essais/mesures/murs_sur_route.mjs) : {compteur: nombre d'endroits}, et où."""
    with tempfile.TemporaryDirectory() as t:
        d, b = os.path.split(os.path.abspath(dossier.rstrip("/")))
        r = subprocess.run(["node", MESURE, d, t, b], capture_output=True, text=True, timeout=600)
        f = os.path.join(t, b + ".json")
        if not os.path.exists(f):
            raise RuntimeError((r.stdout + r.stderr)[-300:])
        j = json.load(open(f))
    n, ou = collections.Counter({k: 0 for k in COMPTEURS}), []
    for q in j["touches"]:
        if q["coupe"] and q["quoi"].startswith("maison"):       # vue de loin seulement : comptée, jamais heurtée
            n["maison simplifiée du lointain"] += 1
        elif q["coupe"] and q["quoi"] != "case":
            k = q["quoi"] if q["quoi"] != "clôture" else "clôture sur chemin" if q["route"]["n"] >= 5 else "clôture sur route"
            n["talus ou trottoir" if k == "muret de bord" else k] += 1; ou.append(f"{k} {q['x']} {q['y']}")
    n["clôture en travers du goudron"] = round(j["stats"]["bitume_m"])
    return dict(n), ou


def fiche(dossier, sortie, secondes=0):
    f = dict(bloc=os.path.basename(dossier.rstrip("/")), secondes=int(secondes), octets={}, defauts=[])
    for nom in ("d.bin", "n.bin", "l.bin", "p.jpg"):
        p = os.path.join(dossier, nom)
        try:
            f["octets"][nom] = os.path.getsize(p)
            if nom == "p.jpg":
                from PIL import Image
                with Image.open(p) as im:
                    im.load()
                    if im.size != (1024, 1024):
                        raise ValueError(f"image de {im.size}")
            else:
                j = conteneur(p)
                if nom == "d.bin":
                    f["triangles"] = {c["nom"]: sum(t[2] for t in c["t"]) for c in j["couches"]}
                    f["defauts"] += [f"module en échec : {r}" for r in j.get("rates", [])]
        except Exception as e:
            f["defauts"].append(f"{nom} : {e}")
    if not f["defauts"]:                                         # rien sur la route (alex, 24/12/2026) : un bloc où quelque chose coupe une rue est refusé
        try:
            f["route"], ou = sur_la_route(dossier)
            f["defauts"] += [f"en travers d'une chaussée : {q}" for q in ou[:12]] + ([f"{len(ou)} objets en travers en tout"] if len(ou) > 12 else [])
        except Exception as e:
            f["defauts"].append(f"comptage des murs sur la route impossible : {e}")
    json.dump(f, open(sortie, "w"), ensure_ascii=False)
    print("contrôle :", "bon" if not f["defauts"] else f["defauts"])
    return not f["defauts"]


def lis_fiches(journaux):
    """{bloc: (calcul, paquet, fiche)} : la dernière fiche correcte, à défaut la dernière tout court."""
    res = {}
    for p in sorted(glob.glob(os.path.join(journaux, "*", "journaux-*", "*.json")), key=lambda p: int(p.split(os.sep)[-3])):
        run, paquet = p.split(os.sep)[-3], p.split(os.sep)[-2].replace("journaux-", "blocs-")
        f = json.load(open(p))
        if f["bloc"] not in res or not f["defauts"] or res[f["bloc"]][2]["defauts"]:
            res[f["bloc"]] = (run, paquet, f)
    return res


def reste(journaux, artefacts, blocs):
    F, A = lis_fiches(journaux), json.load(open(artefacts))
    return [b for b in blocs if b not in F or F[b][2]["defauts"] or F[b][1] not in A.get(F[b][0], {})]


def complet(journaux, artefacts, sortie, blocs):
    F, A = lis_fiches(journaux), json.load(open(artefacts))
    bons, mauvais = {}, {}
    for b in blocs:
        if b not in F:
            mauvais[b] = "jamais calculé, ou en échec (voir son journal)"
            continue
        run, paquet, f = F[b]
        if f["defauts"]:
            mauvais[b] = " ; ".join(f["defauts"])
        elif paquet not in A.get(run, {}):
            mauvais[b] = f"l'artefact {paquet} du calcul {run} manque"
        else:
            bons[b] = dict(calcul=run, artefact=paquet, octets=sum(f["octets"].values()))
    gros = [f"{n} ({o / 1e9:.2f} Go)" for r in A.values() for n, o in r.items() if o > 1.9e9]
    total = sum(v["octets"] for v in bons.values())
    # six sites à peu près égaux, blocs voisins ensemble
    n, sites, poids = 0, {}, [0] * SITES
    for b in sorted(bons):
        sites[b] = min(SITES - 1, int(n / max(total, 1) * SITES))
        poids[sites[b]] += bons[b]["octets"]
        n += bons[b]["octets"]
    json.dump(dict(blocs=bons, manquants=mauvais, sites=sites, poids=poids), open(sortie, "w"), ensure_ascii=False, indent=1)
    print(f"{len(bons)} blocs bons sur {len(blocs)} demandés, {total / 1e6:.0f} Mo, {total / max(len(bons), 1) / 1e6:.2f} Mo par bloc")
    for k in ("d.bin", "n.bin", "l.bin", "p.jpg"):
        L = sorted(F[b][2]["octets"].get(k, 0) / 1e6 for b in bons)
        if L:
            print(f"  {k} : moyenne {sum(L) / len(L):.2f} Mo, médiane {L[len(L) // 2]:.2f}, le plus lourd {L[-1]:.2f}")
    r = collections.Counter()
    for b in blocs:
        if b in F:
            r.update(F[b][2].get("route", {}))
    if r:
        print("  sur la route :", ", ".join(f"{k} {v}" for k, v in r.items()))
    if bons:
        print("  sites :", ", ".join(f"{p / 1e6:.0f} Mo" for p in poids), "" if max(poids) < PLAFOND else "TROP LOURD")
    vides = [b for b in sorted(bons) if sum(F[b][2].get("triangles", {}).values()) < 3000]
    if vides:
        print(f"  à regarder, {len(vides)} blocs presque vides (pleine mer, ou données absentes) :", " ".join(vides))
    for g in gros:
        print("ARTEFACT TROP GROS :", g)
    if mauvais:
        print(f"MANQUE {len(mauvais)} BLOCS :")
        for b, r in sorted(mauvais.items()):
            print(f"  {b} : {r}")
        print("Reprise : relancer le même calcul avec precedent =", " ".join(sorted(A, key=int)))
    return not mauvais and not gros and max(poids) < PLAFOND


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "--reste":
        print(" ".join(reste(a[1], a[2], a[3:])))
    elif a[0] == "--complet":
        sys.exit(0 if complet(a[1], a[2], a[3], a[4:]) else 1)
    else:
        sys.exit(0 if fiche(*a[:3]) else 1)
