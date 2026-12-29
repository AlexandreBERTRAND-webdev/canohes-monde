"""Décor du bloc : mobilier des rues, clôtures des jardins, terrains de sport, réseaux électriques, ports, plages, commerces.
Tout est exporté sous forme de positions ; les objets eux-mêmes sont fabriqués par le jeu (v2/jeu/src/objets).

Export : ctx.meta["decor"] = {
  "o": {type: [x, y, z, cap, paramètre, ...]}      objets posés (repère du bloc) ;
  "clot": {"p": [x0, y0, x1, y1, ...] en 1/30 m, "g": [genre, hauteur en 1/20 m, teinte, marque, ...], "a": [rang du segment, terre retenue au premier bout, au second, en 1/20 m, ...]}
          murs, haies et grillages par segments (marque : decor_clotures.py ; a : segments au bord d'un vide seulement, decor_soutenement.py) ;
  "fils": [x0, y0, z0, x1, y1, z1, flèche, rayon en mm, ...]   câbles tendus ;
  "terrains": [[genre, x, y, cap, longueur, largeur], ...] ;
  "voitures": [x, y, z, cap, tirage, ...]   voitures garées ;
  "commerces": [[x, y, z du bandeau, cap, largeur (0 = pas d'enseigne), hauteur, genre, nom, x réel, y réel, 1 si un store existe déjà, "fond,lettres", pose], ...] ;
  "totems", "stations" : totems des magasins et auvents des stations (voir decor_commerces.py) }"""
import json, os
import numpy as np
import roulable
from panneaux import bords
import decor_commerces, decor_garees, decor_jardins, decor_lieux, decor_monuments, decor_parkings, decor_rue, decor_vie, quais


# mobilier de trottoir : jamais sur la surface roulable, même si OpenStreetMap l'y place à un mètre près
PAS_SUR_ROUTE = {
    "lamp_rue", "lamp_av", "lamp_lot", "bacs", "banc", "corbeille", "potelet", "colonnes", "boite_poste", "boite_livres", "arceaux", "abribus",
    "armoire", "borne_eau", "borne_recharge", "hydrant", "sculpture", "fontaine", "sanisette", "panneau_info", "piliers", "stele", "sucette", "morris", "scooter", "pot", "jardiniere", "etal",
}


class Decor:
    """Accumulateur commun aux modules du décor."""

    def __init__(self, ctx):
        self.ctx, self.B = ctx, bords(ctx)
        self.o, self.fils, self.terrains, self.voitures, self.commerces = {}, [], [], [], []
        self.clot, self.clot_g, self.clot_a, self.cases_voitures = [], [], [], []
        self.totems, self.stations, self.totems_seuls, self.seuils = [], [], [], None      # voir decor_commerces.py
        self.osm = json.load(open(os.path.join(ctx.D, "osm.json"))) if os.path.exists(os.path.join(ctx.D, "osm.json")) else []

    def pose(self, genre, x, y, z=None, cap=0.0, p=0.0):
        """Ajoute un objet s'il est dans le bloc. z : altitude du pied, celle du relief final par défaut."""
        if genre in ("portail", "piliers") and roulable.gene_portail(self.ctx, x, y, cap):
            return False
        if self.ctx.dedans(x, y) and not (genre in PAS_SUR_ROUTE and self.B.sur_enrobe(x, y)):
            self.o.setdefault(genre, []).extend([x, y, decor_parkings.pied(self.ctx, x, y) if z is None else z, cap, p])
            return True
        return False

    def gare(self, x, y, z, cap, tirage, cases):
        """Gare une voiture et inscrit ses cases (ligne, colonne) dans les obstacles, en retenant celles qu'elle est seule à occuper."""
        occ = self.ctx.occ; neuves = [q for q in dict.fromkeys(cases) if not occ[q]]
        for q in neuves:
            occ[q] = True
        self.voitures += [x, y, z, cap, tirage]; self.cases_voitures.append(neuves)

    def degare(self, retirees):
        """Retire des voitures (un vrai par voiture à enlever) et rend leurs cases : une voiture partie ne laisse pas d'obstacle invisible. Renvoie leur nombre."""
        V = [self.voitures[i:i + 5] for i in range(0, len(self.voitures), 5)]
        for r, C in zip(retirees, self.cases_voitures):
            for q in C if r else ():
                self.ctx.occ[q] = False
        self.voitures = [w for r, v in zip(retirees, V) if not r for w in v]; self.cases_voitures = [C for r, C in zip(retirees, self.cases_voitures) if not r]
        return len(V) - len(self.cases_voitures)

    def cloture(self, a, b, genre, h, teinte=0, marque=0, vu=False, appui=None):
        """Pose un morceau de clôture. Faux s'il est refusé : jamais devant les portes d'un magasin. marque : côté du jardin et pierre du pays (decor_clotures.marque) ; vu : muret relevé au laser au bord de la rue, permis sur le parvis."""
        if decor_commerces.devant_entree(self, a, b, vu):
            return False
        if self.ctx.dedans((a[0] + b[0]) / 2, (a[1] + b[1]) / 2):
            if appui is not None:
                self.clot_a += [len(self.clot) // 4, *(int(round(v * 20)) for v in appui)]
            self.clot += [a[0], a[1], b[0], b[1]]
            self.clot_g += [genre, min(255, int(h * 20)), teinte, marque]
        return True

    def sortie(self):
        d = dict(o={k: np.array(v, "<f4") for k, v in self.o.items()}, terrains=self.terrains, commerces=self.commerces)
        for cle in ("totems", "stations"):
            if getattr(self, cle):
                d[cle] = getattr(self, cle)
        if self.clot:
            d["clot"] = dict(p=np.round((np.array(self.clot) + 20) * 30).clip(0, 65535).astype("<u2"), g=np.array(self.clot_g, "u1"))
            if self.clot_a:
                d["clot"]["a"] = np.array(self.clot_a, "<u4")
        for cle in ("fils", "voitures"):
            if getattr(self, cle):
                d[cle] = np.array(getattr(self, cle), "<f4")
        return d


def preparer(ctx):
    decor_parkings.preparer(ctx)
    decor_lieux.sol_aerodrome(ctx)
    decor_monuments.degage(ctx)
    quais.preparer(ctx)


def construire(ctx):
    D = Decor(ctx)
    for m in (decor_parkings, decor_commerces, decor_rue, decor_vie, decor_jardins, decor_lieux, decor_monuments, decor_garees):      # les voitures des rues en dernier : elles évitent tout le reste
        for f in m.ETAPES:
            try:
                f(D)
            except Exception as e:                                  # une famille en panne ne prive pas le bloc des autres
                import traceback
                ctx.journal(f"décor : {m.__name__}.{f.__name__} en échec : {e}")
                traceback.print_exc()
    decor_commerces.degage(D)
    quais.construire(D)
    ctx.meta["decor"] = D.sortie()
    ctx.journal(
        "décor :", {k: len(v) // 5 for k, v in sorted(D.o.items())},
        f"clôtures {len(D.clot) // 4}, fils {len(D.fils) // 8}, terrains {len(D.terrains)},",
        f"voitures {len(D.voitures) // 5}, commerces {len(D.commerces)}",
    )
