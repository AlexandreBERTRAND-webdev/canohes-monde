// Scénarios de crue : débits des études de l'État et loi régionale (etude/hydrologie-debits.md), pente, lit, lancement du calcul.
import { debits, creuse, hydrogramme, manning } from './crue.js';
import { creeEau } from './eau.js';
import { aireKm2 } from './grille.js';

/** Niveau de la mer pendant une crue, m NGF : celui que l'État retient pour la Têt. Seule valeur par défaut de l'outil. */
export const MER_CRUE = 1.5;
export const PERIODES = {
  10: { nom: 'Crue décennale', rapport: 0.44, phrase: 'une chance sur dix chaque année' },
  30: { nom: 'Crue trentennale', rapport: 0.71, phrase: 'une chance sur trente chaque année' },
  100: { nom: 'Crue centennale', rapport: 1, phrase: 'une chance sur cent chaque année' },
  1000: { nom: 'Crue exceptionnelle', rapport: 1.6, phrase: 'une chance sur mille chaque année' },
};
const lisse = (x, pts) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x < pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0]);
  return pts.at(-1)[1];
};
/** Coefficient a de Q100 = a S^0,70 par bassin. Rend aussi si la valeur est solide (études de l'État) ou seulement indicative. */
export function coefficient(bassin, x, S) {
  if (bassin === 1) return [S > 850 ? 17.7 : 15, true]; // Agly : 2 300 m³/s à Rivesaltes
  if (bassin === 2) return [lisse(x, [[622000, 1.4], [637000, 6], [650000, 16], [660000, 17]]), x > 650000]; // Têt : 2 500 m³/s à Perpignan ; au-dessus de Serdinya, seulement les stations
  if (bassin === 3) return [S > 300 ? 31 : lisse(x, [[640000, 9], [655000, 31]]), true];
  if (bassin === 5) return [31, true];
  if (bassin === 6 || bassin === 7) return [2.2, false];
  return [17, true];
}
/** Débit de pointe (m³/s). Plafond : la plus petite de 120 S^0,6 (Amponsah et al. 2018) et Francou-Rodier K = 5,40. */
export function pointe(S, bassin, x, periode) {
  const q = coefficient(bassin, x, S)[0] * S ** 0.7 * (PERIODES[periode]?.rapport ?? periode);
  return Math.min(q, 120 * S ** 0.6, 1e6 * (S / 1e8) ** (1 - 0.54));
}
/** Durée de montée (s) : temps de réponse minimal de Marchi et al. (2010), pris une fois et demie, entre une et dix heures. */
export const montee = S => 3600 * Math.min(10, Math.max(1, 1.5 * (S <= 350 ? 0.08 * S ** 0.55 : 0.003 * S ** 1.1)));

