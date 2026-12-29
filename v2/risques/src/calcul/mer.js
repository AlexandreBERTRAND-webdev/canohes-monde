// Submersion marine (tempête) et tsunami.
import { creeEau } from './eau.js';
import { creeVague } from './vague.js';
import { manning } from './crue.js';
import { aireKm2, DI, DJ } from './grille.js';

/** Étangs et ports : déjà pleins au départ, au niveau de la mer. */
const etang = (D, k, repos, z) => (!D.mer[k] && z[k] < repos && (D.veg[k] === 103 || z[k] < D.z[k]) ? repos - z[k] : 0);

/** Graus et embouchures : le passage entre la mer et l'étang, ou le bas d'une rivière, est plus étroit qu'une case. On l'ouvre à un mètre sous la mer le long du cours d'eau. */
function graus(D, z, est, nord) {
  const ouvre = k => { if (k < 0 || k >= z.length || D.z[k] > 2.5) return; z[k] = Math.min(z[k], -1); est[k] = nord[k] = -1e9; if (k % D.nx) est[k - 1] = -1e9; if (k >= D.nx) nord[k - D.nx] = -1e9; };
  for (let k = 0; k < z.length; k++) {
    if (!D.aire[k] || aireKm2(D.aire[k]) < 5 || D.mer[k] || D.z[k] > 2.5) continue;
    ouvre(k);
    const d = D.dir[k];
    if (d < 8 && DI[d] && DJ[d]) ouvre(k + DI[d]); // le calcul ne passe pas en diagonale
  }
}
const cretes = (D, z) => [D.est, D.nord].map((c, a) => { const r = new Float32Array(z.length), s = a ? D.nx : 1; for (let k = 0; k < r.length; k++) r[k] = c[k] ? Math.max(D.z[k], D.z[k + s] ?? -1e9) + c[k] / 10 : -1e9; return r; });

/** Tempête : la mer monte en demi-sinus autour du niveau moyen puis redescend. pic : niveau au rivage (m NGF), vagues comprises. duree : temps au-dessus de la moitié de la surcote (h). */
export function submersion(D, { pic, duree = 12, repos = 0.2 }) {
  const n = manning(D), z = Float32Array.from(D.z), [est, nord] = cretes(D, z);
  graus(D, z, est, nord);
  const T = duree * 3600 * 2, niveau = t => repos + (pic - repos) * Math.sin(Math.PI * Math.min(1, Math.max(0, t / T))) ** 2;
  const E = creeEau({ nx: D.nx, ny: D.ny, dx: D.dx, z, est, nord, n, mer: D.mer, niveauMer: niveau, bord: 'ferme' });
  E.remplis(k => etang(D, k, repos, z) || (D.mer[k] ? E.h[k] : 0));
  return { E, lit: z, duree: T, niveau };
}

/** Carte à niveau constant, comme les cartes réglementaires : tout ce qui est plus bas que la mer et relié à elle est sous l'eau, sans tenir compte du temps. C'est le majorant. */
export function statique(D, pic) {
  const z = Float32Array.from(D.z), [est, nord] = cretes(D, z), N = z.length, h = new Float32Array(N), vu = new Uint8Array(N), P = [];
  graus(D, z, est, nord);
  for (let k = 0; k < N; k++) if (D.mer[k]) { vu[k] = 1; P.push(k); }
  while (P.length) {
    const k = P.pop(), i = k % D.nx;
    for (const [m, s, ok] of [[k + 1, est[k], i < D.nx - 1], [k - 1, est[k - 1], i > 0], [k + D.nx, nord[k], k < N - D.nx], [k - D.nx, nord[k - D.nx], k >= D.nx]]) if (ok && !vu[m] && z[m] < pic && !(s >= pic)) { vu[m] = 1; P.push(m); }
  }
  for (let k = 0; k < N; k++) if (vu[k]) h[k] = Math.max(0, pic - z[k]);
  return { h, z };
}

/** Tsunami : la houle entre par le bord est du calcul. hauteur : amplitude au large (m), periode (min), creux : la mer se retire d'abord. */
export function tsunami(D, { hauteur, periode, creux = false, repos = 0.2, vagues = 3 }) {
  const n = new Float32Array(D.nx * D.ny).fill(0.025), m = manning(D), z = Float32Array.from(D.z);
  for (let k = 0; k < n.length; k++) if (!D.mer[k]) n[k] = m[k];
  graus(D, z, new Float32Array(z.length), new Float32Array(z.length));
  const T = periode * 60, s = creux ? -1 : 1, onde = t => { if (t < 0 || t > T * vagues) return repos; const env = Math.min(1, t / (T * 0.25)) * (1 - (t / (T * vagues)) * 0.6); return repos + s * hauteur * env * Math.sin((2 * Math.PI * t) / T); };
  const E = creeVague({ nx: D.nx, ny: D.ny, dx: D.dx, z, n, bords: { e: onde } });
  for (let k = 0; k < z.length; k++) E.h[k] = D.mer[k] ? Math.max(0, repos - z[k]) : etang(D, k, repos, z);
  return { E, lit: z, duree: Math.max(1.25, (vagues * periode) / 60 + 0.75) * 3600, niveau: onde };
}
