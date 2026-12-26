"""Murs au bord d'un vide. Les bases de données donnent un mur de soutènement avec sa hauteur vue d'en bas ; posé au ras de la route ou du jardin qu'il retient, il montait d'autant au-dessus :
trois à quatre mètres de pierre à la place d'une rambarde (Amélie-les-Bains, avenue du Vallespir). Ici le laser dit de combien le mur dépasse le sol du haut, et le mur du jeu ne dépasse pas davantage."""
import math
import numpy as np
import roulable

MUR, GRILLE, PIERRE, MURHAIE = 0, 1, 4, 6
CHUTE = 1.0                                                     # le sol tombe d'au moins un mètre d'un côté à l'autre
PLEIN = 0.35                                                    # sous cette hauteur, le laser n'a pas vu de parapet
RAMBARDE = 1.0


def _depasse(ctx, P, n):
    """Hauteur du mur au-dessus du vrai sol d'en haut, le long des points P, et part de la longueur où un parapet plein se voit. (nan, 0) sous un arbre."""
    sol = np.min([ctx._ech(ctx.mnt, P + n * d, 1.0) for d in (1.5, 2.5)], axis=0)
    top = np.max([ctx._ech(ctx.mns, P + n * d, 0.5, 0) for d in (-0.6, -0.3, 0.0, 0.3, 0.6)], axis=0)
    e = np.clip(top - sol, 0, None); m = float(np.median(e))
    if m > 1.5 and float(np.percentile(e, 80) - np.percentile(e, 20)) > 0.5:       # une couronne ou un toit au-dessus, pas l'arête nette d'un mur
        return float("nan"), 0.0
    return m, float((e > PLEIN).mean())


def cale(ctx, M):
    """M : morceaux de clôture [bout, bout, genre, hauteur, ...]. Rend M, et la longueur corrigée."""
    out, baisse, rampes = [], 0.0, 0.0
    for m in M:
        if m[2] not in (MUR, PIERRE, MURHAIE) or m[3] <= 1.2:
            out.append(m); continue
        a, b = np.asarray(m[0], float), np.asarray(m[1], float); L = math.dist(a, b)
        if L < 0.3:
            out.append(m); continue
        u = (b - a) / L; n = np.array([-u[1], u[0]]); P = a + u * np.linspace(0.1 * L, 0.9 * L, max(3, int(L / 0.5)))[:, None]
        g, d = (np.median(np.mean([ctx._ech(ctx.mnt, P + n * s * k, 1.0) for k in (2.0, 3.0)], axis=0)) for s in (1.0, -1.0))
        if abs(g - d) < CHUTE:
            out.append(m); continue
        n = n if g > d else -n; c = (a + b) / 2                  # vers le haut
        e, part = _depasse(ctx, P, n)
        pied = min(ctx.z1(*a), ctx.z1(*b)); terre = max(0.0, max(ctx.z1(*(c + n * k)) for k in (1.0, 2.0, 3.5, 5.0)) - pied)      # ce que le mur du jeu retient vraiment
        rue = bool(roulable.dedans(ctx, [c + n * k for k in (1.0, 2.0, 3.0, 4.0, 5.0)], 0.0).any())
        h, genre = terre + (0.9 if math.isnan(e) else e), m[2]
        if rue and terre < 0.5 and not math.isnan(e) and (e < PLEIN or part < 0.7):       # une route au-dessus d'un vide n'est jamais sans rien
            genre, h = GRILLE, RAMBARDE
        h = max(0.4, h)
        if h >= m[3] - 0.15:
            out.append(m); continue
        baisse += L; rampes += L * (genre == GRILLE)
        out.append([m[0], m[1], genre, round(h, 2), *m[4:]])
    return out, baisse, rampes