/** Domaine deux fois plus grossier (50 m) pour l'aperçu : moyenne des altitudes, passage le plus bas des seuils, plus grand cours d'eau. */
export function demi(D) {
  const nx = D.nx >> 1,
    ny = D.ny >> 1,
    N = nx * ny,
    R = { ...D, nx, ny, dx: D.dx * 2, z: new Float32Array(N), fin: D };
  for (const c of Object.keys(D)) if (D[c] instanceof Uint8Array) R[c] = new Uint8Array(N);
  const H = (k, c, saut) => Math.max(D.z[k], D.z[k + saut]) + D[c][k] / 10;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i,
        a = 2 * j * D.nx + 2 * i,
        Q = [a, a + 1, a + D.nx, a + D.nx + 1];
      R.z[k] = (D.z[Q[0]] + D.z[Q[1]] + D.z[Q[2]] + D.z[Q[3]]) / 4;
      let g = Q[0];
      for (const q of Q) if (D.aire[q] > D.aire[g]) g = q;
      for (const c of Object.keys(D)) if (D[c] instanceof Uint8Array) R[c][k] = D[c][g];
      R.mer[k] = Q.every(q => D.mer[q]) ? 1 : 0;
      R.bati[k] = Q.reduce((s, q) => s + D.bati[q], 0) / 4;
    }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i,
        a = 2 * j * D.nx + 2 * i;
      R.est[k] = R.nord[k] = 0;
      if (i < nx - 1) {
        const c = Math.min(...[a, a + D.nx].map(q => Math.max(H(q, 'est', 1), H(q + 1, 'est', 1), D.z[q + 2])));
        R.est[k] = Math.max(0, Math.min(250, Math.round((c - Math.max(R.z[k], R.z[k + 1])) * 10)));
      }
      if (j < ny - 1) {
        const c = Math.min(...[a, a + 1].map(q => Math.max(H(q, 'nord', D.nx), H(q + D.nx, 'nord', D.nx), D.z[q + 2 * D.nx])));
        R.nord[k] = Math.max(0, Math.min(250, Math.round((c - Math.max(R.z[k], R.z[k + nx])) * 10)));
      }
      const p = (R.z[k + 1] ?? R.z[k]) - R.z[k];
      if (Math.abs(p) > 3) R.est[k] = 0;
      if (Math.abs((R.z[k + nx] ?? R.z[k]) - R.z[k]) > 3) R.nord[k] = 0;
    }
  // écoulement : la case grossière suit le cours d'eau fin jusqu'à ce qu'il la quitte
  const pas = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  for (let k = 0; k < N; k++) {
    R.dir[k] = 255;
    if (!R.aire[k]) continue;
    const i0 = k % nx,
      j0 = (k / nx) | 0,
      a = 2 * j0 * D.nx + 2 * i0;
    let g = a;
    for (const q of [a, a + 1, a + D.nx, a + D.nx + 1]) if (D.aire[q] >= D.aire[g] && D.aire[q]) g = q;
    let i = g % D.nx,
      j = (g / D.nx) | 0;
    for (let s = 0; s < 6; s++) {
      const d = D.dir[j * D.nx + i];
      if (d > 7) break;
      i += pas[d][0];
      j += pas[d][1];
      if (i < 0 || j < 0 || i >= 2 * nx || j >= 2 * ny) break;
      const u = (i >> 1) - i0,
        v = (j >> 1) - j0;
      if (u || v) {
        R.dir[k] = pas.findIndex(p => p[0] === Math.sign(u) && p[1] === Math.sign(v));
        break;
      }
    }
  }
  return R;
}

/**
 * o : { periode (clé de PERIODES ou rapport au Q100), petits : seulement les bassins de moins de tant de km² (orage local), mer : niveau de la mer (m NGF), loi, tp, rugosite (facteur) }
 */
export function crue(D, o) {
  const loi = o.loi || ((S, x, y, b) => pointe(S, b, x, o.periode)),
    base = (S, x, y) => loi(S, x, y, D.bas[Math.floor((y - D.y0) / D.dx) * D.nx + Math.floor((x - D.x0) / D.dx)]),
    seuil = o.seuil ?? Math.max(1, (D.nx * D.ny * D.dx * D.dx) / 1e6 / 150),
    R = debits(D, base, seuil, o.petits ? S => S < o.petits : undefined),
    // part du lit que le relief ne montre pas : un ruisseau plus étroit que la case est noyé dans la moyenne (on lui rend un tiers d'une décennale) ;
    // une rivière plus large que la case est bien vue, seul manque son débit d'étiage, sous la surface de l'eau au jour du vol
    L = creuse(D, R, k => { const S = aireKm2(D.aire[k]), petit = 0.15 * Math.min(1, Math.max(0, 1 - Math.log(S / 20) / Math.log(10))); return ((petit + (o.pleinBord ?? 0.01)) * R.Q[k]) / (PERIODES[o.periode]?.rapport ?? 1); }),
    n = manning(D, o.lit);
  if (o.rugosite) for (let k = 0; k < n.length; k++) n[k] *= o.rugosite;
  let grand = 0,
    kg = -1;
  for (const k of R.ordre) if (R.Q[k] > 0 && aireKm2(D.aire[k]) > grand) { grand = aireKm2(D.aire[k]); kg = k; }
  const tp = o.tp || montee(grand || 1),
    S = [];
  for (const k of R.ordre) if (R.apport[k] > 0.02) { const q = R.apport[k]; S.push({ k, q: o.debit ? t => q * o.debit(t, D.bas[k]) : t => q * hydrogramme(t, tp) }); }
  const E = creeEau({ nx: D.nx, ny: D.ny, dx: D.dx, z: L.z, est: L.est, nord: L.nord, n, mer: D.mer, niveauMer: typeof o.mer === 'function' ? o.mer : () => o.mer ?? MER_CRUE, sources: S });
  return { E, R, lit: L.z, tp, duree: o.duree || 3.2 * tp, grand, kg, pointe: kg >= 0 ? R.Q[kg] : 0 };
}
