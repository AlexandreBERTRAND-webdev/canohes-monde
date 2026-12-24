"""Fabrique les textures des bâtiments dans public/bati/ (à relancer seulement si on change un dessin ou une matière).
Usage : python v2/jeu/outils/textures_batiments.py <dossier de travail> [matieres|travees]

- matieres.webp, matieres_n.webp : 16 matières de 512 px (4 x 4), photos CC0 de Poly Haven ramenées à une moyenne grise pour prendre la couleur
  du bâtiment, et leurs reliefs. Ordre = MUR puis TOIT de v2/generateur/batiments_styles.py.
- travees_c.webp (couleur et ombre), travees_m.webp (masques : rouge = mur, vert = menuiserie teintée, bleu = vitre), travees_n.webp (relief ;
  bleu = encadrement) : 40 travées de façade de 384 px (8 x 5), dessinées ici. Une travée = 3,0 m x 2,9 m, soit 130 pixels par mètre.
Tout près du joueur, ces dessins habillent de vraies baies modelées : si une ouverture change de place ou de taille ici, mettre à jour BAIES dans
v2/jeu/src/rendu/batiments_formes.js."""
import io, json, math, os, sys, urllib.request
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(os.path.dirname(ICI), "public", "bati")

# nom Poly Haven, « enduit », « cayrou » ou None pour une matière fabriquée ici ; contraste ; part gardée de la variation de teinte
MATIERES = [("enduit fin", 1, 1), ("enduit gratté", 1, 1), ("stone_wall", .95, .7), ("cayrou", 1, 1), ("brick_wall_006", .85, .6), ("box_profile_metal_sheet", .8, 0),
            ("concrete_wall_008", .9, .5), ("hinoki_planks", 1, .6), ("clay_roof_tiles_02", .85, .42), ("roof_09", .9, .6), ("roof_slates_03", 1, .6), ("roof_slates_02", .9, .6), ("corrugated_iron", .8, 0),
            ("gravel_floor_02", .8, .5), (None, 1, 1), ("brown_floor_tiles", .9, .6)]


