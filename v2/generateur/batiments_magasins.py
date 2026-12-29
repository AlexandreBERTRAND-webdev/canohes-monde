"""Magasins et grandes enseignes : volume, habillage, façade d'entrée, quai de livraison, toit et enseigne. Domaine Bâtiments.

Données : communs/magasins.json (v2/departement/magasins.py : bâtiment, annexes, mur d'entrée, accès de chaque magasin du département) et donnees66/enseignes.json
(couleurs, forme et pose de l'enseigne de chaque marque, sans aucun logo). Rien n'est tiré au sort : un magasin sans fiche reçoit une enseigne neutre, blanche à lettres sombres.

- charge(ctx, L, lab) : rattache chaque magasin à ses bâtiments : b.mags (tous ses magasins), b.mag (celui qui l'habille), b.hotes (ceux dont la façade d'entrée est sur ce bâtiment) ;
- habille(b) : bardage, soubassement, couverture ;
- faces(b, P) : façade d'entrée = le mur relevé par l'inventaire, quai à l'opposé ;
- mur(M, b, w, zt) : un mur entier, façade d'entrée comprise ;
- finit(M, b, site, ctx) : portique, tour, auvent, équipements de toit et support de l'enseigne ; b.enseignes = lettres à poser par le jeu.

b.enseignes : [[x, y, z du bas des lettres, cap, largeur du texte, hauteur des capitales, pose, couleur du fond ou "", couleur des lettres, texte, rang dans ctx._magasins], ...]"""
import copy, functools, json, math, os, re
import numpy as np
import shapely
import shapely.affinity
from scipy import ndimage as ndi
from batiments_maille import T
from batiments_styles import MUR, remplissage
from contexte import RACINE, hexa
import batiments_facades as FA
import batiments_couverture as CV
import photo20

ICI = os.path.dirname(os.path.abspath(__file__))
UNI = {k: T["UNI"] + 32 * v for k, v in MUR.items()}
ECART = 3.6                                                    # distance (m) admise entre le mur relevé dans la BD TOPO et le mur nettoyé
H_MIN, H_MAX = 0.4, 2.2                                        # hauteur des lettres
BLANC, SOMBRE = "#ffffff", "#2f3438"
ATELIERS = {"car_repair", "auto", "tyres", "car_parts", "motorcycle_repair", "tool_hire"}
# modèle d'un magasin dont la marque n'a pas de fiche, d'après son genre : volume, part vitrée, pose, hauteur des lettres
MODELES = {"car": ("vitree", 0.7, "haut", 0.8), "supermarche": ("boite", 0.35, "panneau", 1.1), "supermarket": ("boite", 0.35, "panneau", 1.0), "mall": ("portique", 0.25, "haut", 1.2),
           "garden_centre": ("boite", 0.45, "panneau", 0.9), "restaurant": ("tuiles", 0.45, "panneau", 0.6), "fast_food": ("boite", 0.5, "panneau", 0.6), "bakery": ("boite", 0.5, "panneau", 0.6),
           "furniture": ("boite", 0.6, "panneau", 1.0), "kitchen": ("boite", 0.65, "panneau", 0.8), "trade": ("boite", 0.2, "panneau", 0.8), "variety_store": ("boite", 0.3, "panneau", 0.8)}


# ---------- fiches ----------
@functools.lru_cache(None)
def table():
    d = json.load(open(os.path.join(ICI, "donnees66", "enseignes.json"), encoding="utf-8"))
    return {f["id"]: f for f in d["enseignes"]}, [(re.compile(f["motif"], re.I), f) for f in d["enseignes"]], [(re.compile(a["motif"], re.I), a) for a in d["autres"]]


@functools.lru_cache(None)
def murs_vus():
    """Habit propre à un magasin, lu sur une photo de rue : le Carrefour de Claira est couleur terre cuite, pas gris ; l'entrée du Netto d'Ille est un bloc vitré sous une rive rouge. « vu » : fiche relevée à la main."""
    f = os.path.join(ICI, "donnees66", "magasins_corrections.json")
    J = json.load(open(f, encoding="utf-8")).get("murs", {}) if os.path.exists(f) else {}
    return {i: {k: v for k, v in q.items() if k in ("bardage", "soubassement", "entree", "volume", "vitrage", "pose", "fond", "lettres", "accent", "rive", "hl", "tour")} | {"vu": True} for i, q in J.items()}


def _lum(h):
    c = hexa(h)
    return float(c @ [0.3, 0.59, 0.11])


def lisible(lettres, fond, ecart=0.3, teinte=True):
    """La couleur des lettres si elle se détache du fond, par la clarté ou par la teinte (rouge vif sur gris anthracite), sinon blanc ou sombre. teinte=False : par la clarté seule."""
    if abs(_lum(lettres) - _lum(fond)) >= ecart or teinte and float(np.linalg.norm(hexa(lettres) - hexa(fond))) >= 0.5:
        return lettres
    return BLANC if _lum(fond) < 0.55 else SOMBRE


@functools.lru_cache(4096)
def fiche(nom, genre="", ident=None):
    """Tout ce qu'il faut pour dessiner un magasin. connue : la marque a une fiche complète ; marque : on connaît au moins ses couleurs."""
    ids, motifs, autres = table()
    e = ids.get(ident) or next((f for r, f in motifs if nom and r.search(nom)), None)
    vol, vit, pose, hl = MODELES.get(genre, ("boite", 0.45, "panneau", 0.7))
    f = dict(id=None, nom=propre(nom), connue=False, marque=False, fond=BLANC, lettres=SOMBRE, bardage=None, soubassement=None, accent=None, entree=None, volume=vol, vitrage=vit, pose=pose, hl=hl, totem=None, atelier=genre in ATELIERS)
    if e:
        c, v, p = e.get("couleurs", {}), e.get("batiment", {}), e.get("enseigne", {})
        let, fond = c.get("lettres") or BLANC, c.get("panneau")
        f |= dict(id=e["id"], nom=e["nom"], connue=True, marque=True, lettres=let, fond=fond, bardage=c.get("bardage"), soubassement=c.get("soubassement"), accent=c.get("accent") or c.get("dominante"), entree=v.get("teinte_entree"),
                  volume=v.get("volume", vol), vitrage=v.get("vitrage") or vit, pose=p.get("pose", pose), hl=p.get("hauteur_lettres", hl), totem=e.get("totem"), atelier=e["genre"] == "auto", dominante=c.get("dominante"))
        return f
    a = next((a for r, a in autres if nom and r.search(nom)), None)
    if a:
        f |= dict(marque=True, fond=a["fond"], lettres=a["lettres"], accent=a["fond"], dominante=a["fond"], **{k: a[k] for k in ("bardage", "entree", "volume", "vitrage") if k in a})
    return f


def propre(nom):
    """Nom tel qu'il tient sur une enseigne : sans raison sociale ni précision entre parenthèses, coupé entre deux mots."""
    n = re.sub(r"\s*\(.*?\)|\s+[-–]\s.*$|\b(SARL|SAS|EURL|S\.A\.)(?=\s|$)", "", nom or "").strip()
    while len(n) > 24 and " " in n:
        n = n[: n.rindex(" ")].rstrip(" ,&")
    return n[:24]


@functools.lru_cache(None)
def _lettres():
    f = os.path.join(RACINE, "jeu", "src", "objets", "lettres.json")
    return {k: v[0] / 100 for k, v in json.load(open(f, encoding="utf-8"))["lettres"].items()} if os.path.exists(f) else {}


