"""Mesure : teinte des murs relevée sur des photos de rue (rectangles choisis à l'œil, coordonnées dans l'image réduite à 960 x 720) comparée aux palettes du jeu.
Usage : python -I v2/essais/mesures/teintes_photos.py <dossier des photos> <styles/batiments.json> <planche.jpg>"""
import colorsys, json, statistics as st, sys
from PIL import Image, ImageDraw
D, STYLES, PLANCHE = sys.argv[1:4]
# photo, famille, matière vue, rectangle
R = [("Tou3", "ville", "enduit", 540, 245, 570, 285), ("Tou3", "ville", "enduit", 800, 262, 880, 300), ("Tou3", "ville", "enduit", 312, 240, 328, 300), ("Tou1", "ville", "enduit", 610, 190, 700, 290),
     ("Tou1", "ville", "enduit", 130, 280, 160, 320), ("Tou5", "ville", "cayrou", 560, 300, 585, 335), ("Tou7", "maison", "enduit", 560, 260, 640, 370), ("Tou8", "maison", "enduit", 470, 300, 495, 330),
     ("Tou9", "ville", "cayrou", 330, 200, 440, 320), ("Tou11", "ville", "cayrou", 190, 110, 290, 170), ("Tou11", "ville", "enduit", 415, 260, 425, 300), ("Tou13", "ville", "cayrou", 600, 240, 690, 350),
     ("Tou13", "ville", "enduit", 110, 190, 170, 260), ("Tou17", "maison", "enduit", 705, 370, 755, 400), ("Tou23", "ville", "cayrou", 730, 240, 810, 330), ("Tou23", "ville", "enduit", 680, 300, 695, 400),
     ("Tou2", "maison", "enduit", 450, 215, 480, 250), ("Can4", "maison", "enduit", 625, 365, 670, 385), ("Can5", "maison", "enduit", 315, 385, 355, 405), ("Can12", "maison", "enduit", 720, 270, 780, 310),
     ("Can13", "maison", "enduit", 770, 300, 840, 330), ("Can11", "maison", "enduit", 640, 430, 665, 470), ("Can3", "maison", "enduit", 270, 325, 285, 360), ("Per13", "ville", "enduit", 120, 150, 160, 230),
     ("Per13", "ville", "enduit", 545, 170, 560, 260), ("Per13", "ville", "enduit", 700, 190, 715, 290), ("Per14", "ville", "enduit", 450, 30, 465, 140), ("Per17", "ville", "enduit", 125, 330, 145, 420),
     ("Per17", "ville", "enduit", 380, 210, 393, 330), ("Per2", "ville", "enduit", 740, 260, 765, 330), ("Per2", "ville", "enduit", 600, 330, 640, 350), ("Col1", "ville", "enduit", 230, 120, 330, 250)]


def patine(c):                                                   # milieu de patine() de batiments_styles.py
    h, s, v = colorsys.rgb_to_hsv(*c)
    return h, max(min(s * 0.72, 0.40) * 0.99, 0.045), min(v, 0.91) * 0.93


hexa = lambda x: tuple(int(x[k:k + 2], 16) / 255 for k in (1, 3, 5))
S = json.load(open(STYLES))
vu, im = {}, Image.new("RGB", (8 * 160, (len(R) + 7) // 8 * 150), "white")
for i, (n, fam, mat, *q) in enumerate(R):
    p = Image.open(f"{D}/{n}.jpg").convert("RGB")
    z = p.crop(q)
    px = sorted(z.getdata(), key=sum)
    px = px[len(px) // 4:3 * len(px) // 4 + 1]
    c = [st.median(t[k] for t in px) / 255 for k in range(3)]
    vu.setdefault((fam, mat), []).append(colorsys.rgb_to_hsv(*c))
    g = [max(0, q[0] - 45), max(0, q[1] - 35), min(960, q[2] + 45), min(p.size[1], q[3] + 35)]
    v = p.crop(g); d = ImageDraw.Draw(v); d.rectangle([q[0] - g[0], q[1] - g[1], q[2] - g[0], q[3] - g[1]], outline=(255, 0, 0))
    v = v.resize((156, 110)); x, y = i % 8 * 160, i // 8 * 150
    im.paste(v, (x, y)); im.paste(tuple(int(255 * t) for t in c), (x, y + 112, x + 156, y + 132)); ImageDraw.Draw(im).text((x + 2, y + 134), f"{n} {fam} {mat}", fill=(0, 0, 0))
im.save(PLANCHE, quality=85)
for k, L in sorted(vu.items()):
    print(*k, "n", len(L), "teinte (degrés)", [round(360 * h) for h, s, v in L], "saturation médiane", round(st.median(s for h, s, v in L), 2), [round(s, 2) for h, s, v in L], "clarté médiane", round(st.median(v for h, s, v in L), 2))
for t, com in (("ville_ancien", None), ("ville_ancien", "66136"), ("villa", None), ("pavillon", None)):
    L = [patine(hexa(c)) for c in (S["communes"][com]["facades"] if com else S["types"][t]["facades"])]
    print("jeu", t, com or "", "teinte", [round(360 * h) for h, s, v in L], "saturation médiane", round(st.median(s for h, s, v in L), 2), [round(s, 2) for h, s, v in L], "clarté médiane", round(st.median(v for h, s, v in L), 2))
