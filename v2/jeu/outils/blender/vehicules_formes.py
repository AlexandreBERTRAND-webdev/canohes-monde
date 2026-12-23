"""Surfaces portées par des sections : fuselages, ailes, pales, et cavalier sculpté. Complète vehicules_outils.py (même repère : x avant, y droite, z haut)."""
import math

import numpy as np

from vehicules_outils import Maille, _sort, boite, boule, cylindre, place, revolution, souple, tube  # noqa: F401  (bpy est chargé là)


def pchip(t, Y, x):
    """Interpolation douce sans dépassement (Fritsch et Carlson). Y : une ligne par point de t."""
    t, Y, x = np.asarray(t, float), np.asarray(Y, float), np.asarray(x, float)
    h = np.diff(t)[:, None]
    d = np.diff(Y, axis=0) / h
    m = np.zeros_like(Y)
    a, b = d[:-1], d[1:]
    w1, w2 = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
    with np.errstate(divide="ignore", invalid="ignore"):
        k = (w1 + w2) / (w1 / a + w2 / b)
    m[1:-1] = np.where(a * b > 0, np.nan_to_num(k), 0)
    m[0], m[-1] = d[0], d[-1]
    i = np.clip(np.searchsorted(t, x, side="right") - 1, 0, len(t) - 2)
    H = h[i]
    s = ((x - t[i]) / H[:, 0])[:, None]
    return (2 * s**3 - 3 * s**2 + 1) * Y[i] + (s**3 - 2 * s**2 + s) * H * m[i] + (3 * s**2 - 2 * s**3) * Y[i + 1] + (s**3 - s**2) * H * m[i + 1]


def grille(M, nom, P, ferme=True, centre=None):
    """Nappe de points P (n x m x 3) : normales douces tournées à l'opposé de `centre` (par défaut, le milieu de chaque section)."""
    n, m = P.shape[:2]
    du = np.gradient(P, axis=0)
    dv = (np.roll(P, -1, 1) - np.roll(P, 1, 1)) / 2 if ferme else np.gradient(P, axis=1)
    N = np.cross(du, dv)
    l = np.linalg.norm(N, axis=2, keepdims=True)
    c = P.mean(1, keepdims=True) if centre is None else centre
    s = np.sign(np.nansum((N * (P - c))[1:-1]))
    N = N * s
    # sections réduites à un point : la normale est celle du bout
    for bout, dedans in ((0, 1), (-1, -2)):
        if np.ptp(P[bout], axis=0).max() < 0.02:
            e = P[bout].mean(0) - P[dedans].mean(0)
            N[bout], l[bout] = e / max(1e-9, np.linalg.norm(e)), 1
    N /= np.maximum(l, 1e-12)
    k = np.arange(n * m).reshape(n, m)
    a, b = k[:-1], k[1:]
    if ferme:
        a2, b2 = np.roll(a, -1, 1), np.roll(b, -1, 1)
    else:
        a, a2, b, b2 = a[:, :-1], a[:, 1:], b[:, :-1], b[:, 1:]
    F = np.concatenate([np.stack([a, b, b2], -1).reshape(-1, 3), np.stack([a, b2, a2], -1).reshape(-1, 3)])
    V, N = P.reshape(-1, 3), N.reshape(-1, 3)
    g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    F = F[np.linalg.norm(g, axis=1) > 1e-10]
    g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    F[(g * N[F].mean(1)).sum(1) < 0] = F[(g * N[F].mean(1)).sum(1) < 0][:, ::-1]
    M.ajoute(V, N, F, nom)


def coque(M, nom, S, tour=72, pas=0.06, retrait=0.0):
    """Fuselage : S = [(x, z du milieu, demi-largeur, hauteur au-dessus, hauteur au-dessous[, exposant haut, exposant bas])], de l'avant vers l'arrière."""
    S = np.array([list(s) + [2.3, 2.3][len(s) - 5 :] if len(s) < 7 else list(s) for s in S], float)
    u = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(S[:, :5], axis=0), axis=1))])
    n = max(12, int(u[-1] / pas))
    x = np.unique(np.concatenate([np.linspace(0, u[-1], n), u]))
    x, zc, a, h, b, nh, nb = pchip(u, S, x).T[:, :, None]
    a, h, b = (np.maximum(0.002, v - retrait) for v in (a, h, b))
    t = np.linspace(0, 2 * np.pi, tour, endpoint=False)[None]
    c, s = np.cos(t), np.sin(t)
    e = np.where(s >= 0, nh, nb)
    r = (np.abs(c) ** e + np.abs(s) ** e) ** (-1 / e)  # même angle, sur la superellipse : points bien répartis même pour un coin serré
    y = a * r * c
    z = zc + np.where(s >= 0, h, b) * r * s
    grille(M, nom, np.stack([np.broadcast_to(x, y.shape), y, z], -1))