def largeur(texte):
    """Largeur d'un texte pour des capitales de 1 m, dans la police du jeu."""
    L = _lettres()
    return max(0.5, sum(L.get(c, L.get(c.upper(), 0.35 if c == " " else 0.8)) for c in texte))


# ---------- rattachement ----------
def banal(b):
    """La BD TOPO n'y voit pas un bâtiment d'activité."""
    return b.p.get("nature") != "Industriel, agricole ou commercial"


def vieux(b):
    """Bâtiment de ville ou de village d'avant 1950, d'après les fichiers fonciers : ses murs sont de pierre ou de brique enduite, jamais de tôle. Au-delà de 1 000 m2, la date est celle d'un ancien bâtiment de la parcelle."""
    R = b.reel
    return bool(R and R.annee and R.annee < 1950 and not R.douteuse and b.g.area < 1000)


def habite(b):
    """Des logements au-dessus de la boutique (mêmes seuils que batiments_styles.vrai_type, qui en fera un immeuble) : la résidence garde ses étages, ses fenêtres et ses balcons, le magasin n'en prend que le bas."""
    R = b.reel
    n = R.logements_groupe if R and R.collectif else 0
    return n >= 3 and b.haut >= 5.5 and b.g.area < 2000 and remplissage(b, n) > (0.06 if banal(b) else 0.25)


def charge(ctx, L, lab):
    for b in L:
        b.mags, b.mag, b.annexe, b.hotes, b.efface, b.cuit, b.rouge, b.vu_toit, b.pied = [], None, False, [], False, 0.0, 0.0, None, 0
    ctx._magasins = M = []
    galeries = []
    f = os.path.join(ctx.COM, "magasins.json")
    if not os.path.exists(f):
        return
    ctx._inventaire, par = True, {}
    for b in L:
        par.setdefault(b.p.get("cleabs"), []).append(b)
    o, k, vus = np.array([ctx.XO, ctx.YO]), 0, murs_vus()
    for q in json.load(open(f, encoding="utf-8"))["magasins"]:
        x, y = q["x"] - ctx.XO, q["y"] - ctx.YO
        if not (-400 < x < ctx.COTE + 400 and -400 < y < ctx.COTE + 400):
            continue
        m = dict(q, x=x, y=y, f=fiche(q["nom"], q["genre"], q["enseigne"]) | vus.get(q["id"], {}), rang=len(M), W=None)
        if q.get("entree"):
            a, e = np.array(q["entree"][:2]) - o, np.array(q["entree"][2:]) - o
            w = float(np.hypot(*(e - a)))
            if w > 1.5:
                t = (e - a) / w
                m |= dict(A=a, T=t, W=w, N=np.array([t[1], -t[0]]))
        for cle in ("acces", "totem", "canopee"):
            if q.get(cle):
                m[cle] = [q[cle][0] - ctx.XO, q[cle][1] - ctx.YO, *q[cle][2:]]
        M.append(m)
        if q["forme"] in ("boite", "cellule") and any(habite(b) for c in q["batiments"][:1] for b in par.get(c, [])):
            m["forme"], m["W"] = "pied", None                    # la BD TOPO ignorait ces logements quand l'inventaire a été dressé
        if m["forme"] in ("pied", "galerie"):                    # au pied d'un immeuble ou dans une galerie : le bâtiment garde son style
            for b in (b for c in q["batiments"] for b in par.get(c, [])):
                b.pied += m["forme"] == "pied"
                if m["forme"] == "galerie" and b not in galeries:
                    galeries.append(b)
            continue
        m["enduit"] = any(banal(b) and b.g.area < 700 for c in q["batiments"][:1] for b in par.get(c, []))       # sans habit de marque : un petit bâtiment ordinaire est enduit, ses annexes avec lui
        for i, c in enumerate(q["batiments"]):
            for b in par.get(c, []):
                if not m["enseigne"] and not b.plat and b.sol > 900:   # en montagne, une boutique sans grande enseigne tient dans un bâtiment du pays
                    continue
                if i and (habite(b) or banal(b) and vieux(b)) and not _porte(m, b)[0]:      # maison ancienne ou résidence collée au magasin : elle n'en a pas l'habit
                    continue
                b.mags.append(m)
                b.annexe = i > 0 and (b.annexe or b.mag is None)
                if b.mag is None or (i == 0 and (b.annexe or m["aire"] > b.mag["aire"])):
                    b.mag, b.annexe = m, i > 0
                k += 1
        porte = max(((*_porte(m, b), -i, b) for i, c in enumerate(q["batiments"]) for b in par.get(c, [])), key=lambda v: v[:4], default=None)
        if porte and porte[2] > 0:                               # un seul bâtiment porte l'entrée et l'enseigne
            porte[4].hotes.append(m)
    for b in galeries:                                           # porche ou galerie collés à un magasin : habillés comme lui, pas en petite maison
        if not b.mags and (b.p.get("nature") == "Industriel, agricole ou commercial" or b.p.get("construction_legere")) and not int(b.p.get("nombre_de_logements") or 0):
            v = min((c for c in L if c.mags and c.mag["enseigne"] and abs(c.x - b.x) + abs(c.y - b.y) < 250), key=lambda c: (round(c.g.distance(b.g), 1), c.annexe), default=None)
            if v is not None and v.g.distance(b.g) < 1.5:
                b.mags, b.mag, b.annexe = [v.mag], v.mag, True
                k += 1
    for m in M:                                                  # l'auvent d'une station est dessiné avec ses pompes (decor_commerces.py) : pas de murs à sa place
        if m["nature"] == "station" and m.get("canopee"):
            x, y, cap, l, g, _ = m["canopee"]
            q = shapely.affinity.rotate(shapely.box(x - l / 2, y - g / 2, x + l / 2, y + g / 2), cap, use_radians=True)
            for b in L:
                if abs(b.x - x) + abs(b.y - y) < 40 and b.g.intersection(q).area > max(0.6 * b.g.area, 0.45 * q.area):
                    b.efface = True
    toits_vus(ctx, L, lab)
    ctx.journal("magasins :", len(M), "dans le bloc et ses bords,", k, "bâtiments habillés")


def abords(ctx, marge=7.0):
    """Bâtiments des grandes surfaces et le tour qu'on en fait (m) : quais de livraison, places handicapées peintes en bleu, bâches et goudron à l'ombre, que la photo aérienne fait prendre pour des piscines.
    Un marchand de piscines en a de vraies devant sa porte."""
    f = os.path.join(ctx.COM, "magasins.json")
    if not os.path.exists(f):
        return []
    C = {c for m in json.load(open(f, encoding="utf-8"))["magasins"] if m["nature"] == "magasin" and m["forme"] in ("boite", "cellule") and m["aire"] >= 350 and m["genre"] != "swimming_pool" for c in m["batiments"]}
    return [g.buffer(marge) for g, p in ctx.couche("batiment") if p.get("cleabs") in C]


