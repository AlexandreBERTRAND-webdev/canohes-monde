"""Codage serré des maillages de d.bin et n.bin : deux fois plus légers après gzip, sans perte visible. Décodeur : jeu/src/noyau/decode.js.

Principe
1. Positions arrondies sur un quadrillage commun à tout le département (1 cm à plat, 5 mm en hauteur) : deux blocs voisins tombent exactement au même endroit.
2. Triangles rangés par case (62,5 m, ou lots de 125 m des bâtiments), puis de voisin en voisin : le jeu n'a plus rien à trier.
3. Un octet par sommet dit d'où il vient : 0 = neuf ; 1 à 127 = identique au sommet qui précède de tant de rangs ; 128 + d = même position que lui, mais couleur, texture ou style différents.
4. Un sommet neuf est annoncé à partir de ses voisins (parallélogramme du triangle d'à côté, sinon sommet précédent) ; seul l'écart est écrit, octets faibles puis octets forts.

Description dans le JSON : couches = [{ nom, pas: [à plat, hauteur], uv, sty, t: [[i, j, triangles, ox, oy, oz, k, cases, par lots], ...], c: [cases], r, x, y, z, u, v, rvb, s }] ;
ox, oy, oz : origine en pas, multipliés par 2^k ; les lettres sont les flux de toute la couche, tuile après tuile. c : numéro et nombre de triangles de chaque case non vide."""
import numpy as np

PAS = {"chaussee": (0.01, 0.005), "marquage": (0.01, 0.005), "trottoir": (0.01, 0.005), "bordure": (0.01, 0.005), "eau": (0.02, 0.005)}
PAS_COMMUN = (0.01, 0.01)
CASE = 62.5                                                    # m
PEU = 300                                                      # triangles : en dessous, une seule case


def rang_z(i, j):
    r = np.zeros(len(i), int)
    for b in range(3):
        r |= ((i >> b) & 1) << (2 * b) | ((j >> b) & 1) << (2 * b + 1)
    return r


def marche(K, seg):
    """Ordre de parcours de voisin en voisin. K (n, 3) : numéros de sommets ; seg : case de chaque triangle, croissante."""
    n = len(K)
    if n < 3:
        return np.arange(n)
    a = np.sort(np.stack([K, np.roll(K, -1, 1)], -1).reshape(-1, 2), 1).astype(np.int64)
    t = np.repeat(np.arange(n), 3)
    o = np.lexsort((t, a[:, 1], a[:, 0], np.repeat(seg, 3)))
    A, S = a[o], np.repeat(seg, 3)[o]
    pareil = (A[1:] == A[:-1]).all(1) & (S[1:] == S[:-1])
    suiv, prec = np.full(3 * n, -1), np.full(3 * n, -1)
    suiv[o[:-1][pareil]] = t[o[1:][pareil]]
    prec[o[1:][pareil]] = t[o[:-1][pareil]]
    V = np.concatenate([suiv.reshape(n, 3), prec.reshape(n, 3)], 1)
    V = np.sort(np.where(V < 0, n, V), 1).tolist()              # voisins, le plus petit numéro d'abord ; n = aucun
    fait = bytearray(n + 1)
    fait[n] = 1
    O, d = [], 0
    while True:
        while d < n and fait[d]:
            d += 1
        if d >= n:
            break
        t = d
        while t < n:
            fait[t] = 1
            O.append(t)
            t = next((q for q in V[t] if not fait[q]), n)
            if t == n:                                          # bout de chaîne : on repart d'un des derniers triangles posés
                for q in O[-2:-9:-1]:
                    t = next((w for w in V[q] if not fait[w]), n)
                    if t < n:
                        break
    return np.array(O)


def _numero(a):
    """Numéro de chaque ligne distincte d'un tableau d'entiers."""
    h = np.zeros(len(a), np.uint64)
    for c in range(a.shape[1]):
        h = (h ^ a[:, c].astype(np.int64).astype(np.uint64)) * np.uint64(0x9E3779B97F4A7C15)
        h ^= h >> np.uint64(29)
    return np.unique(h, return_inverse=True)[1]


def _precedent(k):
    """Rang du sommet précédent portant le même numéro, ou -1."""
    s = np.argsort(k, kind="stable")
    p = np.full(len(k), -1)
    m = k[s][1:] == k[s][:-1]
    p[s[1:][m]] = s[:-1][m]
    return p