def telecharge(nom, carte, dos):
    f = os.path.join(dos, f"{nom}_{carte}.jpg")
    if not os.path.exists(f):
        ag = {"User-Agent": "outil-textures/1.0"}
        j = json.load(urllib.request.urlopen(urllib.request.Request(f"https://api.polyhaven.com/files/{nom}", headers=ag), timeout=60))
        u = j[carte]["1k"]["jpg"]["url"]
        open(f, "wb").write(urllib.request.urlopen(urllib.request.Request(u, headers=ag), timeout=120).read())
    im = Image.open(f).convert("RGB")
    if im.height < im.width:                                     # image en bande : répétée et décalée à chaque rang, pour obtenir un carré sans rayures
        a = np.asarray(im)
        im = Image.fromarray(np.concatenate([np.roll(a, k * 397, 1) for k in range(round(im.width / im.height))]))
    return np.asarray(im.resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255


def enduit(gratte):
    """Enduit de façade fabriqué ici, sans direction ni motif qui se répète à l'oeil : grain de sable, creux du grattage, nuages très légers.
    Renvoie (couleur autour de 0,5 ; relief codé en 0..1)."""
    g = np.random.default_rng(66 + gratte)
    couche = lambda sigma: (lambda a: a / a.std())(ndi.gaussian_filter(g.normal(size=(512, 512)), sigma, mode="wrap"))
    grain, creux, nuage = couche(.8), couche(2.2 if gratte else 3.5), couche(26)
    trous = np.clip(couche(1.6) - 1.7, 0, 1.5)                   # petits manques laissés par les grains arrachés
    h = (.45 * grain + .9 * creux - 1.6 * trous) if gratte else (.35 * grain + .35 * creux)
    c = .5 * (1 + (.030 * grain + .030 * creux - .10 * trous if gratte else .018 * grain + .012 * creux) + .018 * nuage)
    gy, gx = (np.roll(h, 1, k) - np.roll(h, -1, k) for k in (0, 1))
    f = .16 if gratte else .10
    n = np.dstack([gx * f, -gy * f, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return np.repeat(c[..., None], 3, 2).astype(np.float32), (n * .5 + .5).astype(np.float32)


def cayrou():
    """Mur roussillonnais : lits de galets de rivière noyés dans la chaux, coupés de deux rangs de cayrous (briques longues et plates). 2,2 m de côté, se répète sans couture.
    Renvoie (couleur autour de 0,5 ; relief codé en 0..1)."""
    g, n, m = np.random.default_rng(66), 512, 2.2
    y, x = (np.mgrid[0:n, 0:n] + .5) / n * m
    bruit = lambda sigma: (lambda a: a / a.std())(ndi.gaussian_filter(g.normal(size=(n, n)), sigma, mode="wrap"))
    fin, moyen = bruit(1.0), bruit(5)
    h = .004 * moyen + .0012 * fin                               # relief en m ; le mortier est au nu, un peu creusé autour des pierres
    c = np.array([1.12, 1.03, .88]) * (1 + .05 * fin + .05 * moyen)[..., None]
    boucle = lambda d: (d + m / 2) % m - m / 2
    y0 = 0.0
    for k, (haut, briques, galets) in enumerate(((.50, 2, 3), (.36, 1, 2), (.46, 2, 2), (.41, 2, 2), (.47, 1, 3))):       # la main du maçon : jamais deux lits pareils
        for rang in range(briques):
            yb, a = y0 + .035 + rang * .066, g.uniform(0, .4)
            fin_ = a + m
            while a < fin_ - .1:
                l = min(g.uniform(.24, .40), fin_ - a)
                if fin_ - a - l < .12:
                    l = fin_ - a
                dx, dy = np.abs(boucle(x - (a + l / 2))) - (l / 2 - .009), np.abs(boucle(y - yb - .006 * np.sin(x / m * 2 * np.pi * (1 + k % 3) + k) - .003 * np.sin(a * 9))) - g.uniform(.020, .025)
                d = np.maximum(dx, dy) + .0025 * moyen
                z = d < 0
                t = g.uniform(.76, 1.10) * np.array([1.12, .77, .60]) * (1 if g.random() > .15 else .82)
                c[z] = t * (1 + .07 * fin[z] + .05 * moyen[z])[:, None]
                h[z] = np.clip(-d[z] * 1.4, 0, .008) + .001 * fin[z]
                a += l
        bas_ = y0 + .035 + briques * .066
        pas = (y0 + haut + .004 - bas_) / galets
        for rang in range(galets):                               # galets en quinconce, parfois couchés en épi
            yb, a, sens = bas_ - .028 + (rang + .5) * pas, g.uniform(0, .2), 1 if (k + rang) % 2 else -1
            fin_ = a + m
            while a < fin_ - .06:
                l = g.uniform(.11, .22)
                if fin_ - a - l < .08:
                    l = fin_ - a
                hb, inc, yy = pas * g.uniform(.78, 1.0), sens * g.uniform(.0, .45), yb + g.uniform(-.010, .010)
                dx, dy = boucle(x - (a + l / 2)), boucle(y - yy)
                u, v = dx * np.cos(inc) + dy * np.sin(inc), -dx * np.sin(inc) + dy * np.cos(inc)
                r = (np.abs(u / (l / 2 * .97)) ** 2.5 + np.abs(v / (hb / 2)) ** 2.5) ** (1 / 2.5) + .03 * moyen
                z = r < .93
                t = g.uniform(.62, 1.08) * np.array([[.98, .95, .90], [1.02, .92, .80], [.88, .90, .92], [1.05, .88, .74]][int(g.integers(4))])
                c[z] = t * (1.04 - .20 * r[z] ** 3 + .05 * fin[z] + .04 * moyen[z])[:, None]
                h[z] = np.maximum(h[z], .024 * np.sqrt(np.clip(1 - r[z] ** 2, 0, 1)) + .0005 * fin[z])
                a += l
        y0 += haut
    creux = ndi.gaussian_filter(h, 6, mode="wrap") - h           # les joints accrochent l'ombre
    c = c * (1 - np.clip(creux * 26, 0, .32))[..., None]
    c = .5 * c / c.mean((0, 1))
    p = m / n
    gy, gx = (np.roll(h, 1, k) - np.roll(h, -1, k) for k in (0, 1))
    N_ = np.dstack([gx / (2 * p) * .8, -gy / (2 * p) * .8, np.ones_like(h)])
    N_ /= np.linalg.norm(N_, axis=2, keepdims=True)
    return c.astype(np.float32), (N_ * .5 + .5).astype(np.float32)


def matieres(dos):
    A, B = np.zeros((2048, 2048, 3), np.float32), np.full((2048, 2048, 3), 0.5, np.float32)
    for k, (nom, contraste, nuance) in enumerate(MATIERES):
        y, x = (k // 4) * 512, (k % 4) * 512
        if nom is None:                                          # verrière : montants clairs sur verre uni
            a = np.full((512, 512, 3), 0.42, np.float32)
            for p in range(0, 512, 128):
                a[:, p:p + 10] = a[p:p + 7] = 0.75
            n = np.full((512, 512, 3), [0.5, 0.5, 1], np.float32)
        elif nom.startswith("enduit"):
            a, n = enduit(nom.endswith("gratté"))
        elif nom == "cayrou":
            a, n = cayrou()
        else:
            a, n = telecharge(nom, "Diffuse", dos), telecharge(nom, "nor_gl", dos)
            large = ndi.gaussian_filter(a.mean(2), 90, mode="wrap")[..., None]          # on ôte les grandes taches, qui trahissent la répétition
            a = a / np.maximum(large, 0.03)
            m = a.mean((0, 1))
            a = a / m
            gris = a.mean(2, keepdims=True)
            a = 0.5 * (1 + (gris + (a - gris) * nuance - 1) * contraste)
        A[y:y + 512, x:x + 512] = np.clip(a, 0, 1)
        B[y:y + 512, x:x + 512] = n
    B[..., 2] = 0.5
    Image.fromarray((A * 255).round().astype("uint8")).save(os.path.join(SORTIE, "matieres.webp"), quality=78, method=6)
    Image.fromarray((np.clip(B, 0, 1) * 255).round().astype("uint8")).save(os.path.join(SORTIE, "matieres_n.webp"), quality=72, method=6)


# ---------- travées ----------
SS = 2                                                         # suréchantillonnage
PX = 384                                                       # pixels d'une travée
N = PX * SS
L, H = 3.0, 2.9
X, Y = np.meshgrid((np.arange(N) + .5) / N * L - L / 2, H - (np.arange(N) + .5) / N * H)          # x centré, y depuis le plancher
BOIS, BLANC, ALU, PIERRE, FER = [.46, .31, .20], [.88, .87, .83], [.62, .64, .66], [.80, .74, .63], [.12, .12, .13]


class Travee:
    def __init__(self, graine):
        self.h = np.zeros((N, N), np.float32)                    # relief en m, 0 = nu du mur
        self.c = np.ones((N, N, 3), np.float32)
        self.m = np.zeros((N, N, 3), np.float32)
        self.m[..., 0] = 1
        self.e = np.zeros((N, N), np.float32)                    # encadrement
        self.r = np.random.default_rng(graine)

    def pose(self, z, h, coul=None, masque="libre", ajoute=False):
        """Applique une matière dans la zone booléenne z. masque : mur, teinte, vitre ou libre (couleur propre)."""
        self.h[z] = self.h[z] + h if ajoute else h
        self.c[z] = 1 if coul is None else coul
        self.m[z] = dict(mur=[1, 0, 0], teinte=[0, 1, 0], vitre=[0, 0, 1], libre=[0, 0, 0])[masque]
        self.e[z] = 0

    def rect(self, x0, y0, x1, y1, h, coul=None, masque="libre"):
        self.pose((X >= x0) & (X < x1) & (Y >= y0) & (Y < y1), h, coul, masque)

    def cadre(self, z, larg=0.16):
        """Encadrement autour de la zone z."""
        k = ndi.maximum_filter(z, size=2 * int(larg / L * N) + 1) & ~z
        self.e[k] = 1
        self.h[k] = np.maximum(self.h[k], 0.025)

    def vitrage(self, x0, y0, x1, y1, nx, ny, prof=-.15, cadre=BLANC, ep=.055, rideau=0, masque="libre"):
        """Fenêtre : dormant, petits bois, vitres avec intérieur sombre et rideaux."""
        self.rect(x0, y0, x1, y1, prof, cadre, masque)
        w, h = (x1 - x0 - ep) / nx, (y1 - y0 - ep) / ny
        for i in range(nx):
            for j in range(ny):
                a, b = x0 + ep + i * w, y0 + ep + j * h
                z = (X >= a) & (X < a + w - ep) & (Y >= b) & (Y < b + h - ep)
                v = np.clip((Y - y0) / (y1 - y0), 0, 1)[..., None]
                int_ = np.array([.13, .15, .17]) * (1.25 - .7 * v) + self.r.uniform(0, .02)
                self.pose(z, prof - .03, int_[z], "vitre")
        if rideau:
            z = (self.m[..., 2] > .5) & (X > x0) & (X < x1) & (Y > y0) & (Y < y1)
            u = (X - x0) / (x1 - x0)
            pli = .5 + .5 * np.sin(u * 60 + np.sin(Y * 3))
            if rideau == 1:
                z &= (u < .26) | (u > .74)
            self.c[z] = (np.array([.62, .60, .55]) * (.72 + .28 * pli[..., None]))[z]

    def volet(self, x0, y0, x1, y1, h=.045, style="persienne"):
        """Vantail de volet teinté : persiennes ou planches."""
        self.rect(x0, y0, x1, y1, h, [.9] * 3, "teinte")
        z = (X >= x0) & (X < x1) & (Y >= y0) & (Y < y1)
        if style == "persienne":
            i = (X > x0 + .055) & (X < x1 - .055) & (Y > y0 + .07) & (Y < y1 - .07) & (np.abs(Y - (y0 + y1) / 2) > .035)
            s = (Y * 1 / .058) % 1
            self.h[i] = h - .022 + .02 * s[i]
            self.c[i] = (.60 + .40 * s[i])[:, None]
        else:
            s = ((X - x0) / ((x1 - x0) / 4)) % 1
            self.h[z] = h - .012 * (s[z] < .08)
            self.c[z] = np.where(s[z] < .08, .55, .92)[:, None]
            for y in (y0 + .22, y1 - .22):
                self.rect(x0 + .02, y - .05, x1 - .02, y + .05, h + .018, [1.0] * 3, "teinte")

    def appui(self, x0, x1, y, coul=PIERRE):
        self.rect(x0 - .07, y - .07, x1 + .07, y, .06, coul)

    def arc(self, l, h0, h1):
        """Zone sous un arc en plein cintre : largeur l, naissance h0, sommet h1."""
        f = l / 2
        return (np.abs(X) < f) & (Y > 0) & (Y < h0 + (h1 - h0) * np.sqrt(np.clip(1 - (X / f) ** 2, 0, 1)))

    def planches(self, z, h, coul, larg=.16, masque="libre", vertical=True):
        s = ((X if vertical else Y) / larg) % 1
        t = np.floor((X if vertical else Y) / larg)
        v = .86 + .14 * np.sin(t * 12.9898 + 4)
        self.pose(z, h, None, masque)
        self.c[z] = (np.array(coul) * (np.where(s < .07, .5, 1) * v)[..., None])[z]
        self.h[z] = h - .012 * (s[z] < .07)

    def rendu(self):
        """Occlusion et ombre portée courte, relief, réduction."""
        px = L / N
        flou = ndi.gaussian_filter(self.h, .10 / px)
        ao = np.clip(1 - 2.6 * np.clip(flou - self.h, 0, .25), .35, 1)
        ombre = np.zeros_like(self.h)
        for i in range(1, 14):                                   # soleil haut : l'ombre tombe sous les saillies et dans les tableaux
            d = i * 4
            q = np.pad(self.h, ((d, 0), (d // 3, 0)), mode="edge")[:N, :N]
            ombre = np.maximum(ombre, np.clip((q - self.h - d * px * .75) * 30, 0, 1))
        ao *= 1 - .38 * ndi.gaussian_filter(ombre, 2.5)
        ao = np.where(self.m[..., 2] > .5, .5 + .5 * ao, ao)
        c = self.c * ao[..., None]
        g = ndi.gaussian_filter(self.h, 1.0)
        gy, gx = np.gradient(g, px)
        n = np.stack([-gx, gy], -1) * .55
        n = n / np.sqrt(1 + (n ** 2).sum(-1, keepdims=True))
        red = lambda a: a.reshape(PX, N // PX, PX, N // PX, -1).mean((1, 3))
        return red(c), red(self.m), np.dstack([red(n) * .5 + .5, red(self.e[..., None])])


def t_aveugle(t): pass


def t_volets(t, style, etat, rideau):
    x, y0, y1 = .55, .92, 2.30
    z = (np.abs(X) < x) & (Y > y0) & (Y < y1)
    t.cadre(z)
    t.pose(z, -.2, None, "mur")
    t.vitrage(-x, y0, x, y1, 2, 3 if style == "persienne" else 2, -.16, [.80, .77, .70], rideau=rideau)
    t.appui(-x, x, y0)
    if etat in ("ouvert", "moitie"):
        t.volet(x + .02, y0 - .02, 2 * x + .02, y1 + .02, .045, style)
    if etat == "ouvert":
        t.volet(-2 * x - .02, y0 - .02, -x - .02, y1 + .02, .045, style)
    if etat == "moitie":
        t.volet(-x, y0, 0, y1, -.05, style)
    if etat == "ferme":
        t.volet(-x, y0, -.005, y1, -.05, style)
        t.volet(.005, y0, x, y1, -.05, style)


def t_portefenetre(t, etat):
    """Porte-fenêtre ; son garde-corps est dessiné par le shader (gardeB), dans son propre plan."""
    x, y0, y1 = .56, .06, 2.32
    z = (np.abs(X) < x) & (Y > y0) & (Y < y1)
    t.cadre(z)
    t.vitrage(-x, y0, x, y1, 2, 4, -.18, [.80, .77, .70], rideau=1)
    if etat == "ouvert":
        for a, b in ((x + .02, 2 * x + .02), (-2 * x - .02, -x - .02)):
            t.volet(a, y0, b, y1, .045)
    else:
        t.volet(-x, y0, -.005, y1, -.06)
        t.volet(.005, y0, x, y1, -.06)
    t.rect(-x - .12, .0, x + .12, .09, .12, PIERRE)


def t_roulant(t, x, y0, y1, nx, baisse, appui=True, cadre=BLANC, caisson=True):
    z = (np.abs(X) < x) & (Y > y0) & (Y < y1)
    t.cadre(z, .12)
    t.vitrage(-x, y0, x, y1, nx, 1, -.15, cadre, .06, rideau=1 if baisse < .5 and nx < 3 else 0)
    if caisson:
        t.rect(-x, y1 - .17, x, y1, -.05, [.95] * 3, "teinte")
    if baisse > 0:
        yb = y1 - (y1 - y0) * baisse
        t.rect(-x + .03, yb, x - .03, y1 - .1, -.09, [.9] * 3, "teinte")
        z = (np.abs(X) < x - .03) & (Y > yb) & (Y < y1 - .1)
        s = (Y / .05) % 1
        t.c[z] = (.74 + .26 * s[z])[:, None]
        t.h[z] = -.09 + .008 * s[z]
    if appui:
        t.appui(-x, x, y0, [.82, .80, .76])


def t_petite(t):
    z = (np.abs(X) < .3) & (Y > 1.45) & (Y < 2.2)
    t.cadre(z, .12)
    t.vitrage(-.3, 1.45, .3, 2.2, 1, 1, -.17)
    t.c[t.m[..., 2] > .5] = [.42, .45, .46]
    for x in (-.15, 0, .15):
        t.rect(x - .012, 1.45, x + .012, 2.2, -.16, FER)
    t.appui(-.3, .3, 1.45)


def t_porte_ancienne(t, k):
    if k == 0:
        z = t.arc(1.25, 2.1, 2.55)
        t.cadre(z, .2)
        t.pose(z, -.22, [.9] * 3, "teinte")
        t.vitrage(-.5, 2.06, .5, 2.36, 3, 1, -.2, [.25, .22, .2], .04)
        for a in (-.58, .03):
            for b0, b1 in ((.15, .75), (.85, 1.35), (1.45, 1.92)):
                t.rect(a + .07, b0, a + .48, b1, -.245, [.72] * 3, "teinte")
                t.rect(a + .11, b0 + .05, a + .44, b1 - .05, -.215, [1.0] * 3, "teinte")
        t.rect(-.01, .02, .01, 2.0, -.25, [.4] * 3, "teinte")
        t.rect(-.09, 1.02, -.05, 1.14, -.17, [.75, .60, .25])
    else:
        z = (np.abs(X) < .52) & (Y > 0) & (Y < 2.15)
        t.cadre(z, .2)
        t.planches(z, -.2, [.95] * 3, .17, "teinte")
        for y in (.35, 1.75):
            t.rect(-.5, y - .03, .42, y + .03, -.18, FER)
        t.rect(.36, 1.0, .41, 1.13, -.16, FER)
    t.rect(-.75, 0, .75, .05, .06, PIERRE)


def t_porte_moderne(t, k):
    z = (np.abs(X) < .52) & (Y > 0) & (Y < 2.2)
    t.cadre(z, .1)
    t.pose(z, -.12, [.95] * 3, "teinte")
    if k == 0:
        t.vitrage(-.26, 1.1, .26, 1.95, 1, 1, -.12, [.95] * 3, .04, masque="teinte")
        for y in (.2, .62):
            t.rect(-.3, y, .3, y + .34, -.105, [1.0] * 3, "teinte")
    else:
        for j in range(4):
            t.vitrage(.05, .45 + j * .42, .32, .69 + j * .42, 1, 1, -.12, [.8] * 3, .03, masque="teinte")
    t.rect(-.42, .95, -.38, 1.2, -.06, ALU)
    t.rect(-.95, 2.38, .95, 2.48, .20, [.80, .80, .78] if k else PIERRE)
    t.rect(-.62, 0, .62, .04, .05, [.68, .66, .62])
    t.rect(.72, 1.75, .84, 1.98, .06, [.9, .88, .8])


def t_garage(t, k):
    z = (np.abs(X) < 1.22) & (Y > 0) & (Y < 2.12)
    t.cadre(z, .12)
    t.pose(z, -.15, [.95] * 3, "teinte")
    if k == 0:
        s = (Y / .53) % 1
        r = z & (s < .035)
        t.h[r] = -.17
        t.c[r] = .55
        r = z & (((Y / .106) % 1) < .07)
        t.c[r] *= .86
    else:
        t.planches(z, -.15, [.95] * 3, .15, "teinte")
        t.rect(-1.2, 1.0, 1.2, 1.05, -.14, [.8] * 3, "teinte")
    t.rect(-.1, .95, .1, .99, -.12, ALU)


def t_cochere(t):
    z = t.arc(2.3, 1.75, 2.65)
    t.cadre(z, .24)
    t.planches(z, -.26, [.95] * 3, .19, "teinte")
    t.pose(z & (np.abs(X) < .012), -.29, [.35] * 3, "teinte")
    for y in (.4, 1.2, 1.9):
        t.pose(z & (np.abs(Y - y) < .05), -.235, [1.0] * 3, "teinte")
    t.pose((np.abs(X - .5) < .012) & (Y < 1.9) & (Y > .05), -.28, [.4] * 3, "teinte")
    t.rect(-1.3, 0, 1.3, .04, .05, PIERRE)


def t_vitrine(t, k):
    t.rect(-1.46, 0, 1.46, 2.34, .03, [.92] * 3, "teinte")                                  # devanture
    t.rect(-1.5, 2.34, 1.5, 2.86, .06, [.96] * 3, "teinte")                                 # bandeau d'enseigne, laissé libre
    t.rect(-1.5, 2.82, 1.5, 2.88, .12, [1.0] * 3, "teinte")
    if k == 0:
        t.vitrage(-1.36, .42, 1.36, 2.26, 2, 1, -.06, [.92] * 3, .05, masque="teinte")
    elif k == 1:
        t.vitrage(-1.36, .42, -.52, 2.26, 1, 1, -.06, [.92] * 3, .05, masque="teinte")
        t.vitrage(.52, .42, 1.36, 2.26, 1, 1, -.06, [.92] * 3, .05, masque="teinte")
        t.vitrage(-.46, .04, .46, 2.26, 1, 1, -.35, [.85] * 3, .08, masque="teinte")
        t.rect(.28, .9, .31, 1.3, -.28, ALU)
    else:
        t.vitrage(-1.36, .12, 1.36, 2.26, 3, 1, -.05, [.35, .36, .38], .045)
    interieur(t, k)


def interieur(t, k):
    """Boutique vue à travers la vitrine : fond éclairé, étagères et articles aux teintes sages."""
    z = t.m[..., 2] > .5
    y = np.clip(Y / 2.3, 0, 1)
    c = np.stack([.30 + .26 * y, .27 + .24 * y, .22 + .19 * y], -1) * (.86 + .14 * np.cos(X * 2.1 + k))[..., None]
    c[np.abs(Y - 2.12) < .035] = [.95, .88, .72]                                              # rampe lumineuse
    rg = np.random.default_rng(7 + k)
    sages = np.array([[.55, .47, .37], [.62, .40, .30], [.42, .47, .44], [.66, .60, .48], [.36, .40, .47], [.50, .30, .27], [.70, .66, .58]])
    for etagere in ((.50, 1.02, 1.54) if k != 2 else (.30, .92, 1.50)):
        c[z & (np.abs(Y - etagere) < .018)] = [.20, .16, .13]
        x = -1.34
        while x < 1.3:
            w, h0 = rg.uniform(.05, .17), rg.uniform(.12, .36)
            if rg.random() < .72:
                q = z & (X > x) & (X < x + w) & (Y > etagere + .018) & (Y < etagere + h0)
                u = (X - x) / w
                c[q] = (sages[rg.integers(7)] * rg.uniform(.75, 1.1) * (.7 + 1.2 * u * (1 - u))[..., None])[q]
            x += w + rg.uniform(.01, .10)
    t.c[z] = c[z]


def t_immeuble(t, k):
    t_roulant(t, .82, .95, 2.32, 2, [.17, .55][k], cadre=[.90] * 3)


def t_loggia(t, k):
    z = (np.abs(X) < 1.38) & (Y > .05) & (Y < 2.62)
    t.pose(z, -.7, [.62, .60, .57], "libre")
    t.vitrage(-1.05, .12, 1.05, 2.3, 3, 1, -.75, [.80] * 3, .07, rideau=1)
    t.c[z] *= .68
    if k:
        t.rect(-1.38, 1.95, 1.38, 2.62, -.02, None, "libre")
        q = (np.abs(X) < 1.38) & (Y > 1.95) & (Y < 2.62)
        s = np.floor((X + 3) / .16) % 2
        t.c[q] = np.where(s[q][:, None] > 0, [.86, .82, .72], [.74, .45, .28])
    else:
        rg = np.random.default_rng(3)
        for x in (-.9, -.35, .6):
            for _ in range(30):
                a, b = rg.normal(x, .1), rg.uniform(1.0, 1.35)
                t.pose((X - a) ** 2 + (Y - b) ** 2 < .0022, -.1, np.array([.20, .34, .14]) * rg.uniform(.7, 1.4))
    t.rect(-1.5, 0, 1.5, .16, .05, [.90, .89, .86])
    if k:
        t.rect(-1.38, .16, 1.38, 1.05, -.02, [.93] * 3, "teinte")
        t.rect(-1.42, 1.05, 1.42, 1.11, .03, [.80] * 3)
    else:
        for y in (.24, 1.02):
            t.rect(-1.4, y, 1.4, y + .045, .02, [.92] * 3, "teinte")
        q = (np.abs(X) < 1.4) & (Y > .24) & (Y < 1.04) & (((X + 3) / .12) % 1 < .24)
        t.pose(q, .02, [.92] * 3, "teinte")


def t_hall(t):
    z = (np.abs(X) < 1.05) & (Y > 0) & (Y < 2.4)
    t.cadre(z, .14)
    t.vitrage(-1.05, .02, 1.05, 2.4, 3, 1, -.3, [.9] * 3, .07, masque="teinte")
    t.c[t.m[..., 2] > .5] = [.36, .33, .27]
    t.rect(-1.35, 2.5, 1.35, 2.64, .35, [.80, .79, .76])
    t.rect(1.14, 1.2, 1.28, 1.55, .02, ALU)
    t.rect(.30, .95, .34, 1.4, -.24, ALU)


def t_ecole(t):
    z = (np.abs(X) < 1.3) & (Y > .92) & (Y < 2.55)
    t.cadre(z, .1)
    t.vitrage(-1.3, .92, 1.3, 1.98, 4, 1, -.14, [.92] * 3, .06, masque="teinte")
    t.vitrage(-1.3, 1.98, 1.3, 2.55, 4, 1, -.14, [.92] * 3, .06, masque="teinte")
    t.appui(-1.3, 1.3, .92, [.84, .82, .78])


def t_vitrail(t):
    f = .55
    z = (np.abs(X) < f) & (Y > .35) & (Y < 1.95 + .62 * np.sqrt(np.clip(1 - (X / f) ** 2, 0, 1)))
    t.cadre(z, .2)
    t.pose(z, -.38, None, "mur")
    v = (np.abs(X) < f - .1) & (Y > .5) & (Y < 1.9 + .5 * np.sqrt(np.clip(1 - (X / (f - .1)) ** 2, 0, 1)))
    a, b = np.floor((X + 3) / .15), np.floor(Y / .19)
    teinte = np.stack([.5 + .5 * np.sin(a * 5.1 + b * 3.7 + o) for o in (0, 2, 4)], -1) * .15 + .07
    t.pose(v, -.42, teinte[v], "vitre")
    plomb = v & ((((X + 3) / .15) % 1 < .12) | ((Y / .19) % 1 < .10))
    t.c[plomb] = .06


def t_portail(t):
    for k, (l, h0, h1) in enumerate(((2.5, 1.6, 2.78), (2.2, 1.6, 2.62), (1.9, 1.6, 2.46))):
        z = t.arc(l, h0, h1)
        t.pose(z, -.12 * (k + 1), None, "mur")
        if k == 0:
            t.cadre(z, .16)
    z = t.arc(1.6, 1.6, 2.3)
    t.planches(z, -.52, [.40, .26, .17], .18)
    t.pose(z & (np.abs(X) < .015), -.55, [.1, .07, .05])
    for y in (.45, 1.2, 1.75):
        t.pose(z & (np.abs(Y - y) < .03), -.49, FER)
    t.rect(-1.3, 0, 1.3, .07, .08, PIERRE)


def t_grange(t):
    z = (np.abs(X) < 1.28) & (Y > 0) & (Y < 2.5)
    t.planches(z, -.2, [.9] * 3, .2, "teinte")
    t.pose(z & (np.abs(X) < .015), -.25, [.3] * 3, "teinte")
    for y in (.35, 1.95):
        t.pose(z & (np.abs(Y - y) < .07), -.17, [1.0] * 3, "teinte")
    t.rect(-1.5, 2.5, 1.5, 2.74, .03, [.36, .26, .18])


def t_pierre(t, k):
    z = (np.abs(X) < .42) & (Y > 1.02) & (Y < 2.05)
    if k == 0:
        t.vitrage(-.42, 1.02, .42, 2.05, 2, 2, -.24, [.52, .38, .25], .055, rideau=1)
        t.volet(.45, 1.0, .88, 2.07, .04, "planches")
        t.volet(-.88, 1.0, -.45, 2.07, .04, "planches")
    else:
        t.volet(-.42, 1.02, 0, 2.05, -.12, "planches")
        t.volet(0, 1.02, .42, 2.05, -.12, "planches")
    t.rect(-.62, 2.05, .62, 2.25, .03, [.40, .29, .20])
    t.appui(-.42, .42, 1.02, [.66, .62, .56])


def t_indus(t):
    z = (np.abs(X) < 1.4) & (Y > 0) & (Y < 2.62)
    t.pose(z, -.12, [.92] * 3, "teinte")
    s = (Y / .44) % 1
    r = z & (s < .06)
    t.h[r], t.c[r] = -.15, .5
    for x in (-1.0, -.33, .33, 1.0):
        t.vitrage(x - .24, 1.42, x + .24, 1.70, 1, 1, -.1, [.2] * 3, .03)
    t.rect(-1.47, 0, -1.4, 2.7, .04, ALU)
    t.rect(1.4, 0, 1.47, 2.7, .04, ALU)
    t.rect(-1.47, 2.62, 1.47, 2.72, .06, ALU)


def t_bandeau(t):
    t.vitrage(-1.5, 1.0, 1.5, 2.3, 3, 1, -.08, [.35, .36, .38], .05)


def t_meurtriere(t):
    d = np.abs(X) - .06 - .12 * np.clip(1 - np.abs(Y - 1.5) / .9, 0, 1) * 0
    z = (np.abs(X) < .2) & (np.abs(Y - 1.5) < .62)
    t.pose(z, -.12, None, "mur")
    t.pose((d < 0) & (np.abs(Y - 1.5) < .52), -.5, [.05, .05, .05])


def t_serre(t):
    t.vitrage(-1.5, 0, 1.5, 2.9, 3, 3, -.02, [.84, .86, .85], .06)
    t.c[t.m[..., 2] > .5] = [.42, .52, .47]


def t_arcade(t):
    z = t.arc(2.3, 1.5, 2.6)
    t.cadre(z, .22)
    t.pose(z, -.8, [.22, .20, .18])


def t_oculus(t):
    r = np.hypot(X, Y - 1.45)
    t.cadre(r < .82, .2)
    t.pose(r < .82, -.3, None, "mur")
    a = np.arctan2(Y - 1.45, X)
    v = r < .68
    teinte = np.stack([.5 + .5 * np.sin(np.floor(a / math.pi * 6) * 2.3 + np.floor(r / .23) * 4 + o) for o in (0, 2, 4)], -1) * .17 + .06
    t.pose(v, -.36, teinte[v], "vitre")
    t.pose(v & (((a / math.pi * 6) % 1 < .10) | ((r / .23) % 1 < .16)), -.32, [.55, .49, .41])


DESSINS = [t_aveugle, *[lambda t, a=a: t_volets(t, *a) for a in (("persienne", "ouvert", 0), ("planches", "ouvert", 1), ("persienne", "ferme", 0), ("persienne", "moitie", 1))],
           lambda t: t_portefenetre(t, "ouvert"), lambda t: t_portefenetre(t, "ferme"),
           *[lambda t, b=b: t_roulant(t, .66, .95, 2.28, 2, b) for b in (0, .45, 1)], lambda t: t_roulant(t, 1.2, .04, 2.26, 2, 0, False), lambda t: t_roulant(t, 1.2, .04, 2.26, 2, .5, False), t_petite,
           lambda t: t_porte_ancienne(t, 0), lambda t: t_porte_ancienne(t, 1), lambda t: t_porte_moderne(t, 0), lambda t: t_porte_moderne(t, 1), lambda t: t_garage(t, 0), lambda t: t_garage(t, 1), t_cochere,
           *[lambda t, k=k: t_vitrine(t, k) for k in range(3)], lambda t: t_immeuble(t, 0), lambda t: t_immeuble(t, 1), lambda t: t_loggia(t, 0), lambda t: t_loggia(t, 1), t_hall, t_ecole, t_vitrail, t_portail, t_grange,
           lambda t: t_pierre(t, 0), lambda t: t_pierre(t, 1), t_indus, t_bandeau, t_meurtriere, t_serre, t_arcade, t_oculus]


def travees():
    assert len(DESSINS) == 40, len(DESSINS)
    A = [np.zeros((5 * PX, 8 * PX, 3), np.float32) for _ in range(3)]
    for k, f in enumerate(DESSINS):
        t = Travee(100 + k)
        f(t)
        for a, r in zip(A, t.rendu()):
            p = len(r)
            y, x = (k // 8) * p, (k % 8) * p
            a[y:y + p, x:x + p] = r
    for a, nom in zip(A, ("c", "m", "n")):                       # sans perte : une compression ferait baver une travée sur sa voisine
        Image.fromarray((np.clip(a, 0, 1) * 255).round().astype("uint8")).save(os.path.join(SORTIE, f"travees_{nom}.webp"), lossless=True, method=6)


if __name__ == "__main__":
    os.makedirs(SORTIE, exist_ok=True)
    quoi = sys.argv[2:] or ["matieres", "travees"]
    if "matieres" in quoi:
        matieres(sys.argv[1])
    if "travees" in quoi:
        travees()
    for f in sorted(os.listdir(SORTIE)):
        print(f, os.path.getsize(os.path.join(SORTIE, f)) // 1024, "ko")