def voilure(M, nom, L, sens=(0, 0, 1), n=30, pas=0.12, saumon=0.12, cambre=0.02):
    """Aile, plan fixe, dérive ou pale. L = [(x du bord d'attaque, y, z, corde, épaisseur relative[, vrillage])] ; sens : direction de l'épaisseur."""
    L = np.array([list(l) + [0] if len(l) < 6 else list(l) for l in L], float)
    if saumon:  # bout arrondi : la corde et l'épaisseur se referment en ellipse
        d = L[-1, :3] - L[-2, :3]
        d[0] = 0
        d /= np.linalg.norm(d)
        c = L[-1, 3]
        for s in (0.3, 0.55, 0.78, 0.93, 1.0):
            k = math.sqrt(max(0, 1 - s * s))
            q = L[-1 if s == 0.3 else -1].copy() if s == 0.3 else base.copy()
            if s == 0.3:
                base = q.copy()
            q[:3] = base[:3] + d * saumon * c * s
            q[0] -= c * 0.22 * (1 - k)
            q[3] = c * (0.45 + 0.55 * k)
            q[4] = base[4] * max(0.03, k) * c / q[3]
            L = np.vstack([L, q])
    u = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(L[:, 1:3], axis=0), axis=1))])
    x = np.unique(np.concatenate([np.linspace(0, u[-1], max(4, int(u[-1] / pas))), u]))
    Q = np.stack([np.interp(x, u, L[:, k]) for k in range(6)], -1)
    b = (1 - np.cos(np.linspace(0, np.pi, n))) / 2
    b = np.concatenate([b[::-1], b[1:]])  # bord de fuite, extrados, bord d'attaque, intrados, bord de fuite
    cote = np.concatenate([np.ones(n), -np.ones(n - 1)])
    e = 5 * (0.2969 * np.sqrt(b) - 0.126 * b - 0.3516 * b**2 + 0.2843 * b**3 - 0.1036 * b**4) * cote
    f = cambre * 4 * b * (1 - b)
    xo, ep = -b[None] * Q[:, 3:4], (e[None] * Q[:, 4:5] + f[None]) * Q[:, 3:4]
    ca, sa = np.cos(Q[:, 5:6]), np.sin(Q[:, 5:6])
    xo, ep = xo * ca - ep * sa, xo * sa + ep * ca
    P = np.stack([Q[:, 0:1] + xo, np.broadcast_to(Q[:, 1:2], xo.shape), np.broadcast_to(Q[:, 2:3], xo.shape)], -1) + ep[..., None] * np.array(sens, float)
    grille(M, nom, P, ferme=False)


def bosse(M, nom, p, long, larg, haut, n=2.2, tour=28, pas=0.05):
    """Goutte d'eau : carénage de roue, flotteur, saumon."""
    S = [(0.5, 0.0), (0.485, 0.16), (0.44, 0.34), (0.34, 0.49), (0.18, 0.5), (0.0, 0.47), (-0.2, 0.36), (-0.36, 0.2), (-0.47, 0.06), (-0.5, 0.0)]
    Q = Maille()
    coque(Q, nom, [(a * long, 0, b * larg, b * haut, b * haut, n, n) for a, b in S], tour, pas)
    M.fusionne(Q, place(p))


