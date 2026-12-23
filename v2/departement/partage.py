"""Répartit les blocs calculés entre plusieurs sites GitHub Pages (moins de 1 Go chacun).

python v2/departement/partage.py <dossier des blocs> <nombre de sites> <modèle d'adresse avec {k}> <zones.json> [<k> <dossier du site k>]

Le partage ne dépend que des noms et des poids : chaque dépôt le refait de son côté et trouve le même.
Avec <k> et <dossier>, les blocs du site k y sont déplacés.
"""
import json
import os
import shutil
import sys

LIMITE = 950 * 1024 * 1024


def poids(d):
    return sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(d) for f in fs)


def partage(dossier, n):
    blocs = {b: poids(os.path.join(dossier, b)) for b in os.listdir(dossier) if os.path.isfile(os.path.join(dossier, b, "d.bin"))}
    total, sites = [0] * n, {}
    for b in sorted(blocs, key=lambda b: (-blocs[b], b)):
        k = min(range(n), key=lambda i: (total[i], i))
        sites[b] = k
        total[k] += blocs[b]
    return dict(sorted(sites.items())), total


if __name__ == "__main__":
    dossier, n, modele, sortie = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4]
    sites, total = partage(dossier, n)
    print(f"{len(sites)} blocs, {sum(total) / 1048576:.0f} Mo :", ", ".join(f"{t / 1048576:.0f}" for t in total))
    if max(total) > LIMITE:
        sys.exit("un site dépasse 950 Mo : augmenter le nombre de sites")
    json.dump({"bases": [modele.replace("{k}", str(i + 1)) for i in range(n)], "blocs": sites}, open(sortie, "w"))
    if len(sys.argv) > 6:
        k, cible = int(sys.argv[5]) - 1, sys.argv[6]
        os.makedirs(cible, exist_ok=True)
        for b, i in sites.items():
            if i == k:
                shutil.move(os.path.join(dossier, b), os.path.join(cible, b))