def bilan(ctx):
    """Une ligne du journal par bloc, relue par essais/mesures/magasins_bilan.py : pour chaque magasin, le type dessiné de ses bâtiments et l'enseigne posée."""
    par, E = {}, {e[-1]: e for e in getattr(ctx, "_enseignes", [])}
    for b in getattr(ctx, "_bati", []):
        par.setdefault(b.p.get("cleabs"), []).append(b)
    R = []
    for m in getattr(ctx, "_magasins", []):
        e, f = E.get(m["rang"]), m["f"]
        if e or ctx.dedans(m["x"], m["y"]):                      # au bord du bloc, l'enseigne peut être posée par le voisin : il la signale aussi
            R.append(dict(id=m["id"], enseigne=m["enseigne"], nom=m["nom"], genre=m["genre"], nature=m["nature"], forme=m["forme"], aire=m["aire"], sur=m["sur"], parking=bool(m["parking"]), canopee=bool(m.get("canopee")), marque=f["marque"],
                          entree=round(math.atan2(m["N"][1], m["N"][0]), 3) if m["W"] else None, large=round(m["W"], 1) if m["W"] else None, types=[sorted({b.type for b in par.get(c, [])}) for c in m["batiments"]],
                          posee=dict(cap=e[3], l=e[4], h=e[5], pose=e[6], fond=e[7], lettres=e[8], texte=e[9], autour=f.get("entree") or "", z=round(e[2] - ctx.z1(e[0], e[1]), 1)) if e else None))
    if R:
        ctx.journal("MAGASINS", json.dumps(R, ensure_ascii=False, separators=(",", ":")))


def toits_vus(ctx, L, lab):
    """b.vu_toit : sa couleur médiane ; b.cuit, b.rouge : parts du toit couleur de tuile, et rouge comme une tôle laquée, sur la photo. Des parts, pas une moyenne : les lanterneaux et les rives blanches d'un supermarché de village font pâlir son toit de tuiles."""
    V = [b for b in L if b.mags]
    if not V:
        return
    l1, ix = lab[::2, ::2], [b.num for b in V]
    r, g, bl = (ctx.photo[..., k].astype(np.float32) + 1 for k in range(3))
    vif, n = r > 1.35 * bl, np.maximum(ndi.sum(l1 > 0, l1, ix), 1)
    for b, c, q, *m in zip(V, ndi.sum(vif & (g > 1.08 * bl), l1, ix) / n, ndi.sum(vif & (g <= 1.08 * bl), l1, ix) / n, *(ndi.median(v, l1, ix) for v in (r, g, bl))):
        b.cuit, b.rouge, b.vu_toit = float(c), float(q), np.array(m) - 1


def locomotive(b):
    """Fiche de l'enseigne qui donne sa couleur à tout un bâtiment partagé, ou None : le supermarché, malgré les boutiques de sa galerie, si aucune autre marque n'a ses propres murs ; sinon celle qui tient la moitié des façades."""
    P, T = {}, sum(m["W"] or 0 for m in b.mags)
    for m in b.mags:
        if m["f"]["bardage"]:
            q = P.setdefault(m["f"]["id"] or m["nom"], [0, m])
            q[0] += m["W"] or 0
    if not P:
        return None
    l, m = max(P.values(), key=lambda q: q[0])
    grand = m["genre"] == "supermarche"
    return m["f"] if len(b.mags) == 1 or len(P) == 1 and grand or l >= (0.5 if grand else 0.6) * T > 0 else None


def habille(b):
    """Matières d'un magasin ou de son annexe, à la place de celles du genre « commerce »."""
    F = [m["f"] for m in b.mags if m["nature"] != "station" or b.g.area > 60]
    if not F:
        return
    f = locomotive(b) or b.mag["f"]
    bardages = {f["bardage"]} if locomotive(b) else {g["bardage"] for g in F}
    vue = b._couleur.mur if getattr(b, "_couleur", None) and b._couleur.source == "releve" and not any(bardages) else None      # couleur du mur lue sur une photo de rue
    v, tole = b.vu_toit, None
    if b.cuit <= 0.45 and b.rouge > 0.45 and not b.plat and b.lu is not None:       # tôle rouge, que batiments_couverture.py prend pour de la terre cuite
        tole = b.lu.coul
    elif v is not None and b.g.area > 150 and v[0] < 1.08 * v[2] and b.cuit + b.rouge < 0.1:       # toit gris ou bleu (panneaux solaires, cour à matériaux) à qui sans_photo a prêté les tuiles des maisons voisines
        tole = photo20.lab(v / 255)[0]
        tole[0] = min(tole[0], CV.CLAIR)
    if tole is not None:
        c = CV.teinte(tole, np.random.default_rng(b.graine), "bac")
        if b.rouge > 0.45 or b.toit in CV.TUILES:
            b.toit, b.coltoit = "bac", c
        for m in b.modeles:
            if m.genre != "plat" and (b.rouge > 0.45 or m.mat in CV.TUILES):
                m.mat, m.col = "bac", c
    if b.cuit > 0.45:                                            # petit supermarché de village : toit de tuiles, plat ou en pente (couverture lue par batiments_couverture.py), et murs enduits
        b.mur = "enduit"
        b.col = vue if vue is not None else hexa("#e6dcc8" if not f["soubassement"] else f["soubassement"])
        b.sou = np.clip(b.col * 0.86, 0, 1)
    elif vieux(b) or not any(bardages) and b.mag.get("enduit"):   # vieux bâtiment, ou boutique sans habit de marque dans un bâtiment ordinaire : enduit, de la teinte choisie par batiments_couleurs.py
        b.mur = "enduit"
        b.sou = np.clip(b.col * 0.86, 0, 1)
    else:
        b.mur = "bardage"
        b.col = hexa(f["bardage"] if len(bardages) == 1 and f["bardage"] else "#cfd3d5")
        if vue is not None:
            b.col = vue
        b.sou = hexa(f["soubassement"]) if f["soubassement"] and len(bardages) == 1 else np.clip(b.col * 0.45 + 0.36, 0, 1)
    b.verre = bool(b.annexe and f.get("tour") and b.g.area < 200)
    if b.verre:                                                   # tour d'entrée toute vitrée, bâtiment à part dans les fichiers : la teinte de son verre, pas le bardage du magasin
        b.col = hexa(f["tour"])
    b.mur2, b.col2 = b.mur, b.col                                 # les quatre côtés du même habit : la matière des pignons a été tirée pour un commerce ordinaire
    b.volets = b.menuiserie = 1                                   # menuiseries anthracite : batiments_ouvertures.py reprend b.menuiserie, tirée pour une maison (vitrines vertes ou rouges sinon)
    b.socle, b.cadres, b.niv = False, False, 1


# ---------- façade d'entrée ----------
def _porte(m, b):
    """(vrai si le milieu de la façade du magasin est sur ce bâtiment, vrai si le mur est bien là et pas derrière celui d'un voisin, longueur commune la plus grande)."""
    from shapely.geometry.polygon import orient
    c = np.asarray(orient(b.g, 1.0).exterior.coords)[:, :2]
    best = (False, False, 0.0)
    for a, e in zip(c[:-1], c[1:]):
        L = float(np.hypot(*(e - a)))
        if L > 1.2:
            t = (e - a) / L
            r = recouvre(m, a, t, np.array([t[1], -t[0]]), L)
            if r:
                p = a + t * (r[0] + r[1]) / 2
                best = max(best, (r[0] <= r[2] + m["W"] / 2 <= r[1], abs(float((p - m["A"]) @ m["N"])) < 1.2, r[1] - r[0]))
    return best


