"""Jalonnement : quelles villes annoncer, dans quelle direction, à quel carrefour. Seulement sur les grands axes (routes numérotées).
Codes produits : D21 (flèche au carrefour), D42 (schéma de giratoire), D43 (présignalisation), D61 (confirmation), DS (sortie de voie rapide)."""
import math
import numpy as np
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree
from signalisation_reseau import ecart
from signalisation_regles import gamme, pose_sur

# villes de rang 1 : pôles annoncés de loin ; de rang 2 : villes relais
POLES = {1: ["Perpignan"], 2: ["Prades", "Céret", "Argelès-sur-Mer", "Le Boulou", "Thuir", "Font-Romeu", "Rivesaltes", "Canet-en-Roussillon", "Port-Vendres", "Elne", "Saint-Cyprien",
         "Le Barcarès", "Ille-sur-Têt", "Estagel", "Saint-Paul-de-Fenouillet", "Mont-Louis", "Bourg-Madame", "Amélie-les-Bains", "Arles-sur-Tech", "Prats-de-Mollo", "Leucate",
         "Le Perthus", "Banyuls-sur-Mer", "Cerbère", "Vernet-les-Bains", "Villefranche-de-Conflent", "Quillan", "Foix", "Ax-les-Thermes", "Sigean", "Collioure", "Les Angles", "Formiguères", "Saillagouse", "Limoux"]}
# villes hors carte : (nom, longitude, latitude, numéro de route où elles se rejoignent, bord de la carte)
PORTES = [("Narbonne", 3.004, 43.184, "A9", "n"), ("Barcelone", 2.173, 41.385, "A9", "s"), ("Gérone", 2.824, 41.983, "D900", "s"), ("Toulouse", 1.444, 43.604, "N20", "n"),
          ("Andorre", 1.521, 42.507, "N22", "o"), ("Carcassonne", 2.353, 43.213, "D118", "n")]
VERT, BLEU, BLANC = "v", "b", "w"


