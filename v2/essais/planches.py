"""Planches de la tournée : python3 planches.py <dossier d'images> <sortie> [colonnes] [lignes] [largeur] [clé ...]
Sans clé : tous les endroits du dossier, dans l'ordre des mesures ; les deux images d'un endroit sont côte à côte, le nom et les mesures écrits dessus."""
import glob, json, os, sys
from PIL import Image, ImageDraw, ImageFont
dos, sortie = sys.argv[1:3]
col, lig, larg = (int(v) for v in (sys.argv[3:6] + ["4", "3", "640"][len(sys.argv[3:6]):]))
cles = sys.argv[6:]
M = {}
for f in sorted(glob.glob(os.path.join(dos, "mesures_*.jsonl"))):
    for l in open(f):
        v = json.loads(l); M[v["cle"]] = v
cles = cles or [c for c in sorted(M) if os.path.exists(f"{dos}/{c}_1.jpg") or os.path.exists(f"{dos}/{c}_echec.jpg")]
haut = larg * 9 // 16
P = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 17)
os.makedirs(sortie, exist_ok=True)
vues = [(c, k) for c in cles for k in ("1", "2")]
par = col * lig
for n in range(0, len(vues), par):
    im = Image.new("RGB", (col * larg, lig * haut), (30, 30, 30)); d = ImageDraw.Draw(im)
    for i, (c, k) in enumerate(vues[n:n + par]):
        x, y = i % col * larg, i // col * haut
        f = f"{dos}/{c}_{k}.jpg"
        if not os.path.exists(f): f = f"{dos}/{c}_echec.jpg"
        if os.path.exists(f):
            with Image.open(f) as v: im.paste(v.convert("RGB").resize((larg, haut), Image.LANCZOS), (x, y))
        m = M.get(c, {}); r = m.get("route") or {}
        t = f"{m.get('nom', c)}" if k == "1" else f"{r.get('num', '')} {r.get('nom', '')}  z={m.get('z')} ec={m.get('ecart')} cam={m.get('camera')} [{m.get('commune')}]"
        b = d.textbbox((x + 6, y + haut - 26), t, font=P); d.rectangle((b[0] - 4, b[1] - 3, b[2] + 4, b[3] + 3), fill=(0, 0, 0)); d.text((x + 6, y + haut - 26), t, font=P, fill=(255, 240, 120))
        d.rectangle((x, y, x + larg - 1, y + haut - 1), outline=(0, 0, 0))
    im.save(f"{sortie}/planche_{n // par + 1:02d}.jpg", quality=86); print(f"planche_{n // par + 1:02d}", " ".join(c for c, k in vues[n:n + par] if k == "1"))
