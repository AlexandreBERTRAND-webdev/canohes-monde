"""Murs au bord d'un vide. Les bases de données donnent un mur de soutènement avec sa hauteur vue d'en bas ; posé au ras de la route ou du jardin qu'il retient, il montait d'autant au-dessus :
trois à quatre mètres de pierre à la place d'une rambarde (Amélie-les-Bains, avenue du Vallespir). Et le relief du jeu, un point tous les 5 m, fait un talus au bord du vide : un petit mur posé dessus
monte et descend en tas. Ici le mur est « appuyé » : son dessus suit le sol qu'il retient, son pied va jusqu'au relief, et il ne dépasse que de ce que le laser a vu (parapet), ou porte une rambarde.
Un morceau appuyé porte sa consigne dans sa teinte (un multiple de 60 en plus : couleurs et variantes, tirées modulo 6, ne changent pas) ; decor_jardins._pose en tire la hauteur retenue à chaque bout."""
import math
import numpy as np
import roulable

MUR, GRILLE, PIERRE, MURHAIE = 0, 1, 4, 6
CHUTE = 1.0                                                     # le sol tombe d'au moins un mètre d'un côté à l'autre
PLEIN = 0.35                                                    # sous cette hauteur, le laser n'a pas vu de parapet
RAMBARDE = 1.0
RAS = 0.1                                                       # mur qui s'arrête au sol qu'il retient
APPUI = 60                                                      # teinte + 60 : le haut est à gauche de a vers b ; + 120 : à droite ; 120 de plus : une rue passe en haut
SOUS_PIERRE = 4


def consigne(teinte):
    """(côté du haut : 1 à gauche de a vers b, -1 à droite, 0 mur ordinaire ; vrai si une rue passe en haut)."""
    k = teinte // APPUI
    return (0 if k == 0 else 1 if k % 2 else -1), k > 2


def retenu(ctx, P, n, rue):
    """Altitude du sol que le mur retient, aux points P ; n : vers le haut. Le vrai sol au ras du mur, jamais plus bas que celui du jeu."""
    vrai = np.min([ctx._ech(ctx.mnt, P + n * d, 1.0) for d in (1.2, 2.2)], axis=0); jeu = np.max([ctx.z(P + n * d) for d in ((0.8, 1.6, 2.4) if rue else (0.8, 1.6))], axis=0)
    return np.maximum(vrai, jeu) + (0.12 if rue else 0.0)       # la chaussée et le trottoir dessinés passent un peu au-dessus du relief


def appuis(ctx, P, n, rue):
    """Hauteur de terre retenue à chaque point de P, au-dessus du relief du jeu. Médiane sur 1,5 m le long du mur : une grille ou une marche du sol ne fait pas de dent."""
    u = np.array([n[1], -n[0]]); H = np.median([retenu(ctx, P + u * s, n, rue) for s in (-0.75, 0.0, 0.75)], axis=0)
    return np.clip(H - ctx.z(P), 0.0, 12.0)


def _depasse(ctx, P, n):
    """Hauteur du mur au-dessus du vrai sol d'en haut, le long des points P, et part de la longueur où un parapet plein se voit. (nan, 0) sous un arbre."""
    sol = np.min([ctx._ech(ctx.mnt, P + n * d, 1.0) for d in (1.5, 2.5)], axis=0)
    top = np.max([ctx._ech(ctx.mns, P + n * d, 0.5, 0) for d in (-0.6, -0.3, 0.0, 0.3, 0.6)], axis=0)
    e = np.clip(top - sol, 0, None); m = float(np.median(e))
    if m > 1.5 and float(np.percentile(e, 80) - np.percentile(e, 20)) > 0.5:       # une couronne ou un toit au-dessus, pas l'arête nette d'un mur
        return float("nan"), 0.0
    return m, float((e > PLEIN).mean())


