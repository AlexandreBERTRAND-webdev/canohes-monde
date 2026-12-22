"""Sens des rangs de vigne, des vergers et des labours, parcelle par parcelle.
Export : meta['sens'] = { n: 500, d: u8 } (4 m par pixel, ligne 0 = nord), 0 = sans rang, sinon 1 + angle du rang en degrés (0 à 179, 0 = est, sens trigonométrique)."""
import numpy as np
from scipy import ndimage as ndi
from contexte import COTE, MARGE
from nature_outils import coeur, valeurs
from nature_sol import CODES, GROUPES, TERRE, VERGER, VIGNE, vegetation

LARGES = {VIGNE: (1.7, 3.6), VERGER: (3.2, 8.0)}                # écartements plausibles des rangs, en m


def fenetre(ctx, g, k=256):
    """Hauteur du sursol et clarté de la photo (0,5 m par pixel) autour du coeur de la parcelle, masque compris."""
    from rasterio import features
    from rasterio.transform import from_origin
    c = g.representative_point() if not g.contains(g.centroid) else g.centroid
    c0 = int(np.clip((c.x + MARGE) * 2 - k / 2, 0, ctx.mnh.shape[1] - k)); r0 = int(np.clip((COTE + MARGE - c.y) * 2 - k / 2, 0, ctx.mnh.shape[0] - k))
    H = np.minimum(ctx.mnh[r0:r0 + k, c0:c0 + k], 3.0)
    P = ctx.photo[r0 // 2:r0 // 2 + k // 2, c0 // 2:c0 // 2 + k // 2].astype(np.float32).mean(-1) / 255
    P = np.repeat(np.repeat(P, 2, 0), 2, 1)
    m = features.rasterize([(g.buffer(-2), 1)], out_shape=(k, k), transform=from_origin(c0 / 2 - MARGE, COTE + MARGE - r0 / 2, 0.5, 0.5), fill=0, dtype="uint8") > 0
    return H, P, m


def raie(a, m, lo, hi):
    """Direction des rangs par analyse de fréquence : (angle du rang en degrés, écartement, netteté)."""
    if m.sum() < 1200:
        return 0.0, 0.0, 0.0
    k = len(a)
    v = a - ndi.gaussian_filter(a * m, 8) / np.maximum(ndi.gaussian_filter(m.astype(np.float32), 8), 1e-3)
    v = np.where(m, v, 0); v *= np.outer(np.hanning(k), np.hanning(k))
    F = ndi.gaussian_filter(np.abs(np.fft.fftshift(np.fft.fft2(v))) ** 2, 0.8)
    f = np.fft.fftshift(np.fft.fftfreq(k, 0.5)); fx, fy = np.meshgrid(f, -f)          # lignes vers le sud : on retourne y
    R = np.hypot(fx, fy); an = (R > 1 / hi) & (R < 1 / lo) & (fy >= 0)
    if not an.any():
        return 0.0, 0.0, 0.0
    i = np.argmax(np.where(an, F, 0)); fond = np.median(F[an]) + 1e-12
    x, y = fx.ravel()[i], fy.ravel()[i]
    return (np.degrees(np.arctan2(y, x)) + 90) % 180, 1 / np.hypot(x, y), float(F.ravel()[i] / fond)


def grand_cote(g):
    q = np.asarray(g.minimum_rotated_rectangle.exterior.coords)[:3]
    d = np.diff(q, axis=0); d = d[np.argmax(np.hypot(*d.T))]
    return np.degrees(np.arctan2(d[1], d[0])) % 180


def construire(ctx):
    P = [(g, CODES.get(p.get("code_cultu"), GROUPES.get(str(p.get("code_group")), TERRE))) for g, p in ctx.couche("rpg")]
    v = vegetation(ctx)
    P = [(g, VIGNE) for g in v.get("Vigne", [])] + [(g, VERGER) for g in v.get("Verger", [])] + sorted(P, key=lambda o: -o[0].area)
    paires, lus = [], 0
    for g, nat in P:
        if nat not in (VIGNE, VERGER, TERRE) or g.is_empty or g.area < 150:
            continue
        a = grand_cote(g)
        if nat in LARGES:
            H, Ph, m = fenetre(ctx, g)
            r = raie(H, m, *LARGES[nat]); s = raie(Ph, m, *LARGES[nat])
            r = r if r[2] > s[2] * 0.8 else s
            if r[2] > 14:
                a = r[0]; lus += 1
        paires.append((g, 1 + int(round(a)) % 180))
    s = valeurs(paires, 4.0, "uint8") if paires else None
    if s is not None:
        m = ndi.maximum_filter(s, 3); s = np.where(s == 0, m, s)                       # un pixel de débord : pas de liseré sans rang
        ctx.meta["sens"] = dict(n=COTE // 4, d=coeur_4m(s))
    ctx.journal(f"nature : {len(paires)} parcelles en rangs, sens lu sur le laser ou la photo pour {lus}")
    return s


def coeur_4m(s):
    """Coupe du bloc dans une plaque à 4 m : la marge (150 m) n'est pas multiple de 4, on rééchantillonne au plus proche."""
    c = np.arange(COTE // 4) * 4 + 2
    r = ((MARGE + c) / 4).astype(int)
    return s[np.ix_(r, r)].astype("u1").ravel()
