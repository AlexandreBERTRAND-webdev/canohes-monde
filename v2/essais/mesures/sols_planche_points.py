"""Planches des points tirés par sols_exemples.py, à juger à l'oeil : vignette de 40 m, croix ouverte sur le point, numéro.
Usage : sols_planche_points.py <dossier des exemples> <sortie> ; écrit <sortie>/points.json ([bloc, x, y, genre]) et planche_NN.jpg (6 x 4)."""
import glob, json, os, sys
import numpy as np
from PIL import Image, ImageDraw
d, s = sys.argv[1:3]; os.makedirs(s, exist_ok=True); P = []
for f in sorted(glob.glob(d + "/*.npz")):
    b = os.path.basename(f)[:-4]; z = np.load(f)
    P += [(b, float(x), float(y), str(g), f"{d}/v_{b}_{k:02d}.jpg") for k, ((x, y), g) in enumerate(zip(z["P"], z["g"])) if g != "v" and os.path.exists(f"{d}/v_{b}_{k:02d}.jpg")]
json.dump([p[:4] for p in P], open(s + "/points.json", "w"))
V, NC, NL = 256, 6, 4
for q in range(0, len(P), NC * NL):
    o = Image.new("RGB", (NC * (V + 4), NL * (V + 4)), "white")
    for k, (b, x, y, g, f) in enumerate(P[q:q + NC * NL]):
        im = Image.open(f).convert("RGB").resize((V, V), Image.LANCZOS); t = ImageDraw.Draw(im); m = V // 2
        for i, j in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            t.line([(m + i * 5, m + j * 5), (m + i * 16, m + j * 16)], fill=(255, 0, 0), width=2)
        t.rectangle([0, 0, 58, 13], fill="white"); t.text((3, 1), f"{q + k} {g}", fill="black"); o.paste(im, ((k % NC) * (V + 4), (k // NC) * (V + 4)))
    o.save(f"{s}/planche_{q // (NC * NL):02d}.jpg", quality=90)
print(len(P), "points")