def cale(ctx, M):
    """M : morceaux de clôture sortis de decor_clotures.marque. Rend M, la longueur appuyée et la longueur de rambarde."""
    import decor_clotures
    if not M:
        return M, 0.0, 0.0
    out, K = list(M), []                                        # K : (rang, longueur, une rue en haut, dépassement, parapet vu)
    X = np.array([[m[0], m[1]] for m in M], float); u = X[:, 1] - X[:, 0]; n = np.column_stack([-u[:, 1], u[:, 0]]) / np.maximum(np.hypot(*u.T), 1e-6)[:, None]
    F = np.stack([X[:, 0] + u * t + n * d for d in (2.5, -2.5) for t in (0.2, 0.5, 0.8)]); H = np.median(ctx._ech(ctx.mnt, F.reshape(-1, 2), 1.0).reshape(2, 3, -1), axis=1); pente = np.abs(H[0] - H[1]) > 0.7 * CHUTE       # premier tri, d'un coup
    for i, m in enumerate(M):
        if not pente[i] or m[2] not in (MUR, GRILLE, PIERRE, MURHAIE):
            continue
        a, b = np.asarray(m[0], float), np.asarray(m[1], float); L = math.dist(a, b)
        if L < 0.3:
            continue
        u = (b - a) / L; n = np.array([-u[1], u[0]]); P = a + u * np.linspace(0.1 * L, 0.9 * L, max(3, int(L / 0.5)))[:, None]
        g, d = (float(np.median(np.mean([ctx._ech(ctx.mnt, P + n * s * k, 1.0) for k in (2.0, 3.0)], axis=0))) for s in (1.0, -1.0))
        if abs(g - d) < CHUTE:
            continue
        s = 1 if g > d else -1; n = n * s; c = (a + b) / 2; e, part = _depasse(ctx, P, n)
        rue = bool(roulable.dedans(ctx, [c + n * k for k in (1.0, 2.0, 3.0, 4.0, 5.0)], 0.0).any())
        reste = m[3] - float(np.median(appuis(ctx, P, n, rue)))  # ce qui dépassait jusqu'ici
        vu = not math.isnan(e) and e >= PLEIN and part >= 0.7
        if math.isnan(e):
            e = min(0.9, reste)
        h = m[3] if m[2] == GRILLE else max(RAS, min(e, m[3]))
        K.append((i, L, rue, h, vu or m[2] == GRILLE or part == 0.0 and h > PLEIN))
        out[i] = [*m[:3], round(h, 2), m[4] + APPUI * ((1 if s > 0 else 2) + 2 * rue), *m[5:]]
    # au bord d'une rue, un seul ouvrage d'un bout à l'autre : parapet si on l'a vu sur la moitié de la longueur, sinon rambarde. Une rue au-dessus d'un vide n'est jamais sans rien.
    R = [k for k in K if k[2]]; rampes = 0.0
    if R:
        X = np.array([[M[k[0]][0], M[k[0]][1]] for k in R], float); U = X[:, 1] - X[:, 0]; U = U / np.maximum(np.hypot(*U.T), 1e-6)[:, None]
        lab = decor_clotures._groupes([M[k[0]] for k in R], droit=lambda i, j: np.abs((U[i] * U[j]).sum(1)) > 0.8)
        for q in range(lab.max() + 1):
            G = [k for k, l in zip(R, lab) if l == q]; L = sum(k[1] for k in G); plein = [k for k in G if k[4]]
            if sum(k[1] for k in plein) >= 0.5 * L:
                h = sorted((k for k in plein if M[k[0]][2] != GRILLE), key=lambda k: k[3]) or [(0, 1.0, True, 0.8, True)]; s = np.cumsum([k[1] for k in h]); moy = h[int(np.searchsorted(s, s[-1] / 2))][3]
                for i, _, _, e, vu in G:
                    if out[i][2] != GRILLE:
                        out[i][3] = round(float(e if vu and e > moy + 0.6 else np.clip(moy, 0.5, 1.2) if moy < 1.2 else moy), 2)
                continue
            for i, l, *_ in G:
                rampes += l; out[i][8] |= SOUS_PIERRE * (M[i][2] == PIERRE)
                out[i][2:5] = GRILLE, RAMBARDE, out[i][4] - out[i][4] % 6       # des barreaux
    return out, sum(k[1] for k in K), rampes