def helice(rayon, pales, corde, axe="x", cone=0.0, bout="blanc", moyeu=0.1, pas=0.75):
    """Hélice ou rotor centré à l'origine : pales vrillées à bout clair, cône. Rend une maille séparée."""
    H = Maille()
    for k in range(pales):
        P = Maille()
        a = 2 * math.pi * k / pales
        plat = axe != "x"
        L = [(corde * f / 2, r * rayon, 0, corde * f, e, v * pas) for r, f, e, v in ((moyeu, 0.45, 0.3, 0.95), (0.25, 0.85, 0.16, 0.7), (0.5, 1.0, 0.11, 0.42), (0.8, 0.86, 0.08, 0.25), (0.96, 0.6, 0.07, 0.2))]
        if plat:
            L = [(corde * f / 2, r * rayon, 0, corde * f, 0.12, 0.05) for r, f in ((moyeu, 0.5), (0.16, 0.55), (0.24, 1.0), (0.97, 1.0))]
        voilure(P, "helice", L, n=10, pas=rayon / 7, saumon=0.12, cambre=0.03)
        P.peint(lambda V: rayon * 0.88 - V[:, 1], bout, ["helice"])
        # pale dessinée dans le plan (x, y), portée par +y, puis tournée autour de l'axe
        if axe == "x":
            R = place(r=(a, 0, 0)) @ place(r=(0, math.pi / 2, 0))
        elif axe == "y":  # rotor : plan horizontal
            R = place(r=(0, 0, a))
        else:  # rotor de queue : plan vertical (x, z)
            R = place(r=(math.pi / 2, 0, 0)) @ place(r=(0, 0, a))
        H.fusionne(P, R)
    if cone:
        a = np.linspace(0, math.pi / 2, 9)
        profil = [(cone * math.cos(t) ** 0.8 if t < 1.57 else 0.001, cone * 1.7 * math.sin(t)) for t in a]
        revolution(H, "chrome", [(cone * 0.98, -0.06)] + profil, place(r=(0, 0, -math.pi / 2)), seg=24)
        H.N[:] = np.where(np.isfinite(H.N), H.N, 0)
    return H


def roulette(R, l, pneu=0.6):
    """Petite roue d'avion : pneu ballon et flasque plein."""
    M = Maille()
    rj, a = R * (1 - pneu * 0.62), l / 2
    p = [(rj, -a * 0.9), ((rj + R) / 2, -a), (R * 0.95, -a * 0.72), (R, -a * 0.25), (R, a * 0.25), (R * 0.95, a * 0.72), ((rj + R) / 2, a), (rj, a * 0.9)]
    revolution(M, "pneu", p, seg=22)
    revolution(M, "jante", [(rj, a * 0.86), (rj * 0.8, a * 0.5), (rj * 0.4, a * 0.5), (rj * 0.36, a * 0.95), (0.004, a)], seg=18)
    revolution(M, "noirmat", [(rj * 0.98, -a * 0.6), (0.004, -a * 0.62)][::-1], seg=14)
    return M


def bande(M, f, a, b, nom, sur=None):
    """Filet étroit : zone a < f(V) < b, fendue sur ses deux bords, donc continue même plus fine que la maille."""
    M.coupe(f(M.V) - a)
    M.coupe(f(M.V) - b)
    c = f(M.V)[M.F].mean(1)
    z = (c > a) & (c < b)
    if sur is not None:
        z &= np.isin(M.M, [M.mat(s) for s in sur])
    M.M[z] = M.mat(nom)


def bouche(M, a, b, r, nom="noirmat"):
    """Fond sombre au bout d'un tube qui va de a à b."""
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    cylindre(M, nom, r, r, 0.02, tuple(b - d * 0.012), (0, math.acos(np.clip(d[2], -1, 1)), math.atan2(d[1], d[0])), 14)


def colle(M, P):
    """Ajoute une pièce et ses joints de tôle."""
    M.fusionne(P)
    M.joints += P.joints


def pales_floues(p, rayon, axe, objet="helice"):
    """Fiche d'une hélice, en repère du jeu (x avant, y haut, z droite)."""
    return {"p": [p[0], p[2], p[1]], "rayon": rayon, "axe": axe, "objet": objet}


# ── cavalier : corps sculpté par distances (même méthode que les piétons) ──
def sculpte(M, nom, D, bas, haut, but, pas=0.013, double=False):
    """Pièce de tissu ou de peau en repère du jeu (x avant, y haut, z droite), rangée dans la maille. double : aussi son reflet."""
    from vehicules_pietons import allege, filet, pente

    P, T = allege(*filet(D, bas, haut, pas), but)
    N = pente(D, P)
    g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    inv = (g * N[T].mean(1)).sum(1) < 0
    T[inv] = T[inv][:, ::-1]
    for s in (1, -1) if double else (1,):
        # échange de y et z (miroir) ; le reflet en rajoute un
        V, W = P[:, [0, 2, 1]] * [1, s, 1], N[:, [0, 2, 1]] * [1, s, 1]
        M.ajoute(V, W, T[:, ::-1] if s > 0 else T, nom)
