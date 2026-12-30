// Le bord de la mer. Une case de 25 ou 50 m à cheval sur la côte n'est pas marquée « mer », mais son fond est sous le niveau moyen : au début du calcul elle se remplit en quelques secondes. C'est de la mer, pas de l'eau qui gagne la terre.
const REPOS = 0.2; // niveau moyen de la mer, m NGF

/** Cases de mer, et leurs voisines jusqu'à trois de distance dont le fond est sous le niveau moyen : 1, ailleurs 0. lit : cote du fond employée par le calcul. */
export function rivage(D, lit) {
  const { nx, ny, mer } = D, N = nx * ny, R = new Uint8Array(N); if (!mer) return R;
  let bord = []; for (let k = 0; k < N; k++) if (mer[k]) { R[k] = 1; bord.push(k); }
  for (let r = 0; r < 3; r++) {
    const suite = [];
    for (const k of bord) { const i = k % nx; for (const [q, ok] of [[k - 1, i > 0], [k + 1, i < nx - 1], [k - nx, k >= nx], [k + nx, k < N - nx]]) if (ok && !R[q] && lit[q] < REPOS) { R[q] = 1; suite.push(q); } }
    bord = suite;
  }
  return R;
}
