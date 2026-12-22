"""Réseau routier du département pour la signalisation : lecture légère de la BD TOPO, noeuds, chaînes de tronçons, trajets.
Utilisé par signalisation.py (calcul fait une fois, résultat suivi par git dans donnees66/)."""
import json, math, os, pickle
import numpy as np
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree

CLES = ("nature", "importance", "position_par_rapport_au_sol", "largeur_de_chaussee", "itineraire_vert", "sens_de_circulation", "urbain",
        "vitesse_moyenne_vl", "acces_vehicule_leger", "insee_commune_gauche", "insee_commune_droite", "cpx_numero", "cpx_classement_administratif",
        "nom_voie_ban_gauche", "nom_collaboratif_gauche", "etat_de_l_objet", "nombre_de_voies")
ROULABLE = {"Route à 1 chaussée": 0, "Route à 2 chaussées": 1, "Type autoroutier": 2, "Bretelle": 3, "Rond-point": 4}


def flux(fichier):
    """Objets d'un gros GeoJSON lus un par un, sans charger tout l'arbre en mémoire."""
    s = open(fichier).read()
    d = json.JSONDecoder()
    i = s.index("[", s.index('"features"')) + 1
    while True:
        while i < len(s) and s[i] in " ,\n\r\t":
            i += 1
        if i >= len(s) or s[i] == "]":
            return
        o, i = d.raw_decode(s, i)
        yield o


class Troncon:
    __slots__ = ("P", "nat", "imp", "sens", "urb", "num", "cl", "larg", "vert", "nom", "insee", "niv", "a", "b", "S", "L", "vmoy", "vo", "id")

    def __init__(self, P, p):
        self.P, self.nat, self.imp = P, ROULABLE[p["nature"]], int(p["importance"] or 6)
        self.sens = {"Sens direct": 1, "Sens inverse": -1}.get(p["sens_de_circulation"], 0)
        self.urb, self.vert = bool(p["urbain"]), bool(p["itineraire_vert"])
        self.num, self.cl = (p["cpx_numero"] or "").split("/")[0], p["cpx_classement_administratif"] or ""
        self.larg = float(p["largeur_de_chaussee"] or 5)
        self.nom = p["nom_voie_ban_gauche"] or p["nom_collaboratif_gauche"] or ""
        g, d = p["insee_commune_gauche"], p["insee_commune_droite"]
        self.insee = g if g == d else (g or d) if not (g and d) else None
        n = str(p["position_par_rapport_au_sol"] or "0")
        self.niv = int(n) if n.lstrip("-").isdigit() else 0
        self.vmoy, self.vo = max(5, int(p["vitesse_moyenne_vl"] or 30)), int(p["nombre_de_voies"] or 0)
        self.S = np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))]
        self.L = float(self.S[-1])

    @property
    def classee(self):
        return bool(self.num) and any(k in self.cl for k in ("Départementale", "Nationale", "Autoroute"))

    def point(self, s):
        s = min(max(s, 0.0), self.L)
        return np.array([np.interp(s, self.S, self.P[:, k]) for k in (0, 1)])

    def cap(self, s, sens=1, d=4.0):
        """Direction de marche à l'abscisse s, en parcourant le tronçon dans le sens donné."""
        u = self.point(s + d) - self.point(s - d)
        return math.atan2(u[1] * sens, u[0] * sens)

    def permis(self, sens):
        return self.sens == 0 or self.sens == sens

    def bout(self, sens):
        return self.b if sens > 0 else self.a


def ecart(a, b):
    """Angle signé de a vers b, en radians, dans ]-pi, pi]."""
    return math.atan2(math.sin(b - a), math.cos(b - a))


def charge(communs, nom, cache=None):
    """Tronçons carrossables d'un fichier commun ; cache facultatif sur disque pour les essais."""
    f = cache and os.path.join(cache, nom + ".pkl")
    if f and os.path.exists(f):
        cles, brut = pickle.load(open(f, "rb"))
        brut = [(P, dict(zip(cles, v))) for P, v in brut]
    else:
        brut = []
        for o in flux(os.path.join(communs, nom + ".geojson")):
            p, g = o["properties"], o["geometry"]
            if p["nature"] not in ROULABLE:
                continue
            for c in [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]:
                brut.append((np.array([(list(q) + [0])[:3] for q in c], float), {k: p.get(k) for k in CLES}))
    T = []
    for P, p in brut:
        if p["nature"] in ROULABLE and p["acces_vehicule_leger"] in (None, "Libre", "A péage") and p["etat_de_l_objet"] in (None, "En service"):
            q = P.copy()
            q[q[:, 2] < -500, 2] = np.nan
            T.append(Troncon(q, p))
    return T


