// Lecture des carreaux de 8 km (prepare/grille.py) et assemblage du domaine de calcul : un rectangle de cases de 25 m autour d'une commune.
const TAB = { u8: Uint8Array, u16: Uint16Array, i16: Int16Array, f32: Float32Array };
export async function gunzip(tampon) {
  return new Response(new Blob([tampon]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export async function ouvre(tampon) {
  const b = await gunzip(tampon),
    l = new DataView(b).getUint32(0, true),
    e = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, l)));
  return { e, tab: k => (e[k] ? new TAB[e[k][2]](b, 4 + l + e[k][0], e[k][1]) : null) };
}
/** Altitudes d'un carreau : prédiction gauche + dessous - diagonale, 65535 : hors carte. */
function altitudes(c, n) {
  const [a, b, d] = ['z0', 'z1', 'z2'].map(c.tab),
    H = new Int32Array(n * n);
  for (let k = 0; k < H.length; k++) {
    const v = a[k] | (b[k] << 8) | (d[k] << 16),
      r = v & 1 ? -(v + 1) / 2 : v / 2,
      i = k % n;
    H[k] = r + (k < n ? (i ? H[k - 1] : 0) : i ? H[k - 1] + H[k - n] - H[k - n - 1] : H[k - n]);
  }
  return H;
}

/** lis(nom) → ArrayBuffer du carreau ; index : index.json. Garde les carreaux déjà lus. */
export function creeCarte(index, lis) {
  const carreaux = new Map(),
    connus = new Set(index.carreaux);
  const prend = nom => {
    if (!connus.has(nom)) return null;
    if (!carreaux.has(nom)) carreaux.set(nom, lis(nom).then(ouvre).catch(e => { carreaux.delete(nom); throw e; }));
    return carreaux.get(nom);
  };
  /** Domaine aligné sur la grille : x0, y0 (coin sud-ouest), nx, ny. */
  async function domaine(x0, y0, x1, y1, { couches = ['est', 'nord', 'veg', 'bati', 'dir', 'aire', 'mer'], tri = [], batiments = true } = {}) {
    const p = index.pas,
      T = index.n;
    const i0 = Math.max(0, Math.floor((x0 - index.x0) / p)),
      j0 = Math.max(0, Math.floor((y0 - index.y0) / p)),
      nx = Math.ceil((x1 - index.x0) / p) - i0,
      ny = Math.ceil((y1 - index.y0) / p) - j0,
      N = nx * ny;
    const D = { x0: index.x0 + i0 * p, y0: index.y0 + j0 * p, dx: p, nx, ny, z: new Float32Array(N).fill(NaN) };
    for (const c of [...couches, ...tri.map(t => 't' + t)]) D[c] = new Uint8Array(N);
    const bat = [],
      taches = [];
    for (let tj = Math.floor(j0 / T); tj <= Math.floor((j0 + ny - 1) / T); tj++)
      for (let ti = Math.floor(i0 / T); ti <= Math.floor((i0 + nx - 1) / T); ti++) {
        const q = prend(ti + '_' + tj);
        if (q) taches.push(q.then(c => pose(c, ti, tj)));
      }
    function pose(c, ti, tj) {
      const H = (c.H ||= altitudes(c, T)),
        A = Object.keys(D).filter(k => D[k] instanceof Uint8Array),
        S = A.map(c.tab);
      for (let j = Math.max(0, j0 - tj * T); j < Math.min(T, j0 + ny - tj * T); j++)
        for (let i = Math.max(0, i0 - ti * T); i < Math.min(T, i0 + nx - ti * T); i++) {
          const s = j * T + i,
            k = (tj * T + j - j0) * nx + ti * T + i - i0;
          if (H[s] < 65000) D.z[k] = H[s] / 10 - 3000;
          for (let a = 0; a < A.length; a++) if (S[a]) D[A[a]][k] = A[a] === 'mer' ? (S[a][s >> 3] >> (s & 7)) & 1 : S[a][s];
        }
      const bx = batiments && c.tab('bx');
      if (bx) {
        const [by, ba, bh, be, bl, bp, ban, bm, bu, bc] = ['by', 'ba', 'bh', 'be', 'bl', 'bp', 'ban', 'bm', 'bu', 'bc'].map(c.tab);
        for (let q = 0; q < bx.length; q++) {
          const x = c.e.x0 + bx[q] / 8,
            y = c.e.y0 + by[q] / 8,
            i = Math.floor((x - D.x0) / p),
            j = Math.floor((y - D.y0) / p);
          if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
          bat.push(x, y, j * nx + i, ba[q], bh[q] / 5, be[q], bl[q], bp[q] / 20, ban[q], bm[q], bu[q], bc[q]);
        }
      }
    }
    await Promise.all(taches);
    // hors carte (Espagne) : une paroi, dite à l'utilisateur
    D.horsCarte = 0;
    let haut = 0;
    for (let k = 0; k < N; k++) if (D.z[k] > haut) haut = D.z[k];
    for (let k = 0; k < N; k++) if (Number.isNaN(D.z[k])) { D.z[k] = haut + 50; D.horsCarte++; }
    D.bat = Float64Array.from(bat);
    return D;
  }
  return { index, domaine };
}
/** Colonnes de D.bat. */
export const BAT = { x: 0, y: 1, k: 2, aire: 3, h: 4, etages: 5, log: 6, pop: 7, epoque: 8, mur: 9, usage: 10, commune: 11, n: 12 };
export const DI = [1, 1, 0, -1, -1, -1, 0, 1],
  DJ = [0, 1, 1, 1, 0, -1, -1, -1];
/** Surface drainée (km²) d'après son code sur un octet. */
export const aireKm2 = a => (a ? 0.5 * 2 ** ((a - 1) / 20) : 0);
