"""Mesure : combien d'immeubles ont des balcons, d'après tous les diagnostics énergétiques du département (d'où viennent BALCONS_IMMEUBLE de batiments_ouvertures.py et muets() de reels.py).
Usage : python v2/essais/mesures/balcons_diagnostics.py  (lit la BDNB à distance, environ 6 min)
Un diagnostic ne parle que de son logement : « non » au rez-de-chaussée n'empêche pas des balcons au-dessus. On ne garde donc que les groupes d'au moins huit diagnostics d'appartement."""
import collections, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "departement"))
import numpy as np
import batiments_reels as BR


def main():
    Z = BR.archive(BR.BDNB)
    F, groupe, G, vus = BR.fonciers(Z), {}, collections.defaultdict(list), set()
    for r in BR.lignes(Z, "csv/rel_batiment_groupe_dpe_logement.csv"):
        groupe.setdefault(r["identifiant_dpe"], r["batiment_groupe_id"])
    for r in BR.lignes(Z, "csv/dpe_logement.csv"):
        i = r["identifiant_dpe"]
        if i in groupe and i not in vus and r["presence_balcon"] and r["type_batiment_dpe"] == "appartement":
            vus.add(i)
            G[groupe[i]].append(r["presence_balcon"] in BR.VRAI)
    parts = []
    for bas, fin in ((3, 6), (6, 10), (10, 20), (20, 60), (60, 9999)):
        p = [sum(a) / len(a) for g, a in G.items() if bas <= F.get(g, (0,) * 8)[6] < fin and len(a) >= min(8, bas) and F[g][0] >= 1949]
        parts += [x for x in p if x >= 0.15 and bas >= 6]
        print(f"{bas} à {fin - 1} logements : {len(p)} immeubles depuis 1949, au moins un balcon dans {sum(x > 0 for x in p) / max(1, len(p)):.2f}, au moins 15 % des diagnostics dans {sum(x >= 0.15 for x in p) / max(1, len(p)):.2f}")
    m, v = np.mean(parts), np.var(parts)
    k = m * (1 - m) / v - 1
    print(f"immeubles à balcons : {m:.2f} des diagnostics en voient un ; loi bêta {m * k:.2f} et {(1 - m) * k:.2f}")


if __name__ == "__main__":
    main()