def references(q, at):
    """Pour chaque sommet : code, et rangs (A, B, C) qui l'annoncent : A + B - C, ou A seul si B < 0. Le décodeur refait exactement le même choix."""
    n, i = len(q), np.arange(len(q))
    tout, pos = _precedent(_numero(np.column_stack([q, at]))), _precedent(_numero(q))
    code = np.where((tout >= 0) & (i - tout < 128), i - tout, np.where((pos >= 0) & (i - pos < 127), 128 + i - pos, 0))
    ref = np.where(code == 0, -1, i - (code & 127))
    c, t = i % 3, i // 3
    A = np.where(i > 0, i - 1, -1)
    tete = c == 0
    A[tete] = np.where(i[tete] >= 3, i[tete] - 3, -1)
    B, C = np.full(n, -1), np.full(n, -1)
    r = ref.reshape(-1, 3)
    for k in range(3):                                          # les deux autres sommets viennent d'un même triangle déjà écrit : parallélogramme
        a, b = r[:, (k + 1) % 3], r[:, (k + 2) % 3]
        d = np.arange(len(r)) * 3
        ok = (a >= 0) & (b >= 0) & (a < d) & (b < d) & (a // 3 == b // 3) & (a != b)
        m = d[ok] + k
        A[m], B[m], C[m] = a[ok], b[ok], (a[ok] // 3) * 9 + 3 - a[ok] - b[ok]
    return code, ref, A, B, C


def _ecart(v, A, B, C):
    p = np.where((A >= 0)[:, None], v[A], 0)
    m = B >= 0
    p[m] = v[A[m]] + v[B[m]] - v[C[m]]
    return v - p


def zigzag(e):
    e = ((e.astype(np.int64) + 32768) & 0xFFFF) - 32768         # modulo 65536
    return ((e << 1) ^ (e >> 63)).astype("<u2") & 0xFFFF


def octets(L):
    """Octets faibles de tous les morceaux, puis octets forts."""
    a = np.concatenate(L) if L else np.zeros(0, "<u2")
    return np.concatenate([(a & 255).astype("u1"), (a >> 8).astype("u1")])


def couche(nom, tuiles):
    """tuiles : [(i, j, pos (3n, 3) en repère three.js local au bloc, col (3n, 3) 0..1, uv ou None, sty ou None, lots ou None)] → description de la couche."""
    pas = PAS.get(nom, PAS_COMMUN)
    a_uv, a_sty = all(t[4] is not None for t in tuiles), all(t[5] is not None for t in tuiles)
    F = {k: [] for k in ("r", "x", "y", "z", "u", "v", "rvb", "s", "c")}
    T, nt = [], 0
    for i, j, P, col, uv, sty, lots in tuiles:
        k = 0
        while True:                                             # objet plus grand que 655 m, ou pente très haute : quadrillage deux fois plus gros
            Q = np.round(P / (np.array([pas[0], pas[1], pas[0]]) * 2 ** k)).astype(np.int64)
            o = Q.min(0)
            if (Q.max(0) - o).max() < 65535:
                break
            k += 1
        q, n = Q - o, len(P) // 3
        at = [np.clip(np.round(np.asarray(col) * 255), 0, 255).astype(np.int64)]
        if a_uv:
            at.append(np.clip(np.round(np.asarray(uv) * 64), -32767, 32767).astype(np.int64))
        if a_sty:
            at.append(np.asarray(sty, np.int64).reshape(-1, 1))
        at = np.concatenate(at, 1)
        if lots is not None:                                    # bâtiments : l'ordre des lots et des paquets est celui du générateur
            nb = np.asarray(lots + ([n - sum(lots)] if n > sum(lots) else []))
            seg = np.repeat(np.arange(len(nb)), nb)
        elif n >= PEU:
            m = P.reshape(-1, 3, 3).mean(1)
            c = lambda v, d: np.clip(((v - d * 500) // CASE).astype(int), 0, 7)
            seg = rang_z(c(m[:, 0], i), c(-m[:, 2], j))
        else:
            seg = np.zeros(n, int)
        O = np.argsort(seg, kind="stable")
        seg = seg[O]
        O = O[marche(_numero(np.column_stack([q, at])).reshape(-1, 3)[O], seg)]
        I = (O[:, None] * 3 + np.arange(3)).ravel()
        q, at = q[I], at[I]
        code, ref, A, B, C = references(q, at)
        neuf, autre = code == 0, (code == 0) | (code > 127)
        F["r"].append(code.astype("u1"))
        e = zigzag(_ecart(q, A, B, C)[neuf])
        for x, l in enumerate("xyz"):
            F[l].append(e[:, x])
        e = _ecart(at, A, B, C)[autre]
        F["rvb"].append((e[:, :3] & 255).astype("u1"))
        if a_uv:
            w = zigzag(e[:, 3:5])
            F["u"].append(w[:, 0]); F["v"].append(w[:, 1])
        if a_sty:
            F["s"].append((e[:, -1] & 255).astype("u1"))
        g, nb = np.unique(seg, return_counts=True)
        F["c"].append(np.column_stack([g, nb]).astype("<u4").ravel())
        T.append([i, j, n, *map(int, o), k, len(g), int(lots is not None)])
        nt += n
    d = dict(nom=nom, pas=list(pas), t=T, c=np.concatenate(F["c"]), r=np.concatenate(F["r"]), **{l: octets(F[l]) for l in "xyz"}, rvb=np.concatenate(F["rvb"]).T.ravel())
    if a_uv:
        d.update(u=octets(F["u"]), v=octets(F["v"]))
    if a_sty:
        d["s"] = np.concatenate(F["s"])
    return d, nt
