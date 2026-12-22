"""Noms des lieux pour les panneaux : communes, hameaux, nom catalan (Wikidata), villes à annoncer."""
import json, os
import numpy as np
import shapely
from shapely.geometry import shape

ICI = os.path.dirname(os.path.abspath(__file__))
# Fenouillèdes : pays de langue occitane, pas de nom catalan sur les panneaux
OCCITAN = {"66006", "66019", "66039", "66042", "66035", "66046", "66076", "66077", "66083", "66092", "66096", "66097", "66107", "66111", "66139", "66143", "66151", "66152", "66156",
           "66158", "66169", "66184", "66187", "66198", "66201", "66215", "66216", "66232", "66234"}
COURTS = {"Amélie-les-Bains-Palalda": "Amélie-les-Bains", "Font-Romeu-Odeillo-Via": "Font-Romeu", "Prats-de-Mollo-la-Preste": "Prats-de-Mollo"}


def propre(nom):
    for p in ("Commune de ", "Commune d'", "Commune des "):
        if nom.startswith(p):
            nom = nom[len(p):]
    nom = nom.split(" (")[0]
    return COURTS.get(nom, nom)


class Lieux:
    def __init__(self, habitation, communes):
        self.cat = json.load(open(os.path.join(ICI, "donnees66", "catalan.json")))
        self.com = {}
        for f in communes:
            p = f["properties"]
            self.com[p["code_insee"]] = (p["nom_officiel"], shape(f["geometry"]))
        self.H = []
        for f in habitation:
            p = f["properties"]
            if p["nature"] == "Lieu-dit habité" and p.get("importance") in ("1", "2") and p.get("toponyme"):
                self.H.append((propre(p["toponyme"]), int(p["importance"]), str(p.get("insee_commune") or ""), shape(f["geometry"])))
        self.arbre = shapely.STRtree([h[3] for h in self.H])

    def commune(self, insee):
        """(nom, nom catalan) de la commune."""
        c = self.com.get(insee)
        if not c:
            return "", ""
        return propre(c[0]), "" if insee in OCCITAN else self._catalan(insee, propre(c[0]))

    def _catalan(self, insee, nom):
        c = self.cat.get(insee, "")
        return c if c and c.lower() != nom.lower() else ""

    def nom(self, x, y, insee, t):
        """Nom à écrire à l'entrée de l'agglomération située en (x, y) : le bourg ou le hameau dont l'enveloppe est la plus proche."""
        p = shapely.Point(x, y)
        c = [(self.H[i][3].distance(p) + 40 * self.H[i][1], i) for i in self.arbre.query(p.buffer(450))]
        c = [v for v in c if v[0] < 420]
        if c:
            n, imp, ins, _ = self.H[min(c)[1]]
            chef = self.commune(ins)
            if n == chef[0]:
                return chef
            return n, ""
        return self.commune(insee) if t.imp <= 3 and insee else ("", "")

    def villes(self):
        """Lieux qui peuvent figurer sur un panneau de direction : (nom, x, y, importance). Un seul par nom."""
        vus = {}
        chefs = {propre(v[0]) for v in self.com.values()}
        for n, imp, ins, g in self.H:
            c = g.representative_point()
            if n in chefs or (imp == 2 and ("Plage" in n or n in ("Pyrénées 2000", "le Racou", "Port Argelès", "Odeillo"))):
                if n not in vus or g.area > vus[n][3]:
                    vus[n] = (c.x, c.y, 1 if n in chefs else 2, g.area)
        return [(n, *v[:3]) for n, v in sorted(vus.items())]

    def ville_en(self, x, y):
        """Nom de la ville dont l'enveloppe contient le point."""
        p = shapely.Point(x, y)
        c = [(self.H[i][1], self.H[i][3].area, self.H[i][0]) for i in self.arbre.query(p, predicate="intersects")]
        return min(c)[2] if c else None
