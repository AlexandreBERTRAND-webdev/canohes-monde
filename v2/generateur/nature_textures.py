"""Prépare les textures de sol du jeu (outil lancé une fois, à la main). Usage : python v2/generateur/nature_textures.py <dossier de travail>
Télécharge des textures CC0 (polyhaven.com, ambientcg.com), retire leur couleur moyenne et leurs grandes taches (qui trahissent la répétition),
puis écrit v2/jeu/public/textures/nature/sols.jpg (couleur) et sols_h.jpg (hauteur) : une bande verticale, une case par couche."""
import io, os, sys, urllib.request, zipfile
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ICI = os.path.dirname(os.path.abspath(__file__))
DEST = os.path.join(os.path.dirname(ICI), "jeu", "public", "textures", "nature")
COTE = 512
# ordre = numéro de couche dans le jeu (voir NATURES dans terrain.js) : (site, nom, contraste, part de la couleur d'origine gardée)
COUCHES = [("acg", "Grass004", 0.55, 0.5), ("ph", "withered_grass", 1.0, 0.5), ("ph", "dry_ground_rocks", 1.0, 0.6), ("ph", "forest_leaves_03", 0.75, 0.6),
           ("ph", "forrest_ground_01", 0.9, 0.3), ("ph", "rock_face_03", 1.0, 0.45), ("acg", "Ground054", 0.9, 0.5), ("ph", "gravel_ground_01", 0.95, 0.35),
           ("acg", "Asphalt031", 0.9, 0.2), ("acg", "Ground037", 0.9, 0.18), ("ph", "ganges_river_pebbles", 0.8, 0.45), ("ph", "aerial_grass_rock", 1.0, 0.08)]


def lit(url, f):
    if not os.path.exists(f):
        q = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(q, timeout=180) as r, open(f, "wb") as s:
            s.write(r.read())
    return f


def source(site, nom, tmp):
    """Images couleur et hauteur en 1024 px."""
    if site == "ph":
        base = f"https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{nom}/{nom}_"
        c = Image.open(lit(base + "diff_1k.jpg", os.path.join(tmp, nom + "_c.jpg")))
        h = Image.open(lit(base + "disp_1k.jpg", os.path.join(tmp, nom + "_h.jpg")))
    else:
        z = zipfile.ZipFile(lit(f"https://ambientcg.com/get?file={nom}_1K-JPG.zip", os.path.join(tmp, nom + ".zip")))
        prend = lambda fin: Image.open(io.BytesIO(z.read(next(n for n in z.namelist() if n.endswith(fin)))))
        c, h = prend("_Color.jpg"), prend("_Displacement.jpg")
    return c.convert("RGB"), h


def aplanit(a, sigma, part):
    """Divise par la version très floue (raccord torique) : les grandes taches disparaissent, le grain reste."""
    flou = np.stack([ndi.gaussian_filter(a[..., k], sigma, mode="wrap") for k in range(a.shape[2])], -1)
    return a / (flou / a.mean((0, 1))) ** part


def main():
    tmp = sys.argv[1]
    os.makedirs(tmp, exist_ok=True); os.makedirs(DEST, exist_ok=True)
    couleurs, hauteurs = [], []
    for site, nom, contraste, chroma in COUCHES:
        c, h = source(site, nom, tmp)
        c = np.asarray(c.resize((COTE, COTE), Image.LANCZOS), np.float32) / 255
        h = np.asarray(h).astype(np.float32)
        h = np.asarray(Image.fromarray(h if h.ndim == 2 else h[..., 0]).resize((COTE, COTE), Image.LANCZOS))
        c = aplanit(np.maximum(c, 0.01) ** 2.2, COTE / 7, 0.85)                        # en lumière linéaire
        r = np.clip(c / c.mean((0, 1)), 0.05, 6) ** contraste
        gris = (r @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]; r = gris + (r - gris) * chroma   # sinon des taches roses ou jaunes apparaissent
        r = r / r.mean((0, 1)) * 0.25                                                 # moyenne 0,25 linéaire : le jeu multiplie par 4
        couleurs.append(np.clip(r, 0, 1) ** (1 / 2.2) * 255)
        h = aplanit(h[..., None] + 1, COTE / 7, 0.85)[..., 0]
        lo, hi = np.percentile(h, [1, 99]); hauteurs.append(np.clip((h - lo) / (hi - lo + 1e-6), 0, 1) * 255)
        print(nom, "clarté", couleurs[-1].mean().round(1))
    Image.fromarray(np.concatenate(couleurs).astype(np.uint8)).save(os.path.join(DEST, "sols.jpg"), quality=82, optimize=True, subsampling=1)
    Image.fromarray(np.concatenate(hauteurs).astype(np.uint8)).save(os.path.join(DEST, "sols_h.jpg"), quality=78, optimize=True)


if __name__ == "__main__":
    main()
