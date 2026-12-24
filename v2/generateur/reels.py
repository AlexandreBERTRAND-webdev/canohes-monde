"""Lecture des tables communes sur les bâtiments réels (v2/departement/batiments_reels.py). Accès : ctx.reel(p) et ctx.parcelle_publique(idu).

ctx.reel(p), p = propriétés BD TOPO d'un bâtiment, renvoie un objet Reel ou None quand rien n'est connu :
  annee        année à utiliser (BD TOPO, sinon fichiers fonciers, sinon diagnostic) ; 1900 quand la date connue est celle d'une rénovation ; None si inconnue
  annee_fichier année écrite dans les fichiers, sans correction ; douteuse : True si annee vient de cette correction
  mur, mur2, toit, toit2 : noms français (« pierre », « brique », « tuiles »...) ou None ; terrasse : True si un diagnostic voit une dalle sous le ciel, False s'il voit des combles, None sinon
  niveaux, logements : 0 si inconnu ; usage : « maison », « collectif », « tertiaire », « dependance », « secondaire » ou None ; principal : plus grand bâtiment de son groupe
  balcon : True (un diagnostic au moins en voit un), False (maison dont le diagnostic n'en voit pas) ou None ; balcon_groupe : le même, y compris pour les autres bâtiments d'une résidence ;
  collectif : True pour un ensemble de logements ; logements_groupe : ceux de tout l'ensemble ; groupe : numéro commun à ses bâtiments ;
  sans_balcon : nombre de diagnostics d'un immeuble qui n'en voient pas (aucun ne suffit à lui seul : voir muets()) ; vitres : ensemble parmi « est », « nord », « ouest », « sud », ou None ; vitrage : m2 par logement ou None ; volets : « battants », « roulants », « aucun » ou None
  menuiserie : « pvc », « bois », « metal » ou None ; public : 1 État, 2 Région, 3 Département, 4 Commune, 9 établissement public, 0 sinon ; bailleur : True pour un bailleur social
  coeur, mitoyen : 0 à 1."""
import os, sys
import numpy as np

sys.path.append(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "departement"))
from batiments_reels import douteuse  # noqa: E402

MURS = {1: "pierre", 2: "meuliere", 3: "beton", 4: "brique", 5: "agglo", 6: "bois", 9: "autre"}
TOITS = {1: "tuiles", 2: "ardoises", 3: "zinc", 4: "beton", 9: "autre"}
USAGES = {1: "maison", 2: "collectif", 3: "tertiaire", 4: "dependance", 5: "secondaire"}
COTES = ("est", "nord", "ouest", "sud")


def muets(k):
    """Probabilité que k logements diagnostiqués ne déclarent aucun balcon alors que l'immeuble en a. Relevé sur les 1 100 immeubles du département d'au moins huit diagnostics : dans un immeuble
    à balcons, quatre diagnostics sur dix en voient un, de un sur dix à huit sur dix selon l'immeuble (loi bêta 1,25 et 1,9)."""
    p = 1.0
    for i in range(min(k, 60)):
        p *= (1.9 + i) / (3.15 + i)
    return p


def annee_topo(p):
    a = str(p.get("date_d_apparition") or "")[:4]
    return int(a) if a.isdigit() and 1000 < int(a) < 2100 else None


class Reel:
    def __init__(self, d, p):
        v = lambda k: int(d[k])
        self.principal = bool(v("principal"))
        self.mur, self.mur2, self.toit, self.toit2 = MURS.get(v("mur")), MURS.get(v("mur2")), TOITS.get(v("toit")), TOITS.get(v("toit2"))
        self.coeur, self.mitoyen = v("coeur") / 100, v("mitoyen") / 100
        self.usage, self.public, self.bailleur = USAGES.get(v("usage")), v("proprio") if v("proprio") != 5 else 0, v("proprio") == 5
        self.niveaux, self.logements = (v("niveaux"), v("logements")) if self.principal else (0, 0)
        m = self.principal
        self.niveaux_groupe = v("niveaux")
        self.logements_groupe, self.groupe = v("logements"), v("groupe") if "groupe" in d else 0
        self.collectif = self.usage == "collectif" or v("logements") >= 3 and self.usage != "maison"
        self.sans_balcon = v("bal_non") if self.collectif and v("balcon") == 0 and "bal_non" in d and (v("logements") > 5 or v("bal_non") < v("logements")) else 0
        self.balcon_groupe = None if v("balcon") == 255 or self.sans_balcon else bool(v("balcon"))
        self.balcon = self.balcon_groupe if m else None
        self.vitres = {c for k, c in enumerate(COTES) if v("vitres") >> k & 1} if m and v("vitres") < 255 else None
        self.vitrage = v("vitrage") if m and v("vitrage") else None
        self.volets = {1: "battants", 2: "roulants", 3: "aucun"}.get(v("volets"))
        self.menuiserie = {1: "pvc", 2: "bois", 3: "metal"}.get(v("menuiserie"))
        self.terrasse = {1: False, 2: True}.get(v("haut")) if m else None
        self.dpe, self.source = v("dpe"), {1: "fonciers", 2: "diagnostic", 3: "diagnostic"}.get(v("source"))
        a = annee_topo(p)
        if a:
            self.source = "BD TOPO"
        self.annee_fichier = self.annee = a or v("annee") or None
        pierre = {self.mur, self.mur2} & {"pierre", "meuliere"} or str(p.get("materiaux_des_murs") or "")[:1] == "1"
        self.douteuse = bool(self.annee and douteuse(self.annee, 100 * self.coeur, 100 * self.mitoyen, bool(pierre), bool(v("dpe_ancien")), max(v("logements") if m else 0, int(p.get("nombre_de_logements") or 0))))
        if self.douteuse:
            self.annee = 1900


class Tables:
    def __init__(self, communs):
        f, g = (os.path.join(communs, n + ".npz") for n in ("batiments_reels", "parcelles_publiques"))
        self.T = {k: v for k, v in np.load(f).items() if k != "version"} if os.path.exists(f) else None
        self.P = dict(np.load(g)) if os.path.exists(g) else None
        if os.environ.get("SANS_DPE") and self.T:              # contrôle : ce que les règles valent sur un bâtiment sans diagnostic
            self.T["balcon"][:] = self.T["vitres"][:] = 255
            for k in ("vitrage", "volets", "bal_oui", "bal_non"):
                if k in self.T:
                    self.T[k][:] = 0

    def reel(self, p):
        c = str(p.get("cleabs") or "")[-16:]
        if self.T is None or not c.isdigit():
            return None
        k = int(np.searchsorted(self.T["cle"], np.uint64(int(c))))
        if k >= len(self.T["cle"]) or int(self.T["cle"][k]) != int(c):
            return None
        return Reel({n: a[k] for n, a in self.T.items()}, p)

    def parcelle(self, idu):
        if self.P is None or not idu:
            return 0
        k = int(np.searchsorted(self.P["idu"], idu.encode()))
        return int(self.P["groupe"][k]) if k < len(self.P["idu"]) and self.P["idu"][k] == idu.encode() else 0