def recouvre(m, a, t, n, L, s0=0.0, s1=None):
    """Morceau du mur (a, t, n, L) où se trouve l'entrée du magasin m : (début, fin, abscisse du bout gauche de la façade du magasin) ou None."""
    if not m["W"] or t @ m["T"] < 0.85:
        return None
    o = float((m["A"] - a) @ t)
    sa, sb = max(s0, o), min(L if s1 is None else s1, o + m["W"])
    if sb - sa < 1.2 or abs(float((a + t * (sa + sb) / 2 - m["A"]) @ m["N"])) > ECART:
        return None
    return sa, sb, o


def faces(b, P):
    """Rôle de chaque mur d'un magasin (rue = entrée, jardin = quai, cote), ou None si l'inventaire n'a pas donné l'entrée de ce bâtiment."""
    S = b.hotes
    if not S and not b.annexe:
        return None
    dedans = [any(recouvre(m, a, t, n, L) for m in S) for a, t, n, L, _ in P]
    if not any(dedans) and not b.annexe:
        return None
    if not S and not b.mag["W"]:
        return None
    N = S[0]["N"] if S else b.mag["N"]
    k = dedans.index(True) if any(dedans) else int(np.argmax([n @ N for _, _, n, _, _ in P]))
    b.rue = (P[k][0] + P[k][1] * P[k][3] / 2, P[k][2])
    return ["rue" if d else "jardin" if n @ N < -0.6 and not (b.annexe and not S) else "cote" for d, (_, _, n, _, _) in zip(dedans, P)]


def seuil(ctx, b):
    """Altitude du sol devant l'entrée du magasin : celle du parking, pas celle de la rue la plus proche."""
    if not b.hotes:
        return None
    m = max(b.hotes, key=lambda m: m["W"])
    return float(np.median(ctx.z(m["A"] + m["T"] * np.linspace(0.25, 0.75, 5)[:, None] * m["W"] + m["N"] * 1.2)))


# ---------- murs ----------
def morceau(w, sa, sb):
    """Le mur w réduit aux abscisses sa..sb."""
    v = copy.copy(w)                                             # avec tout ce que les façades ont décidé pour ce mur : visible de la rue, petits jours, balcons...
    v.s0, v.s1 = sa, sb
    if w.pente:
        k = max(0.01, w.s1 - w.s0)
        v.pente = tuple(w.pente[0] + (w.pente[1] - w.pente[0]) * (s - w.s0) / k for s in (sa, sb))
    v.coins = ("g" if "g" in w.coins and sa < w.s0 + 0.01 else "") + ("d" if "d" in w.coins and sb > w.s1 - 0.01 else "")
    return v


def tranches(b, w):
    """Le mur w coupé aux marches de son sommet (auvent bas au bout d'une galerie haute) et là où il plonge sous 2,4 m : chaque morceau garde sa hauteur, ses baies et son enseigne."""
    bas = b.z0 + 2.4
    V = [(w.s0, w.haut(w.s0 + 0.005)), *(q for q in w.profil if w.s0 < q[0] < w.s1), (w.s1, w.haut(w.s1 - 0.005))]
    if w.s1 - w.s0 < 3 or max(z for _, z in V) - min(z for _, z in V) < 1.2:
        return [w]
    R = []                                                       # [début, fin, sous 2,4 m, sommet le plus bas]
    for (s0, za), (s1, ze) in zip(V[:-1], V[1:]):
        if s1 - s0 < 0.02:
            if abs(ze - za) > 1.2 and R:
                R.append([s0, s0, None, 1e9])                    # une marche : morceau suivant
            continue
        c = [(s0, za), (s1, ze)]
        if (za < bas) != (ze < bas):
            c.insert(1, (s0 + (s1 - s0) * (bas - za) / (ze - za), bas))
        for (a, x), (e, y) in zip(c[:-1], c[1:]):
            k = (x + y) / 2 < bas
            if R and R[-1][2] in (k, None):
                R[-1][1:] = [e, k, min(R[-1][3], x, y)]
            else:
                R.append([a, e, k, min(x, y)])
    S = []                                                       # un ressaut de moins de 1,5 m de large ne coupe pas la façade
    for r in R:
        if S and (r[1] - r[0] < 1.5 and not r[2] or S[-1][2] == r[2] and abs(S[-1][3] - r[3]) < 1.2):
            S[-1][1], S[-1][3] = r[1], min(S[-1][3], r[3])
        else:
            S.append(list(r))
    return [morceau(w, a, e) for a, e, _, _ in S if e - a > 0.02] or [w]


def devantures(b, W, site):
    """w.boutiques : abscisse, le long de chaque mur, des commerces d'OpenStreetMap qui donnent dessus. Un commerce s'ouvre sur la rue la plus proche de son point, par le mur que l'on traverse en y allant."""
    for w in W:
        w.boutiques = []
    if not b.commerces or b.type in ("commerce", "hangar", "agricole", "serre", "eglise", "fort", "abri"):
        return
    for x, y, *_ in b.commerces:
        p = np.array([x, y])
        d, v = site.vers_rue(p)
        mieux = None
        for w in W:
            c = float(v @ w.n)
            if d > 45 or c < 0.3 or w.s1 - w.s0 < 2.4 or w.zb > w.sol[0]:
                continue
            k = float((w.A - p) @ w.n) / c                       # chemin jusqu'au mur, en allant vers la rue
            s = float((p + v * k - w.A) @ w.t)
            if -9 < k < d and w.s0 - 1 < s < w.s1 + 1 and (mieux is None or k > mieux[0]):
                mieux = k, w, min(max(s, w.s0 + 1), w.s1 - 1)
        if mieux:
            mieux[1].boutiques.append(mieux[2])


def attribue(V, C):
    """Numéro OpenStreetMap du commerce de chaque vitrine d'un bâtiment : le plus proche d'abord, un seul par vitrine ; -1 pour une vitrine de trop. L'ordre des listes mettait l'enseigne d'une rue sur l'autre."""
    R = [-1] * len(V)
    for d, i, k in sorted((math.hypot(v[0] - c[0], v[1] - c[1]), i, k) for i, v in enumerate(V) for k, c in enumerate(C)):
        if R[i] < 0 and C[k][2] not in R:
            R[i] = C[k][2]
    return R


def en_pente(b, w):
    """Mur à boutiques dont le trottoir n'est pas à la hauteur du plancher du bâtiment, ou qui n'est pas du côté de l'entrée : son rez-de-chaussée se cale sur ce trottoir (au_pied)."""
    return bool(getattr(w, "boutiques", None)) and (w.face != "rue" or max(abs(z + 0.12 - b.z0) for z in w.sol) > 0.6)


