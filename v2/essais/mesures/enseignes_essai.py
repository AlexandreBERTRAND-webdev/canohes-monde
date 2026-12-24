"""Petit essai : façades dessinées à l'échelle depuis donnees66/enseignes.json, à côté de la règle d'aujourd'hui, puis écart de couleur de chaque enseigne du département.
Usage : python -I v2/essais/mesures/enseignes_essai.py <magasins.json> <sortie.png>"""
import json, math, os, re, sys
from PIL import Image, ImageDraw, ImageFont

ICI = os.path.dirname(os.path.abspath(__file__)); V2 = os.path.dirname(os.path.dirname(ICI))
E = {e["id"]: e for e in json.load(open(os.path.join(V2, "generateur/donnees66/enseignes.json")))["enseignes"]}
M = [m for m in json.load(open(sys.argv[1])) if m["nature"] == "magasin" and m["enseigne"]] if __name__ == "__main__" else []
GRAS = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
K, SUR = 11, 3                                                                       # pixels par mètre, puis suréchantillonnage
rvb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
fonce = lambda c, k: tuple(int(v * k) for v in (rvb(c) if isinstance(c, str) else c))


# ---- couleur : écart CIEDE2000 entre l'enseigne du jeu et la couleur dominante de la marque
def lab(h):
    c = [v / 255 for v in rvb(h)]; c = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
    X = [sum(a * b for a, b in zip(l, c)) for l in ((.4124, .3576, .1805), (.2126, .7152, .0722), (.0193, .1192, .9505))]
    f = [(v ** (1 / 3) if v > 0.008856 else 7.787 * v + 16 / 116) for v in (X[0] / .95047, X[1], X[2] / 1.08883)]
    return 116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])


def ecart(p, q):
    (L1, a1, b1), (L2, a2, b2) = lab(p), lab(q); d = math.degrees
    Cm = (math.hypot(a1, b1) + math.hypot(a2, b2)) / 2; G = .5 * (1 - math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7))); a1, a2 = a1 * (1 + G), a2 * (1 + G)
    C1, C2 = math.hypot(a1, b1), math.hypot(a2, b2); h1, h2 = d(math.atan2(b1, a1)) % 360, d(math.atan2(b2, a2)) % 360
    dh = 0 if C1 * C2 == 0 else (h2 - h1 + 180) % 360 - 180; H = (h1 + dh / 2) % 360 if C1 * C2 else h1 + h2
    Lm, Cm, dH = (L1 + L2) / 2, (C1 + C2) / 2, 2 * math.sqrt(C1 * C2) * math.sin(math.radians(dh / 2)); c = lambda x: math.cos(math.radians(x))
    T = 1 - .17 * c(H - 30) + .24 * c(2 * H) + .32 * c(3 * H + 6) - .2 * c(4 * H - 63)
    SL, SC, SH = 1 + .015 * (Lm - 50) ** 2 / math.sqrt(20 + (Lm - 50) ** 2), 1 + .045 * Cm, 1 + .015 * Cm * T
    RT = -math.sin(math.radians(60 * math.exp(-((H - 275) / 25) ** 2))) * 2 * math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7))
    return math.sqrt(((L2 - L1) / SL) ** 2 + ((C2 - C1) / SC) ** 2 + (dH / SH) ** 2 + RT * (C2 - C1) / SC * dH / SH)


js = open(os.path.join(V2, "jeu/src/objets/enseignes.js"), encoding="utf-8").read()
GENRES = dict(re.findall(r"^  (\w+): \['[^\n]*?', '(#[0-9a-f]+)'", js, re.M))
MARQUES = [(re.compile(m, re.I), f, t) for m, f, t in re.findall(r"^  \[/(.+?)/i, '(#[0-9a-f]+)', '(#[0-9a-f]+)'\]", js, re.M)]
def du_jeu(m):
    for r, f, t in MARQUES:
        if r.search(m["nom"]):
            return f, t, True
    return GENRES.get(m["shop"] or m["genre"], "#46505c"), "#fff", False