class Reseau:
    def __init__(self, T):
        self.T = T
        rang, self.noeuds, xy = {}, [], []
        for i, t in enumerate(T):
            t.id = i
            for q, bout in ((t.P[0], "a"), (t.P[-1], "b")):
                k = (round(q[0], 1), round(q[1], 1))
                if k not in rang:
                    rang[k] = len(xy)
                    xy.append(k)
                    self.noeuds.append([])
                setattr(t, bout, rang[k])
            self.noeuds[t.a].append((t, 1))                       # (tronçon, sens de parcours en quittant le noeud)
            self.noeuds[t.b].append((t, -1))
        self.xy = np.array(xy)
        self._arbre()

    def _arbre(self):
        """Index des points des tronçons, tous les 8 m : (position, tronçon, abscisse)."""
        P, q, s = [], [], []
        for t in self.T:
            u = np.linspace(0, t.L, max(2, int(t.L / 8) + 1))
            P.append(np.column_stack([np.interp(u, t.S, t.P[:, 0]), np.interp(u, t.S, t.P[:, 1])]))
            q.append(np.full(len(u), t.id))
            s.append(u)
        self.pts, self.pt_t, self.pt_s = np.concatenate(P), np.concatenate(q), np.concatenate(s)
        self.arbre = cKDTree(self.pts)

    def proches(self, x, y, r, filtre=None):
        """Tronçons à moins de r mètres : [(distance, tronçon, abscisse)], du plus proche au plus loin, un par tronçon."""
        vus = {}
        for i in self.arbre.query_ball_point([x, y], r + 4):
            t = self.T[self.pt_t[i]]
            if filtre and not filtre(t):
                continue
            d, s = self.projette(t, x, y, self.pt_s[i])
            if d <= r and (t.id not in vus or d < vus[t.id][0]):
                vus[t.id] = (d, t, s)
        return sorted(vus.values(), key=lambda v: v[0])

    @staticmethod
    def projette(t, x, y, autour=None):
        a, b = t.P[:-1, :2], t.P[1:, :2]
        u = b - a
        k = np.clip((([x, y] - a) * u).sum(1) / np.maximum((u ** 2).sum(1), 1e-9), 0, 1)
        d = np.hypot(*((a + u * k[:, None]) - [x, y]).T)
        i = int(d.argmin())
        return float(d[i]), float(t.S[i] + k[i] * (t.S[i + 1] - t.S[i]))

    def suite(self, t, sens, permis=True):
        """Tronçon qui prolonge t au bout du parcours : même numéro ou même nom d'abord, sinon le plus droit. (tronçon, sens) ou None."""
        cap = t.cap(t.L if sens > 0 else 0, sens)
        cand = []
        for q, s in self.noeuds[t.bout(sens)]:
            if q is t or (permis and not q.permis(s)):
                continue
            dev = abs(ecart(cap, q.cap(0 if s > 0 else q.L, s)))
            if dev > 1.75:
                continue
            if t.num and q.num == t.num:
                dev -= 1.0
            elif t.nom and q.nom == t.nom:
                dev -= 0.6
            cand.append((dev, q.id, q, s))
        return min(cand)[2:] if cand else None

    def marche(self, t, sens, s, d, permis=True, arret=None):
        """Point situé d mètres plus loin que l'abscisse s en suivant la route dans le sens donné. Renvoie (tronçon, sens, abscisse) ou None.
        arret(tronçon) vrai : on n'entre pas dans ce tronçon."""
        vus = {t.id}
        while True:
            reste = (t.L - s) if sens > 0 else s
            if d <= reste:
                return t, sens, s + d * sens
            d -= reste
            n = self.suite(t, sens, permis)
            if n is None or n[0].id in vus or (arret and arret(n[0])):
                return None
            t, sens = n
            vus.add(t.id)
            s = 0.0 if sens > 0 else t.L

    def recule(self, t, sens, s, d, arret=None):
        """Point situé d mètres AVANT l'abscisse s pour qui roule dans le sens donné : (tronçon, sens de marche, abscisse) ou None."""
        r = self.marche(t, -sens, s, d, permis=False, arret=arret)
        if r is None or not r[0].permis(-r[1]):
            return None
        return r[0], -r[1], r[2]

    def graphe(self, inverse=False):
        """Matrice des temps de parcours (s) entre noeuds, sens uniques respectés."""
        i, j, w = [], [], []
        for t in self.T:
            c = t.L / (t.vmoy / 3.6) + 0.05
            for sens in (1, -1):
                if t.permis(sens):
                    u, v = (t.a, t.b) if sens > 0 else (t.b, t.a)
                    i.append(v if inverse else u)
                    j.append(u if inverse else v)
                    w.append(c)
        m = csr_matrix((w, (i, j)), shape=(len(self.xy),) * 2)      # deux tronçons entre les mêmes noeuds : temps additionnés, sans gravité
        return m

    def arete(self, u, v):
        """Tronçon le plus rapide allant du noeud u au noeud v : (tronçon, sens) ou None."""
        c = [(t.L / t.vmoy, t.id, t, s) for t, s in self.noeuds[u] if t.permis(s) and t.bout(s) == v]
        return min(c)[2:] if c else None