def au_pied(M, b, w, site, details):
    """Rez-de-chaussée commercial d'un immeuble (Le Perthus) ou d'un chalet de station (Les Angles) : le mur est coupé aux marches du toit, entre deux boutiques et tous les 14 m le long d'une rue en pente ;
    chaque morceau a ses vitrines au ras de son trottoir et ses étages de là jusqu'à son toit."""
    z0, pied, b.pied = b.z0, b.pied, 0                           # b.pied à zéro et boutiques retirées : facade() traite chaque morceau comme un mur ordinaire
    terre = w.sol != (z0, z0) and w.zb < w.sol[0]                # le mur part du sol, ni d'un toit voisin ni d'un volume plus bas
    pente = w.sol[1] - w.sol[0] if terre else abs(w.pente[1] - w.pente[0]) if w.pente else 0
    S = sorted(getattr(w, "boutiques", None) or [])
    for v in tranches(b, w):
        n = max(1, math.ceil((v.s1 - v.s0) / 14)) if pente > 0.6 else 1
        K = [v.s0 + (v.s1 - v.s0) * k / n for k in range(n + 1)]
        for s in ((p + q) / 2 for p, q in zip(S[:-1], S[1:]) if q - p > 4):
            j = int(np.argmin([abs(s - k) for k in K]))          # une coupe déjà proche se déplace entre les deux boutiques, sinon on en ajoute une
            if v.s0 + 4 < s < v.s1 - 4:
                K = sorted((*(K[:j] + K[j + 1:] if 0 < j < len(K) - 1 and abs(K[j] - s) < 4 else K), s))
        for sa, sb in zip(K[:-1], K[1:]):
            c = morceau(v, sa, sb) if len(K) > 2 else v
            c.boutiques = []
            if terre:                                            # étages comptés depuis ce trottoir, même loin sous le plancher du bâtiment
                z = site.ctx.z(c.A + c.t * np.linspace(c.s0, c.s1, 5)[:, None] + c.n * 0.15)
                c.sol, c.pente = (float(z.min()), float(z.max())), (float(z[0]), float(z[-1]))
                if c.face != "aveugle":
                    b.z0 = c.sol[1] + 0.08
                    q = np.array([(np.array(q[:2]) - c.A) @ np.stack([c.t, c.n], 1) for q in b.commerces]).reshape(-1, 2)
                    if pied and ((q[:, 0] > c.s0 - 2) & (q[:, 0] < c.s1 + 2) & (np.abs(q[:, 1]) < 9)).any() or any(c.s0 - 0.01 <= s <= c.s1 + 0.01 for s in S):
                        c.face = "rue"                           # boutiques relevées derrière ce mur : des vitrines, même sur un côté
            elif c.pente:
                c.sol = (min(c.pente), max(c.pente))
                if c.face != "aveugle":
                    b.z0 = max(z0, c.sol[1] + 0.08)
            FA.facade(M, b, c, site, details)
            b.z0 = z0
    b.pied = pied


def fronton(M, b, w, z0):
    """Haut du mur, de l'horizontale z0 au profil du toit : de la couleur du magasin au-dessus de sa façade, de celle du bâtiment ailleurs."""
    s = w.s0
    for sa, sb, _, m in sorted(((*r, m) for m in b.hotes for r in [recouvre(m, w.A, w.t, w.n, w.L, w.s0, w.s1)] if r), key=lambda r: r[0]):
        sa = max(sa, s)
        if sb - sa > 0.6 and b.mur == "bardage" and m["f"]["bardage"]:
            FA.pignon(M, b, morceau(w, s, sa), z0)
            FA.pignon(M, b, morceau(w, sa, sb), z0, None, hexa(m["f"]["bardage"]))
            s = sb
    FA.pignon(M, b, morceau(w, s, w.s1), z0)


def plein(M, b, w, zt, za=None, col=None, sou=None, hs=1.0):
    """Mur sans ouverture : soubassement de béton puis bardage ; tout enduit sous un toit de tuiles."""
    if w.s1 - w.s0 < 0.03:
        return
    col = b.col if col is None else col
    if za is None:
        zs = max(w.sol) + hs if w.zb < max(w.sol) + 0.1 else w.zb   # mur au-dessus d'un voisin plus bas : pas de soubassement
        if zs > w.zb + 0.05:
            zs = min(zs, zt)
            FA.aveugle(M, b, w, w.s0, w.s1, w.zb, zs, "beton" if b.mur == "bardage" else b.mur, b.sou if sou is None else sou)
        za = zs
    if zt - za > 0.03:
        FA.aveugle(M, b, w, w.s0, w.s1, za, zt, b.mur, col)


def baies(M, b, w, types, z0, hb, zt, col, sou):
    """Rez-de-chaussée ouvert sur toute la largeur de w, bardage au-dessus. Les travées enterrées restent pleines."""
    n = len(types)
    cw = (w.s1 - w.s0) / n
    types = ["AVEUGLE" if -w.hsol(w.s0 + (k + 0.5) * cw, z0) > (0.8 if t == "VITRINE" else 0.45) else t for k, t in enumerate(types)]
    FA.bande(M, b, w, z0, hb, 1, types, cw, 0.0, w.zb, 0, "beton", sou)
    plein(M, b, w, zt, z0 + hb, col)


