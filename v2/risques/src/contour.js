// Le contour d'une zone dessinée sur une grille : des lignes fermées, coins coupés, en coordonnées Lambert 93.
/** G : { x0, y0, nx, ny, dx } ; dedans(k) : la case est-elle dans la zone ? Rend [[x0, y0, x1, y1, ...], ...] ; une ligne plus courte que `mini` cases est oubliée. */
export function contours(G, dedans, mini = 12) {
  const { nx, ny, dx } = G, Z = new Uint8Array(nx * ny), suite = new Map(), P = [], met = (a, b) => { const L = suite.get(a); if (L) L.push(b); else suite.set(a, [b]); };
  for (let k = 0; k < Z.length; k++) Z[k] = dedans(k) ? 1 : 0;
  const est = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && Z[j * nx + i], n = (i, j) => j * (nx + 1) + i;
  // chaque bord de case entre dedans et dehors, la zone à gauche
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (!Z[j * nx + i]) continue; if (!est(i, j - 1)) met(n(i, j), n(i + 1, j)); if (!est(i + 1, j)) met(n(i + 1, j), n(i + 1, j + 1)); if (!est(i, j + 1)) met(n(i + 1, j + 1), n(i, j + 1)); if (!est(i - 1, j)) met(n(i, j + 1), n(i, j)); }
  for (const [a] of suite) while (suite.get(a)?.length) {
    const L = [a]; let q = a; for (;;) { const S = suite.get(q); if (!S?.length) break; q = S.pop(); if (q === a) break; L.push(q); }
    if (L.length < mini) continue;
    // le milieu de chaque bord : l'escalier devient une ligne ; les points alignés s'effacent
    const M = L.map((p, i) => { const s = L[(i + 1) % L.length]; return [((p % (nx + 1)) + (s % (nx + 1))) / 2, (Math.floor(p / (nx + 1)) + Math.floor(s / (nx + 1))) / 2]; }), T = [];
    M.forEach((m, i) => { const a = M[(i + M.length - 1) % M.length], b = M[(i + 1) % M.length]; if (Math.abs((m[0] - a[0]) * (b[1] - m[1]) - (m[1] - a[1]) * (b[0] - m[0])) > 1e-9) T.push(G.x0 + m[0] * dx, G.y0 + m[1] * dx); });
    if (T.length > 4) { T.push(T[0], T[1]); P.push(T); }
  }
  return P;
}