class Jalons:
    def __init__(self, R, lieux, osm_sorties, vers_l93):
        self.R, self.lieux, self.sorties = R, lieux, osm_sorties
        self._villes(vers_l93)
        self._chemins()
        self._groupes()

    # ---- villes et chemins ----
    def _villes(self, vers_l93):
        R = self.R
        bon = np.array([i for i, q in enumerate(R.noeuds) if any(t.nat in (0, 1, 4) for t, _ in q)])
        k = cKDTree(R.xy[bon])
        self.V = []                                                 # (nom, rang, noeud, km ajoutés, x, y)
        rang = {n: r for r, L in POLES.items() for n in L}
        for nom, x, y, imp in self.lieux.villes():
            d, i = k.query([x, y])
            if d < 1500:
                self.V.append((nom, rang.get(nom, 3 if imp <= 1 else 4), int(bon[i]), 0.0, x, y))
        cote = {"n": lambda p: p[1], "s": lambda p: -p[1], "o": lambda p: -p[0]}
        for nom, lon, lat, num, bord in PORTES:
            x, y = vers_l93(lon, lat)
            c = [n for t in R.T if t.num == num for n in (t.a, t.b)]
            if c:
                n = max(c, key=lambda i: cote[bord](R.xy[i]))
                self.V.append((nom, 1, n, 1.2 * math.hypot(x - R.xy[n][0], y - R.xy[n][1]) / 1000, x, y))

    def _chemins(self):
        R = self.R
        n = len(R.xy)
        D, suiv = dijkstra(R.graphe(inverse=True), indices=[v[2] for v in self.V], return_predecessors=True)
        u, v, w, L, a9 = [], [], [], [], []
        for t in R.T:
            for s in (1, -1):
                if t.permis(s):
                    u.append(t.a if s > 0 else t.b), v.append(t.b if s > 0 else t.a), w.append(t.L / t.vmoy), L.append(t.L), a9.append(t.nat == 2 and t.num.startswith("A"))
        u, v, w, L, a9 = map(np.array, (u, v, w, L, a9))
        o = np.lexsort((w, v, u))
        cle = u[o].astype(np.int64) * n + v[o]
        prem = np.r_[True, np.diff(cle) != 0]
        self.cle, L, a9 = cle[prem], L[o][prem], a9[o][prem]
        self.D, self.suiv = D, suiv.astype(np.int64)
        self.km, self.par_a9 = np.zeros(D.shape, np.float32), np.zeros(D.shape, bool)
        for k in range(len(self.V)):                                # longueur et passage par l'autoroute, par sauts doublés
            nx = np.where(self.suiv[k] < 0, np.arange(n), self.suiv[k])
            ici = np.arange(n)
            m = nx != ici
            i = np.searchsorted(self.cle, ici[m] * n + nx[m])
            l, b = np.zeros(n), np.zeros(n, bool)
            l[m], b[m] = L[i], a9[i]
            for _ in range(14):
                l, b, nx = l + l[nx], b | b[nx], nx[nx]
            self.km[k], self.par_a9[k] = l / 1000 + self.V[k][3], b

    # ---- carrefours ----
    def _groupes(self):
        """Un carrefour = un anneau, ou un paquet de noeuds reliés par des bouts de moins de 32 m."""
        R = self.R
        i, j = [], []
        deg = np.array([len(q) for q in R.noeuds])
        for t in R.T:
            if t.nat == 4 or (t.L < 32 and deg[t.a] >= 3 and deg[t.b] >= 3 and t.nat in (0, 1)):
                i.append(t.a), j.append(t.b)
        _, c = connected_components(csr_matrix((np.ones(len(i)), (i, j)), shape=(len(R.xy),) * 2), directed=False)
        self.groupe_de = c
        self.groupes = {}
        for n, g in enumerate(c):
            self.groupes.setdefault(int(g), []).append(n)

    def branches(self, g):
        """Tronçons qui quittent le groupe : [(tronçon, sens, noeud)]."""
        return [(t, s, n) for n in self.groupes[g] for t, s in self.R.noeuds[n] if self.groupe_de[t.bout(s)] != g]

    def sortie(self, k, n, g):
        """Première arête hors du groupe g sur le chemin du noeud n vers la ville k : (tronçon, sens) ou None."""
        for _ in range(60):
            m = int(self.suiv[k][n])
            if m < 0:
                return None
            if self.groupe_de[m] != g:
                return self.R.arete(n, m)
            n = m
        return None

    def directions(self, n, g, ici=None):
        """Villes à annoncer pour chaque sortie vue du noeud d'arrivée n : {(id tronçon, sens): [(km, nom, rang, par A9)]}."""
        res = {}
        for k, (nom, rang, noeud, _, x, y) in enumerate(self.V):
            if not np.isfinite(self.D[k][n]) or self.groupe_de[noeud] == g or nom == ici:
                continue
            q = self.sortie(k, n, g)
            if q:
                res.setdefault((q[0].id, q[1]), []).append((float(self.km[k][n]), nom, rang, bool(self.par_a9[k][n])))
        return res

    @staticmethod
    def choisit(L):
        """Deux noms : la localité la plus proche et le pôle le plus important au-delà."""
        L = sorted(v for v in L if v[0] > 0.4)
        if not L:
            return []
        proche = next((v for v in L if v[2] <= 3), L[0])
        if L[0][2] == 4 and L[0][0] < 4 and proche[0] > 8:
            proche = L[0]
        loin = [v for v in L if v[0] > proche[0] + 0.5 and v[2] <= 2 and v[1] != proche[1]]
        if not loin or proche[2] == 1 and loin[0][2] > 1 and loin[0][0] > 60:
            return [proche]
        r1, r2 = [v for v in loin if v[2] == 1], [v for v in loin if v[2] == 2]
        if r1 and (r1[0][0] < 45 or not r2):
            return [proche, r1[0]]
        return [proche, r2[0] if r2 else r1[0]]

    def plaques(self, t, dirs):
        """Une ou deux plaques pour une sortie : la route elle-même, et l'autoroute si elle y mène. [[couleur, numéro, [[nom, km]...]]...]."""
        res = []
        a9, reste = [v for v in dirs if v[3] and v[2] <= 2], [v for v in dirs if not v[3]]
        c = self.choisit(reste)
        if c:
            vert = t.vert and any(v[2] <= 2 for v in c)
            res.append([VERT if vert else BLANC, t.num if t.classee else "", [[v[1], max(1, round(v[0]))] for v in c]])
        if a9 and (not c or t.imp <= 2):
            b = sorted(a9)[:1] + sorted(v for v in a9 if v[2] == 1 and v[1] != sorted(a9)[0][1])[:1]
            res.append([BLEU, "A9", [[v[1], max(1, round(v[0]))] for v in b]])
        return res

    # ---- pose ----
    def carrefours(self, L, dedans):
        n = dict(giratoires=0, carrefours=0, D21=0, D42=0, D43=0, D61=0)
        for g, noeuds in self.groupes.items():
            c = self.R.xy[noeuds].mean(0)
            if not dedans(*c):
                continue
            B = self.branches(g)
            gros = [b for b in B if b[0].classee]
            if len(B) < 3 or len({b[0].num for b in gros}) < 2 and not (len(gros) >= 3) or not any(b[0].imp <= 3 for b in gros):
                continue
            if any(b[0].nat == 3 or (b[0].nat == 2) for b in B) and len(noeuds) == 1:
                continue                                            # entrée ou sortie de bretelle : voir sorties()
            anneau = any(t.nat == 4 for k in noeuds for t, _ in self.R.noeuds[k])
            n["giratoires" if anneau else "carrefours"] += 1
            self._carrefour(L, g, c, B, anneau, n)
        return n

    def _carrefour(self, L, g, c, B, anneau, n):
        R = self.R
        ici = self.lieux.ville_en(*c)
        poses = set()
        for t, s, u in B:                                           # t quitte le carrefour ; on arrive par lui en sens -s
            if not t.permis(-s) or not t.classee or t.imp > 4 or t.nat > 1:
                continue
            p0 = 0.0 if s > 0 else t.L
            cap = t.cap(p0, s) + math.pi                            # sens de marche à l'arrivée
            D = self.directions(u, g)
            lignes = []
            for (i, r), dirs in D.items():
                q = R.T[i]
                if q is t:
                    continue
                rel = math.degrees(ecart(cap, q.cap(min(12, q.L / 2) if r > 0 else q.L - min(12, q.L / 2), r)))
                if abs(rel) > 155 and not anneau:
                    continue
                dirs = [("Centre-ville" if v[1] == ici else v[1], *v[2:], v[0]) for v in dirs]
                dirs = [(v[3], v[0], 3 if v[0] == "Centre-ville" else v[1], v[2]) for v in dirs]
                pl = self.plaques(q, dirs)
                if pl:
                    lignes.append((rel, q, r, pl))
            if not lignes:
                continue
            lignes.sort(key=lambda v: -v[0])
            ville = t.urb
            if anneau:
                if t.imp <= 3:
                    m = R.recule(t, -s, p0, 45 if ville else 110, arret=lambda e: e.nat == 4)
                    schema = [[round(rel), pl[0][0], pl[0][1], [v[0] for v in pl[0][2]]] for rel, q, r, pl in lignes]
                    n["D42"] += bool(m and pose_sur(L, R, m, [["D42", schema]], ecart_mini=60))
            else:
                if t.imp <= 3:
                    m = R.recule(t, -s, p0, 50 if ville else 130)
                    n["D43"] += bool(m and pose_sur(L, R, m, [["D43", [[_fleche(rel), *pl[0]] for rel, q, r, pl in lignes]]], ecart_mini=60))
                self._fleches(L, t, s, p0, cap, lignes, n)
            for rel, q, r, pl in lignes:
                k = (q.id, r)
                if k in poses:
                    continue
                poses.add(k)
                if anneau:
                    n["D21"] += self._fleche_ilot(L, c, q, r, pl)
                if q.imp <= 2 and not q.urb and q.L > 0 and q.classee:
                    self._confirme(L, q, r, pl, n)

    def _fleches(self, L, t, s, p0, cap, lignes, n):
        """D21 au bord du carrefour : en face si la route s'arrête là, sinon juste avant, à droite."""
        R = self.R
        tout_droit = [v for v in lignes if abs(v[0]) < 35]
        pl = [["D21", _fleche(rel), *p] for rel, q, r, P in lignes for p in P if not (abs(rel) < 35 and len(lignes) > 1 and t.imp <= 2)]
        if not pl:
            return
        if not tout_droit:
            x, y = R.xy[t.a if s > 0 else t.b]
            ray = max(v[1].larg for v in lignes) / 2 + 2.6
            ok = L.ajoute([x + math.cos(cap) * ray, y + math.sin(cap) * ray], cap, pl[:4], 0 if t.urb else 1, cote=2, ecart_mini=12, famille="D21")
        else:
            m = R.recule(t, -s, p0, 7)
            ok = pose_sur(L, R, m, pl[:4], ecart_mini=12, famille="D21")
        n["D21"] += bool(ok)

    def _fleche_ilot(self, L, c, q, r, pl):
        """D21 à chaque sortie de giratoire, face à qui tourne dans l'anneau, dans l'îlot de la branche."""
        R = self.R
        u = R.xy[q.a if r > 0 else q.b]
        th = math.atan2(u[1] - c[1], u[0] - c[0])
        # entrée voisine de la même branche : l'îlot est entre les deux
        voisin = [R.xy[n] for n in self.groupes[self.groupe_de[q.a if r > 0 else q.b]] for t, s in R.noeuds[n]
                  if t is not q and t.nat != 4 and t.num == q.num and t.permis(-s) and not t.permis(s) and 3 < math.hypot(*(R.xy[n] - u)) < 40]
        if voisin and q.sens:
            v = min(voisin, key=lambda p: math.hypot(*(p - u)))
            p = (u + v) / 2
            e = (p - c) / (math.hypot(*(p - c)) + 1e-6)
            p = p + e * (q.larg / 2 + 1.6)
        else:
            m = R.marche(q, r, 0.0 if r > 0 else q.L, 7, permis=False)
            if m is None:
                return 0
            a = m[0].cap(m[2], m[1])
            p = m[0].point(m[2]) + np.array([math.sin(a), -math.cos(a)]) * (q.larg / 2 + 1.5)
        cap = th - math.radians(28) + math.pi / 2                   # marche d'un conducteur dans l'anneau juste avant la sortie
        return bool(L.ajoute(p, cap, [["D21", "d", *k] for k in pl], 0 if q.urb else 1, cote=2, ecart_mini=6, famille="D21"))

    def _confirme(self, L, q, r, pl, n):
        m = self.R.marche(q, r, 0.0 if r > 0 else q.L, 170, permis=True, arret=lambda e: e.nat == 4)
        if m and not m[0].urb and m[0].nat < 2:
            noms = [v for k in pl if k[0] != BLEU for v in k[2] if v[0] != "Centre-ville"]
            if noms:
                n["D61"] += bool(pose_sur(L, self.R, m, [["D61", pl[0][0], q.num, noms[:3]]], ecart_mini=900))

    # ---- voies rapides ----
    def bretelles(self, L, dedans):
        """Sorties numérotées de l'autoroute et des 2 x 2 voies : annonce à distance, puis flèche au nez de la bretelle."""
        R, n = self.R, 0
        k = cKDTree([v[:2] for v in self.sorties]) if self.sorties else None
        for u, q in enumerate(R.noeuds):
            if not dedans(*R.xy[u]) or len(q) != 3:
                continue
            br = [v for v in q if v[0].nat == 3 and v[0].permis(v[1]) and not v[0].permis(-v[1])]
            axe = [v for v in q if v[0].nat in (1, 2)]
            if len(br) != 1 or len(axe) != 2:
                continue
            amont = [v for v in axe if v[0].permis(-v[1])]
            aval = [v for v in axe if v[0].permis(v[1])]
            if len(amont) != 1 or len(aval) != 1 or amont[0] is aval[0]:
                continue
            (t, s), (b, sb) = amont[0], br[0]
            num, tags = "", {}
            if k is not None:
                d, i = k.query(R.xy[u])
                if d < 120:
                    tags = self.sorties[i][2]
                    num = tags.get("ref", "")
            noms = self._noms_sortie(u, b, sb, tags)
            if not noms:
                continue
            bleu = t.num.startswith("A")
            coul = BLEU if bleu else VERT if t.vert else BLANC
            for dist, code in ((2000, "2000 m"), (1000, "1000 m")) if bleu else ((400, "400 m"),):
                m = R.recule(t, -s, 0.0 if s > 0 else t.L, dist, arret=lambda e: e.nat not in (1, 2))
                if m:
                    pose_sur(L, R, m, [["DS", coul, num, noms, code]], ecart_mini=150)
            m = R.recule(t, -s, 0.0 if s > 0 else t.L, 25)
            n += bool(m and pose_sur(L, R, m, [["DS", coul, num, noms, "f"]], ecart_mini=60))
        return n

    def _noms_sortie(self, u, b, sb, tags):
        """Mentions de la sortie : celles d'OpenStreetMap si elles existent, sinon les villes desservies par la bretelle."""
        brut = tags.get("exit_to") or tags.get("destination") or ""
        noms = [v.strip() for v in brut.replace(" - ", ";").split(";") if v.strip()]
        if tags.get("name"):
            noms = [tags["name"].replace("-", " ")] + [v for v in noms if v.lower() != tags["name"].replace("-", " ").lower()]
        if not noms:
            v = b.bout(sb)
            c = []
            for k, (nom, rang, noeud, *_) in enumerate(self.V):
                if np.isfinite(self.D[k][v]) and self.D[k][u] > self.D[k][v] - 1 and self.suiv[k][u] == v:
                    c.append((float(self.km[k][v]), nom, rang))
            c.sort()
            noms = [v[1] for v in c if v[2] <= 3][:2] or [v[1] for v in c][:1]
        return noms[:4]


def _fleche(rel):
    """Code de flèche : g, gh (oblique), h (tout droit), dh, d."""
    return "h" if abs(rel) < 22 else ("gh" if rel < 55 else "g") if rel > 0 else ("dh" if rel > -55 else "d")