if __name__ == "__main__":
    vus, connues, dE = 0, 0, []
    for m in M:
        e = E[m["enseigne"]]
        if "couleurs" not in e or e["origine_couleur"][0].startswith(("valeur", "choisie")):
            continue
        f, t, c = du_jeu(m); d = min(ecart(f, e["couleurs"]["dominante"]), ecart(t if len(t) == 7 else "#ffffff", e["couleurs"]["dominante"]))
        vus += 1; connues += c; dE.append((d, m["nom"]))
    dE.sort(); print(f"{vus} magasins dont la couleur de marque a une source ; {connues} ont une couleur de marque dans le jeu ; écart CIEDE2000 médian {dE[len(dE) // 2][0]:.1f} ; à moins de 10 : {sum(d < 10 for d, _ in dE)} ; à plus de 20 : {sum(d > 20 for d, _ in dE)}")
    print("les plus loin :", sorted({(round(d), n) for d, n in dE if d > 20}, reverse=True)[:25])
    faux = {}
    for r, f, t in MARQUES:
        for m in json.load(open(sys.argv[1])):
            if m["nom"] and r.search(m["nom"]) and not m["enseigne"]:
                faux.setdefault(r.pattern, []).append(m["nom"])
    print("motifs du jeu qui attrapent un autre nom :", {k: v[:4] for k, v in faux.items()})

    PAL = ["#d6202a", "#1e5bc6", "#f0a400", "#00915a", "#8f979c", "#f4f4f2", "#2f3438", "#e2e4e5"]        # batiments_facades.py:532
    QUI = ["intermarche", "lidl", "aldi", "super_u", "mcdonalds", "gifi", "boulanger", "point_p", "leroy_merlin", "castorama", "but", "carrefour_market"]
    LA, HA = 62, 15; W, H = 2 * (LA * K + 20), (HA * K + 34); I = Image.new("RGB", (2 * W * SUR, -(-len(QUI) // 2) * H * SUR), "#dfe6ea"); d = ImageDraw.Draw(I)

    def rect(x0, z0, x1, z1, c, X, Y):
        d.rectangle([(X + x0 * K) * SUR, (Y - z1 * K) * SUR, (X + x1 * K) * SUR, (Y - z0 * K) * SUR], fill=c)

    def texte(s, xc, z, h, c, X, Y, maxi=99):
        p = ImageFont.truetype(GRAS, max(4, int(h * K * SUR / 0.73))); l = p.getlength(s) / K / SUR
        if l > maxi:
            p = ImageFont.truetype(GRAS, max(4, int(p.size * maxi / l))); l = maxi
        d.text(((X + (xc - l / 2) * K) * SUR, (Y - z * K) * SUR), s, font=p, fill=c, anchor="ls"); return l

    def sol(X, Y):
        d.rectangle([X * SUR, (Y - 9 * K * 1.6) * SUR, (X + LA * K) * SUR, Y * SUR], fill="#c9dbe6"); d.rectangle([X * SUR, Y * SUR, (X + LA * K) * SUR, (Y + 12) * SUR], fill="#8b8b8c")

    for n, i in enumerate(QUI):
        e = E[i]; s = e["dans_le_66"]; ph = {"boulanger": 60}; L = min(46, s.get("facade_entree_mediane") or ph.get(i, 40)); h = s["hauteur_mediane"]; c = e["couleurs"]; X, Y = n % 2 * W + 6, (n // 2 + 1) * H - 14; g = 3
        for cote in (0, 1):
            x0 = X + cote * (LA * K + 14); sol(x0, Y)
            if not cote:                                                            # la règle d'aujourd'hui : bandeau au hasard, vitrine sur 60 %, enseigne de 5,5 m sur 0,5 m
                rect(g, 0, g + L, h, "#d3d0c8", x0, Y); rect(g, h - 1.3, g + L, h, PAL[(n * 5 + 3) % 8], x0, Y); rect(g + L * .2, .3, g + L * .8, min(h, 3.2), "#5f7683", x0, Y)
                f, t, _ = du_jeu(dict(nom=e["nom"], shop="supermarket", genre="")); rect(g + L / 2 - 2.75, 2.95, g + L / 2 + 2.75, 3.45, f, x0, Y); texte(e["nom"], g + L / 2, 3.08, .24, "#ffffff" if t == "#fff" else t, x0, Y, 5)
                continue
            b, so, v, vol = c.get("bardage", "#d5d7d8"), c.get("soubassement"), e["batiment"]["vitrage"], e["batiment"]["volume"]
            rect(g, 0, g + L, h, b, x0, Y)
            for k in range(int(L / 1.2)):                                           # nervures du bardage
                rect(g + k * 1.2, 0, g + k * 1.2 + .07, h, fonce(b, .88), x0, Y)
            if so:
                rect(g, 0, g + L, h * .45, so, x0, Y)
            zv = min(3.4, h - 1.2); a = g + L * .5 - L * v / 2 if vol != "vitree" else g + L * .1; zv = h - .9 if vol == "vitree" else zv
            if vol == "tuiles":
                rect(g - .8, h - 1.5, g + L + .8, h, "#b0593f", x0, Y); [rect(g - .8 + q * .5, h - 1.5, g - .8 + q * .5 + .1, h, "#96472f", x0, Y) for q in range(int((L + 1.6) / .5))]
            rect(a, .2, a + L * v, zv, "#4d6675" if vol != "vitree" else "#7f9fb0", x0, Y); [rect(a + q * 1.8, .2, a + q * 1.8 + .09, zv, "#30383d", x0, Y) for q in range(int(L * v / 1.8) + 1)]
            top, xc, lh = h, g + L / 2, e["enseigne"]["hauteur_lettres"]
            if vol in ("portique", "tour"):
                lp = max(9, L * .24); xc = g + L / 2 if vol == "portique" else g + L - lp / 2 - 1; top = h + 1.8; coul = e["batiment"].get("teinte_entree") or fonce(b, .8)
                rect(xc - lp / 2, 0, xc + lp / 2, top, coul, x0, Y); rect(xc - lp / 2 + .9, .2, xc + lp / 2 - .9, 3.0, "#3d525e", x0, Y)
            z = {"toit": top + .15, "haut": top - lh - .7, "panneau": top - lh - 1.0, "bandeau": 3.2}[e["enseigne"]["pose"]]
            if e["enseigne"]["pose"] == "toit" and vol == "tuiles":
                z = h - .3
            p = c.get("panneau")
            if p and vol != "tour":
                fnt = ImageFont.truetype(GRAS, int(lh * K * SUR / .73)); l = min(L * .8, fnt.getlength(e["nom"]) / K / SUR); rect(xc - l / 2 - .6, z - .45, xc + l / 2 + .6, z + lh + .45, p, x0, Y)
            texte(e["nom"], xc, z, lh, c["lettres"], x0, Y, L * .8 if vol != "tour" else max(9, L * .24) - 1)
            t = e.get("totem")
            if t:
                xt = g + L + 5; rect(xt, 0, xt + t["l"], t["h"], t["fond"], x0, Y); texte(e["nom"], xt + t["l"] / 2, t["h"] - 1.1, .4, t["lettres"], x0, Y, t["l"] - .2)
            xa = g + L * .5 + 9 if L > 34 else g + 1.2                              # abri à chariots
            rect(xa, 2.1, xa + 5, 2.25, "#e8eced", x0, Y); rect(xa, 0, xa + .1, 2.1, "#8f979c", x0, Y); rect(xa + 4.9, 0, xa + 5, 2.1, "#8f979c", x0, Y); [rect(xa + .5 + q * .45, .45, xa + .8 + q * .45, 1, "#a9b1b6", x0, Y) for q in range(9)]
        d.text((X * SUR, (Y - 14.9 * K) * SUR), f"{e['nom']} : à gauche la règle d'aujourd'hui, à droite la fiche ({'vu sur photo' if not e['a_confirmer'] else 'à confirmer'})", font=ImageFont.truetype(GRAS, 11 * SUR), fill="#1c2327")
    I.resize((2 * W, I.size[1] // SUR), Image.LANCZOS).save(sys.argv[2]); print(sys.argv[2], (2 * W, I.size[1] // SUR))
