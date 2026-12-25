"""Matière du mur et volets vus sur les façades redressées : empreintes CLIP (ViT-B/16, licence MIT) de chaque façade, à lancer sur GitHub (matieres_lot.sh).
Usage : python matieres_photos.py <sortie> <part>_<parts> <dossier du relevé> [<dossier> ...]
Écrit <sortie>/empreintes_<part>.npz : cle « photo_n », entiere (façade entière), mur (moyenne de deux carrés de 2 m pris là où la couleur est celle du mur).
Ce qui dit « pierre » ou « volets battants » est ensuite appris sur des façades regardées à l'oeil (couleurs_murs.py matieres), pas demandé au modèle."""
import glob, json, os, sys, time, zlib
import numpy as np
import torch
from PIL import Image
from skimage.color import rgb2lab
from transformers import CLIPModel, CLIPProcessor

S = sys.argv[1]; PART, PARTS = map(int, sys.argv[2].split("_")); T0 = time.time(); os.makedirs(S, exist_ok=True); torch.set_num_threads(4); NOM = "openai/clip-vit-base-patch16"; P = CLIPProcessor.from_pretrained(NOM); N = CLIPModel.from_pretrained(NOM).eval(); C = 60          # carrés de 2 m (30 pixels par mètre)
cles, E, M, lot, qui = [], [], [], [], []


def passe():
    global lot, qui
    if not lot:
        return
    with torch.no_grad():
        o = N.get_image_features(**P(images=lot, return_tensors="pt")); o = (o if torch.is_tensor(o) else o.pooler_output).numpy()
    o /= np.linalg.norm(o, axis=1, keepdims=True); q = np.array(qui)
    for k in dict.fromkeys(qui):
        L = o[q == k]; cles.append(k); E.append(L[0]); M.append(L[1:].mean(0) if len(L) > 1 else L[0])
    lot, qui = [], []
    if len(cles) % 500 < 25:
        print(len(cles), "façades", round(time.time() - T0), "s", flush=True)


for d in sys.argv[3:]:
    for f in sorted(glob.glob(os.path.join(d, "**", "facades_*.jsonl"), recursive=True)):
        for l in open(f):
            r = json.loads(l)
            for q in r["facades"]:
                i = os.path.join(os.path.dirname(f), "vues", f"{r['photo']}_{q['n']}.jpg")
                if not os.path.exists(i) or zlib.crc32(f"{r['photo']}_{q['n']}".encode()) % PARTS != PART:
                    continue
                im = Image.open(i).convert("RGB"); a = np.asarray(im); lab = rgb2lab(a); t = max(q["teintes"], key=lambda v: v[3] * min(1.0, max(0.15, v[0] / 40))); m = (np.sqrt((((lab - np.array(t[:3])) * [0.5, 1, 1]) ** 2).sum(-1)) < 9).astype(float)
                K = f"{r['photo']}_{q['n']}"; lot.append(im); qui.append(K); s = np.pad(m.cumsum(0).cumsum(1), ((1, 0), (1, 0))); H, W = m.shape; c = min(C, H, W); Y, X = np.mgrid[0:H - c + 1:10, 0:W - c + 1:10]; v = (s[Y + c, X + c] - s[Y, X + c] - s[Y + c, X] + s[Y, X]).astype(float)
                for _ in range(2):
                    j = np.unravel_index(int(v.argmax()), v.shape)
                    if v[j] < 0.35 * c * c:
                        break
                    y, x = Y[j], X[j]; lot.append(im.crop((x, y, x + c, y + c))); qui.append(K); v[(abs(Y - y) < 0.8 * c) & (abs(X - x) < 0.8 * c)] = 0
                if len(lot) > 60:
                    passe()
passe(); np.savez_compressed(os.path.join(S, f"empreintes_{PART}.npz"), cle=np.array(cles), entiere=np.array(E, np.float16), mur=np.array(M, np.float16)); print(len(cles), "façades")