def verriere(M, b, w, zt, z0, porte=False):
    """Mur de verre d'une tour d'entrée : travées de 2,6 m du pied au sommet, un étage tous les 3,2 m, verre du sol au plafond en petits carreaux (le dessin des serres : une vitrine montrerait des étagères à l'étage), rive lisse de la teinte du verre."""
    bas = w.zb if w.zb > z0 + 0.3 else z0                        # au-dessus du magasin voisin, le verre part de son toit
    L, h = w.s1 - w.s0, zt - 0.35 - bas
    if L < 0.8 or h < 1.6:
        plein(M, b, w, zt)
        return
    n, k = max(1, round(L / 2.6)), max(1, round(h / 3.2))
    t, pied = ["SERRE"] * n, w.zb if bas == z0 else None
    if porte:
        t[n // 2] = "HALL"
    FA.bande(M, b, w, bas, h / k, 1, t, L / n, 0.0, pied, int(pied is None), "beton", b.col)
    if k > 1:
        FA.bande(M, b, w, bas + h / k, h / k, k - 1, ["SERRE"] * n, L / n, 0.0, None, 1, "beton", b.col)
    FA.aveugle(M, b, w, w.s0, w.s1, bas + h, zt, "beton", b.col)


def mur(M, b, w, zt):
    """Un mur de magasin, de son pied au sommet zt."""
    b.__dict__.setdefault("sou", np.clip(b.col * 0.45 + 0.36, 0, 1))
    z0, h = b.z0, zt - b.z0
    if b.annexe and getattr(b, "verre", False) and not any(recouvre(m, w.A, w.t, w.n, w.L, w.s0, w.s1) for m in b.hotes):
        verriere(M, b, w, zt, z0)
        return
    if w.zb > z0 + 0.3 or h < 2.4 or w.face == "aveugle":
        plein(M, b, w, zt)
        return
    S = []
    for m in b.hotes:
        r = recouvre(m, w.A, w.t, w.n, w.L, w.s0, w.s1)
        if r:
            S.append([*r, m])
    S.sort(key=lambda r: r[0])
    if not S and w.face == "rue":                                # commerce hors inventaire : vitrine au milieu, sans couleur inventée
        L = w.s1 - w.s0
        d = min(L, max(3.0, 0.55 * L))
        a = w.s0 + (L - d) / 2
        for x, y in ((w.s0, a), (a + d, w.s1)):
            plein(M, b, morceau(w, x, y), zt)
        n = max(1, round(d / 3.2))
        v = morceau(w, a, a + d)
        baies(M, b, v, ["VITRINE"] * n, z0, min(3.3, h), zt, None, b.sou)
        b.libres.append(("vitrine", w, a, a + d, z0, min(3.3, h) / 0.96))
        return
    if not S:
        quai(M, b, w, zt, z0, h)
        return
    s = w.s0
    for i, (sa, sb, o, m) in enumerate(S):
        sa = max(sa, s)
        if sb - sa < 0.6:
            continue
        plein(M, b, morceau(w, s, sa), zt)
        entree(M, b, morceau(w, sa, sb), o, m, zt, z0, h)
        s = sb
    plein(M, b, morceau(w, s, w.s1), zt)


def quai(M, b, w, zt, z0, h):
    """Mur arrière : une à trois portes sectionnelles selon la surface, si le sol est de plain-pied."""
    L = w.s1 - w.s0
    n = 0 if w.face != "jardin" or b.g.area < 450 or L < 9 or h < 3.4 or not b.mag else 1 + (b.g.area > 2200) + (b.g.area > 6000)
    if not n or max(abs(w.hsol(w.s0 + L * k, z0)) for k in (0.3, 0.5, 0.7)) > 1.4:
        plein(M, b, w, zt)
        return
    n = min(n, int(L / 5))
    d, a = 3.6 * n, w.s0 + L * 0.62 - 1.8 * n
    a = min(max(a, w.s0 + 0.5), w.s1 - d - 0.5)
    plein(M, b, morceau(w, w.s0, a), zt)
    v = morceau(w, a, a + d)
    pied = float(np.mean(v.pente)) if v.pente else z0
    baies(M, b, v, ["INDUS"] * n, pied, min(4.0, zt - pied - 0.2), zt, None, b.sou)
    plein(M, b, morceau(w, a + d, w.s1), zt)


def entree(M, b, w, o, m, zt, z0, h):
    """La part de façade d'un magasin portée par le mur w ; o : abscisse du bout gauche de sa façade."""
    f, W = m["f"], m["W"]
    col = b.col if b.mur != "bardage" or not f["bardage"] or b.annexe and f.get("tour") else hexa(f["bardage"])
    sou = b.sou if not f["soubassement"] or b.mur != "bardage" else hexa(f["soubassement"])
    vol = f["volume"] if W > 7 else "boite"
    if f["atelier"]:                                             # une vitrine pour le bureau, puis des portes d'atelier
        n = max(1, round((w.s1 - w.s0 - 1.0) / 4.0))
        hb = min(4.0, h - 0.7) if h > 3.4 else h - 0.2
        L = min(w.s1 - w.s0, 4.0 * min(n, 7))
        a = w.s0 + (w.s1 - w.s0 - L) / 2
        types = ["INDUS"] * min(n, 7)
        if n > 1:
            types[0 if m["rang"] % 2 else -1] = "VITRINE"
        g0, g1 = a, a + L
    else:
        L = min(W - 0.5, max(min(W - 0.5, 4.2), W * f["vitrage"]))
        hb = min(5.4, h - 1.0) if vol == "vitree" and h > 4.4 else min(3.3, h - 0.55 if h > 3.6 else h - 0.12)
        g0, g1 = max(w.s0, o + (W - L) / 2), min(w.s1, o + (W + L) / 2)
        types = ["VITRINE"] * max(1, round((g1 - g0) / 3.1))
        if len(types) > 2:
            types[len(types) // 2] = "HALL"
    if getattr(b, "verre", False):
        verriere(M, b, w, zt, z0, True)
    elif g1 - g0 > 1.5:
        plein(M, b, morceau(w, w.s0, g0), zt, None, col, sou)
        baies(M, b, morceau(w, g0, g1), types, z0, hb, zt, col, sou)
        plein(M, b, morceau(w, g1, w.s1), zt, None, col, sou)
    else:
        plein(M, b, w, zt, None, col, sou)
    c = o + W / 2
    note = (w.s0 <= c <= w.s1, w.s1 - w.s0)
    if m["rang"] not in b.fronts or note > b.fronts[m["rang"]][0]:
        b.fronts[m["rang"]] = (note, m, w, min(max(c, w.s0 + 0.5), w.s1 - 0.5), g0, g1, hb, zt, vol, col)


# ---------- volumes et enseignes ----------
def _boite(M, w, c, d0, d1, za, zb, larg, col, mat="bardage", faces=12, couche="murs"):
    """Boîte accrochée au mur w : centre c le long du mur, de d0 à d1 m devant lui, de za à zb."""
    if zb - za < 0.02 or larg < 0.02:
        return
    p = np.array(w.p(c, 0)[:2]) + w.n * (d0 + d1) / 2
    M.boite(couche, (p[0], p[1], (za + zb) / 2), (larg, d1 - d0, zb - za), math.atan2(w.t[1], w.t[0]), hexa(col) if isinstance(col, str) else col, UNI[mat], faces)


def _emprise(w, c, larg, d0, d1):
    a, n, t = np.array(w.p(c, 0)[:2]), w.n, w.t
    return shapely.Polygon([a + t * s * larg / 2 + n * d for s, d in ((-1, d0), (1, d0), (1, d1), (-1, d1))])


def finit(M, b, site, ctx):
    """Tout ce qui dépasse des murs, puis l'enseigne de chaque magasin."""
    M.marque = "magasin"
    pris = []
    for note, m, w, c, g0, g1, hb, zt, vol, col in sorted(b.fronts.values(), key=lambda v: (-v[1]["W"], v[1]["rang"])):
        facade(M, b, site, m, w, c, g0, g1, hb, vol, col, pris)
    for m in b.hotes:
        if m["rang"] not in b.fronts and _texte(m):
            sas(M, b, site, ctx, m)
    toiture(M, b, ctx)


def sas(M, b, site, ctx, m):
    """Entrée d'un magasin dont le mur ne peut pas en porter une (rive trop basse, mur caché par un voisin) : un petit sas devant, avec l'enseigne au-dessus de la porte."""
    f, W, texte = m["f"], m["W"], _texte(m)
    un = largeur(texte)
    def recul(s):
        """Distance à laquelle poser le sas : 0 contre le mur, ou de l'autre côté d'une véranda ou d'un auvent fermé collé devant la porte (moins de 12 m)."""
        P = m["A"] + m["T"] * W * s + np.arange(0.6, 14.0, 0.5)[:, None] * m["N"]
        d = 0.0
        for k, v in enumerate(site.voisin(P)[0]):
            if v and 0.6 + 0.5 * k - d < 2.6:
                d = 0.6 + 0.5 * k + 0.3
        return d if d < 12 and site.libre(m["A"] + m["T"] * W * s + m["N"] * (d + 1.6)) else None
    d, s = min(((r, k, s) for k, s in enumerate((0.5, 0.35, 0.65, 0.2, 0.8)) for r in [recul(s)] if r is not None), default=(None, 0, None))[::2]
    if s is None:
        return
    A = m["A"] + m["N"] * d
    zs = float(ctx.z1(*(A + m["T"] * W * s + m["N"] * 1.6)))
    w = FA.Mur(A, m["T"], m["N"], W, [(0, zs + 3.6), (W, zs + 3.6)], 0.0, W)
    lw = min(W - 0.2, max(4.2, un * 0.6 * 1.15 + 0.4))
    c = min(max(W * s, lw / 2), W - lw / 2)
    teinte = f["entree"] or f["fond"] or f["accent"] or "#d5d9db"
    H = min(0.6, f["hl"], 0.86 * lw / un)
    _boite(M, w, c, -0.8, 0.45, zs - 0.6, zs + 3.6, lw, teinte, "enduit", 12)
    _boite(M, w, c, 0.45, 0.52, zs + 0.02, zs + 2.35, min(lw - 1.0, 3.2), "#1f262b", "enduit", 12)
    b.saillies.append(_emprise(w, c, lw, 0.0, 0.45))
    p = np.array(w.p(c, 0)[:2]) + w.n * 0.47
    b.enseignes.append([round(float(p[0]), 2), round(float(p[1]), 2), round(zs + 2.97 - H / 2, 2), round(math.atan2(w.n[1], w.n[0]), 3), round(un * H, 2), round(H, 2), "panneau", teinte, lisible(f["lettres"], teinte), texte, m["rang"]])


def _texte(m):
    """Ce qui est écrit sur la façade : le nom de l'enseigne ; un retrait de commandes ajoute « Drive », une station porte le sien sur l'auvent."""
    return {"magasin": m["f"]["nom"], "drive": m["f"]["nom"] + ("" if "drive" in m["f"]["nom"].lower() else " Drive")}.get(m["nature"], "")


def facade(M, b, site, m, w, c, g0, g1, hb, vol, col, pris):
    f, z0 = m["f"], b.z0
    haut = min(w.haut(s) for s in (max(w.s0, c - 2), c, min(w.s1, c + 2)))
    L, za = w.s1 - w.s0, z0 + hb                                 # largeur de la façade sur ce mur, dessus des baies
    texte = _texte(m)
    un = largeur(texte) if texte else 0
    H = min(H_MAX, max(H_MIN, f["hl"] * min(1.35, max(0.55, math.sqrt(m["W"] / 35)))))
    place = L - 0.6
    if un * H > 0.8 * place:
        H = max(0.3, 0.8 * place / un)
    prof = next((d for d in ((1.3, 0.6) if vol == "portique" else (0.9, 0.5)) if all(site.libre(np.array(w.p(c + s, 0)[:2]) + w.n * (d + 0.5)) for s in (-2.5, 0, 2.5))), 0.25)
    teinte = f["entree"] or f["accent"]
    pose = f["pose"] if b.plat or f["pose"] != "toit" or f.get("vu") else "haut"
    d, support, fond = 0.0, None, f["fond"]
    mat_fond = "#%02x%02x%02x" % tuple(int(v * 255) for v in np.clip(col, 0, 1))
    hyper = vol == "portique" and m["aire"] > 6000 and m["W"] > 25      # hypermarché derrière une galerie basse : son porche la dépasse et porte de grandes lettres (Auchan, Porte d'Espagne : à 2,9 m du sol avant)
    if vol in ("portique", "tour") and (hyper or haut - z0 > 3.4) and L > 7:
        e = min(max(0.24 * m["W"], 6), 13) if vol == "portique" else min(max(0.2 * m["W"], 5), 9)
        e = min(0.85 * L, max(e, min(0.5 * m["W"], un * H * 1.08)))
        if un * H > 0.94 * e:
            H = max(0.35, 0.94 * e / un)
        c = min(max(c, w.s0 + e / 2), w.s1 - e / 2)
        top = haut + (1.2 if vol == "portique" else 1.9)
        if hyper:
            top = max(top, z0 + 7.0)
        bas = min(za + 0.1, z0 + 3.5)
        pil = 0.7 if vol == "portique" else min(2.2, max(0.6, (e - 3.8) / 2))
        teinte = teinte or mat_fond
        pied = min(w.sol) - 0.4
        for s in (-1, 1):
            _boite(M, w, c + s * (e - pil) / 2, 0.0, prof, pied, bas, pil, teinte, "enduit", 8)
            if prof > 0.55:
                b.saillies.append(_emprise(w, c + s * (e - pil) / 2, pil, 0.0, prof))
        _boite(M, w, c, -0.5, prof, bas, top, e, teinte, "enduit", 12)
        support, d = "portique", prof
        place, z1, z2 = e, bas + 0.25, top - 0.25
        if pose == "toit":
            pass
        elif fond and pose == "panneau" and abs(_lum(fond) - _lum(teinte)) < 0.04:
            fond, mat_fond = None, teinte                        # tour déjà de la couleur du panneau
        else:
            mat_fond = teinte
        haut = top
    else:
        z1, z2 = za + 0.15, haut - 0.2
        if vol == "vitree":                                      # rive métallique tout le long, panneau au bout de la façade
            _boite(M, w, (w.s0 + w.s1) / 2, 0.0, 0.32, haut - (0.95 if f.get("rive") else 0.42), haut + 0.05, L, f.get("rive") or "#9aa1a8", "bardage", 12)
            if pose == "panneau":                                # devant la rive, un peu plus haut qu'elle
                c, d, z1, z2 = w.s1 - 0.8 - min(0.4 * L, (un + 1.2) * H / 2), 0.3, za + 0.1, haut + 0.35
        elif vol in ("boite", "tuiles", "auvent") and pose != "bandeau" and not f["atelier"] and g1 - g0 > 4 and haut - za > 0.9 and m["aire"] > 350:
            av = min(1.7, prof + 0.8)
            _boite(M, w, (g0 + g1) / 2, 0.0, av, za + 0.02, za + 0.26, g1 - g0 + 0.8, np.clip(np.asarray(col) * 0.62, 0, 1) if b.mur == "bardage" else [0.86, 0.84, 0.80], "bardage", 12)
            z1 = za + 0.4
    if f["accent"] and f["connue"] and vol == "boite" and b.mur == "bardage" and b.plat and f["accent"] != f["bardage"]:      # filet de couleur en tête de façade
        _boite(M, w, (w.s0 + w.s1) / 2, 0.0, 0.07, haut - 0.22, haut + 0.02, L, f["accent"], "enduit", 10)
        z2 -= 0.1
    if not texte:
        return
    # l'enseigne
    def centre(l):
        """Milieu d'une enseigne de l mètres : celui de la façade, ramené sur ce mur pour qu'elle ne rentre pas dans l'avancée ou l'angle d'à côté."""
        return c if support or l > L else min(max(c, w.s0 + min(l / 2 + 0.15, L / 2)), w.s1 - min(l / 2 + 0.15, L / 2))
    lettres = f["lettres"]
    z2 = max(z2, z1 + 0.05)
    if f["connue"] and m["aire"] > 350 and support is None and pose in ("haut", "panneau") and z2 - z1 < 1.3 * H:      # façade basse : l'enseigne d'une grande surface dépasse de la rive plutôt que de rapetisser
        z2 = z1 + min(1.75 * H, max(z2 - z1, 1.45))
    if pose == "bandeau":
        lw = min(L - 0.1, max(g1 - g0 + 0.6, un * H + 1.0))
        c = min(max((g0 + g1) / 2, w.s0 + lw / 2), w.s1 - lw / 2)
        lh = max(0.7, 1.6 * H)
        zb = za + 0.02
        fond = fond or mat_fond
        _boite(M, w, c, 0.0, d + 0.12, zb, zb + lh, lw, fond, "enduit", 12)
        z, dd = zb + (lh - H) / 2, d + 0.12
        lettres = lisible(lettres, fond)
    elif pose == "toit":
        fond, c = None, centre(un * H)
        pignon = max(w.haut(min(max(c + s * un * H, w.s0), w.s1)) for s in (-0.5, -0.25, 0, 0.25, 0.5)) > haut + 0.15       # lettres debout sur une rive, devant un mur qui monte plus haut : posées derrière, il les coupait (Netto d'Ille)
        z, dd = haut + 0.12, d - 0.25 if support else 0.2 if pignon else -0.2
        _boite(M, w, c, dd - 0.10, dd - 0.02, haut - 0.02, haut + 0.14, un * H, SOMBRE, "enduit", 10, "details")
        if _lum(lettres) > 0.93:
            lettres = f.get("dominante") or lettres
    else:
        if pose == "haut" and (not fond or fond == BLANC or _lum(fond) > 0.85) and lisible(lettres, mat_fond) == lettres:
            fond = None
        if pose == "haut" and fond is None and lisible(lettres, mat_fond) != lettres:
            lettres = lisible(lettres, mat_fond)
        if fond:
            lh = 1.75 * H
            if lh > z2 - z1:                                     # pas assez de mur au-dessus des baies : lettres plus petites, puis panneau qui dépasse du toit
                H = max(min(H, 0.5), (z2 - z1) / 1.75)
                lh = 1.75 * H
            lw = min(place, (un + 1.3) * H)
            zb = max(z1, min(z2 - lh, z1 + 0.55 * (z2 - z1 - lh)))
            c = centre(lw)
            _boite(M, w, c, 0.0 if not support else d - 0.02, d + 0.14, zb, zb + lh, lw, fond, "enduit", 12)
            z, dd = zb + (lh - H) / 2, d + 0.14
            lettres = lisible(lettres, fond)
        else:
            if 1.25 * H > z2 - z1:
                H = max(min(H, H_MIN), (z2 - z1) / 1.25)
            z, dd = z1 + max(0.0, 0.6 * (z2 - z1 - H)), d
            c = centre(un * H)
    lt = un * H
    p = np.array(w.p(c, 0)[:2]) + w.n * (dd + 0.02)
    b.enseignes.append([round(float(p[0]), 2), round(float(p[1]), 2), round(float(z), 2), round(math.atan2(w.n[1], w.n[0]), 3), round(lt, 2), round(H, 2), pose, fond or "", lettres, texte, m["rang"]])


# ---------- toit ----------
def equipements(ctx, L, lab, Z):
    """Climatiseurs, extracteurs et édicules des grands toits plats, relevés sur le laser : [(x, y, z du toit, longueur, largeur, hauteur)] par bâtiment."""
    grands = [b for b in L if b.type in ("commerce", "hangar", "immeuble", "ecole") and b.plat and b.g.area > 300]
    for b in L:
        b.equipements = []
    if not grands:
        return
    num = np.zeros(int(lab.max()) + 1, bool)
    num[[b.num for b in grands]] = True
    d = np.where(np.isfinite(Z), ctx.mns - np.nan_to_num(Z), 0)
    dedans = ndi.binary_erosion(num[lab], iterations=2)
    for ax in (0, 1):
        for s in (2, -2):
            dedans &= np.roll(lab, s, ax) == lab
    q, n = ndi.label((d > 0.55) & dedans)
    if not n:
        return
    par = {b.num: b for b in grands}
    for k, sl in enumerate(ndi.find_objects(q), 1):
        r, c = np.nonzero(q[sl] == k)
        if not 4 <= len(r) <= 260:
            continue
        r, c = r + sl[0].start, c + sl[1].start
        b = par.get(int(np.bincount(lab[r, c]).argmax()))
        h = float(np.percentile(d[r, c], 75))
        if b is None or not 0.6 < h < 3.2 or len(b.equipements) > 24:
            continue
        P = np.column_stack([(c + 0.5) * 0.5 - ctx.MARGE, ctx.COTE + ctx.MARGE - (r + 0.5) * 0.5])
        u, v = np.array([math.cos(b.ang), math.sin(b.ang)]), np.array([-math.sin(b.ang), math.cos(b.ang)])
        s, t = P @ u, P @ v
        l, g = float(np.ptp(s)) + 0.5, float(np.ptp(t)) + 0.5
        if len(r) * 0.25 < 0.4 * l * g or max(l, g) > 14:        # forme trop éclatée : pas un appareil
            continue
        o = u * (s.max() + s.min()) / 2 + v * (t.max() + t.min()) / 2
        if b.g.boundary.distance(shapely.Point(o)) < 2.2:        # morceau de l'acrotère, pas un appareil
            continue
        b.equipements.append((float(o[0]), float(o[1]), float(np.nanmedian(Z[r, c])), l, g, h))


def parapets(ctx, L, lab, Z):
    """Hauteur de l'acrotère des grands magasins à toit plat, lue sur le laser le long des murs libres (médiane du plus haut point à 1 m du bord, comptée depuis le toit) : b.parapet, relu par batiments_toits.couvre. Sous 70 cm, la hauteur ordinaire suffit."""
    for b in L:
        b.parapet = 0.0
        if not (b.mags and b.plat and b.type == "commerce" and b.g.area >= 350 and b.g.geom_type == "Polygon"):
            continue
        c = np.asarray(shapely.geometry.polygon.orient(b.g, 1.0).exterior.coords)[:, :2]
        H = []
        for a, e in zip(c[:-1], c[1:]):
            l = float(np.hypot(*(e - a)))
            if l < 2:
                continue
            t = (e - a) / l
            n = np.array([t[1], -t[0]])
            P = a + t * np.arange(0.5, l, 1.0)[:, None]
            f = lambda d: (np.clip(((ctx.COTE + ctx.MARGE - (P - n * d)[:, 1]) * 2).astype(int), 1, lab.shape[0] - 2), np.clip((((P - n * d)[:, 0] + ctx.MARGE) * 2).astype(int), 1, lab.shape[1] - 2))
            (r0, k0), toit, dehors = f(0.5), Z[f(2.5)], lab[f(-1.5)]
            haut = np.max([ctx.mns[r0 + i, k0 + j] for i in (-1, 0, 1) for j in (-1, 0, 1)], axis=0)
            H.append((haut - toit)[(dehors == 0) & np.isfinite(toit) & (lab[f(2.5)] == b.num)])
        H = np.concatenate(H) if H else np.zeros(0)
        h = float(np.median(H)) if len(H) > 15 else 0.0
        if 0.7 < h < 3.5:
            b.parapet = round(h, 2)
    H = sorted(b.parapet for b in L if b.parapet)
    if H:
        ctx.journal("magasins :", len(H), "acrotères de plus de 70 cm, médiane", H[len(H) // 2], "m, le plus haut", H[-1])


def toiture(M, b, ctx):
    """Appareils relevés sur le toit, et lanterneaux de désenfumage sur les grands toits plats (un pour 200 m2, la règle des magasins)."""
    if not b.plat:
        return
    M.marque = "toit magasin"
    gris = [0.72, 0.74, 0.75]
    for x, y, z, l, g, h in b.equipements:
        M.boite("details", (x, y, z + h / 2 + 0.1), (l, g, max(0.2, h - 0.2)), b.ang, gris, UNI["bardage"], 10)
    if b.g.area < 900 or b.type != "commerce":
        return
    pas = 14.0
    u, v = np.array([math.cos(b.ang), math.sin(b.ang)]), np.array([-math.sin(b.ang), math.cos(b.ang)])
    dans = b.g.buffer(-3.0)
    C = np.asarray(b.g.exterior.coords)[:, :2]
    S, U = C @ u, C @ v
    X = np.array([u * s + v * t for s in np.arange(S.min() + 6, S.max() - 5, pas) for t in np.arange(U.min() + 6, U.max() - 5, pas)]).reshape(-1, 2)
    if not len(X):
        return
    X = X[shapely.contains_xy(dans, X[:, 0], X[:, 1])][:60]
    z = b.z_toit(X)
    for (x, y), k in zip(X, z):
        if np.isfinite(k) and all(math.hypot(x - q[0], y - q[1]) > 1.5 + max(q[3], q[4]) / 2 for q in b.equipements):
            M.boite("details", (x, y, k + 0.2), (1.6, 1.6, 0.4), b.ang, [0.90, 0.92, 0.92], UNI["enduit"], 10)
