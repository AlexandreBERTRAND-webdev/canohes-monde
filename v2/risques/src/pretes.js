// Résultats calculés d'avance (prepare/pretes.mjs) : les messages que le travailleur enverrait, rangés dans un fichier par calcul. Le travailleur les rejoue au lieu de refaire le calcul.
// Fichier : gzip de [longueur du texte, u32][texte JSON : { L: longueur de chaque plan, M: messages }][plans d'octets]. Les tableaux des messages sont remplacés par { $: genre, k: numéro du premier plan, ... }.
import { gunzip } from './calcul/grille.js';

const range = o => (Array.isArray(o) ? o.map(range) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).filter(k => o[k] !== undefined).sort().map(k => [k, range(o[k])])) : o);
/** Nom du fichier d'un calcul : dépend de tout ce qui est demandé (risque, cadre, réglages), pas du numéro de la demande. */
export function cle(P) {
  const { type, id, ...reste } = P, t = JSON.stringify(range(reste));
  let a = 0x811c9dc5, b = 0x9747b28c;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ (c + 31), 2246822519); b ^= b >>> 13; }
  return [a, b].map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

// ── nombres → plans d'octets (l'octet faible, puis les suivants) ; signe replié : 0, -1, 1, -2... ──
const plie = v => (v < 0 ? -2 * v - 1 : 2 * v), deplie = v => (v & 1 ? -(v + 1) / 2 : v / 2);
const enPlans = (V, n) => Array.from({ length: n }, (_, p) => Uint8Array.from(V, v => (v / 256 ** p) & 255));
const dePlans = (O, k, n, N) => { const V = new Int32Array(N); for (let p = 0; p < n; p++) { const o = O[k + p], f = 256 ** p; for (let i = 0; i < N; i++) V[i] += o[i] * f; } return V; };
const PLEIN = 65535; // jamais atteint (heure infinie)

export function emballe(messages) {
  const plans = [], pose = L => { const k = plans.length; plans.push(...L); return k; };
  let nx = 0, h0 = null, v0 = null, duree = 1;
  /** Relief : au centimètre, écart à la prédiction gauche + dessous - diagonale. Le lit : écart au relief. */
  const relief = z => { const V = new Int32Array(z.length), Z = Int32Array.from(z, v => Math.round(v * 100)); for (let k = 0; k < V.length; k++) { const i = k % nx; V[k] = plie(Z[k] - (k < nx ? (i ? Z[k - 1] : 0) : i ? Z[k - 1] + Z[k - nx] - Z[k - nx - 1] : Z[k - nx])); } return { $: 'relief', k: pose(enPlans(V, 3)) }; };
  const cent = a => ({ $: 'cent', k: pose(enPlans(Uint16Array.from(a, v => Math.min(65535, Math.round(v * 100))), 2)) });
  const heure = a => ({ $: 'heure', k: pose(enPlans(Uint16Array.from(a, t => (t === Infinity ? PLEIN : Math.round((t / duree) * 60000))), 2)), d: duree });
  const M = messages.map(m => {
    const { id, ...r } = m;
    if (r.type === 'domaine') {
      nx = r.D.nx; const N = nx * r.D.ny; h0 = new Uint16Array(N); v0 = new Uint8Array(N); duree = r.duree;
      return { ...r, D: { ...r.D, z: relief(r.D.z), mer: { $: 'octets', k: pose([r.D.mer]) }, officiel: r.D.officiel && { $: 'octets', k: pose([r.D.officiel]) } }, lit: { $: 'lit', k: pose(enPlans(Int32Array.from(r.lit, (v, k) => plie(Math.round(v * 100) - Math.round(r.D.z[k] * 100))), 3)) } };
    }
    if (r.type === 'image') { // écart à l'image d'avant
      const N = h0.length, a = new Uint16Array(N), b = new Uint8Array(N);
      for (let k = 0; k < N; k++) { const d = ((r.h[k] - h0[k]) << 16) >> 16; a[k] = plie(d); b[k] = r.v[k] - v0[k]; }
      h0 = r.h; v0 = r.v;
      return { ...r, h: { $: 'h', k: pose(enPlans(a, 2)) }, v: { $: 'v', k: pose([b]) } };
    }
    if (r.type === 'fin') return { ...r, max: { h: cent(r.max.h), v: cent(r.max.v), dv: cent(r.max.dv), ta: heure(r.max.ta), t30: heure(r.max.t30), deja: { $: 'octets', k: pose([r.max.deja]) } } };
    if (r.type === 'routes' && r.traces) { // tous les tracés bout à bout, au décimètre, en écarts
      const n = r.traces.map(t => t.p.length), V = [];
      for (const t of r.traces) { const q = [0, 0]; for (let i = 0; i < t.p.length; i++) { const v = Math.round(t.p[i] * 10); V.push(plie(v - q[i & 1])); q[i & 1] = v; } }
      return { ...r, traces: r.traces.map(({ p, ...t }) => ({ ...t, x: Math.round(t.x * 10) / 10, y: Math.round(t.y * 10) / 10, l: Math.round(t.l * 10) / 10 })), points: { $: 'points', n, k: pose(enPlans(V, 3)) } };
    }
    return r;
  });
  // JSON n'a pas d'infini : « ∞ »
  const texte = new TextEncoder().encode(JSON.stringify({ L: plans.map(p => p.length), M }, (_, v) => (v === Infinity ? '∞' : v))), b = new Uint8Array(4 + texte.length + plans.reduce((s, p) => s + p.length, 0));
  new DataView(b.buffer).setUint32(0, texte.length, true); b.set(texte, 4);
  let o = 4 + texte.length; for (const p of plans) { b.set(p, o); o += p.length; }
  return b;
}

/** Rend les messages un par un : une image se déplie quand on la demande. */
export async function* deballe(tampon) {
  const b = await gunzip(tampon), l = new DataView(b).getUint32(0, true), { L, M } = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, l)), (_, v) => (v === '∞' ? Infinity : v)), O = [];
  let o = 4 + l; for (const n of L) { O.push(new Uint8Array(b, o, n)); o += n; }
  if (o !== b.byteLength) throw new Error('résultat prêt incomplet');
  let nx = 0, N = 0, h0 = null, v0 = null;
  const relief = r => { const V = dePlans(O, r.k, 3, N), z = new Float32Array(N); for (let k = 0; k < N; k++) { const i = k % nx; V[k] = deplie(V[k]) + (k < nx ? (i ? V[k - 1] : 0) : i ? V[k - 1] + V[k - nx] - V[k - nx - 1] : V[k - nx]); z[k] = V[k] / 100; } return z; };
  const cent = r => Float32Array.from(dePlans(O, r.k, 2, N), v => v / 100);
  const heure = r => Float32Array.from(dePlans(O, r.k, 2, N), t => (t === PLEIN ? Infinity : (t / 60000) * r.d));
  for (const m of M) {
    if (m.type === 'domaine') { nx = m.D.nx; N = nx * m.D.ny; h0 = new Uint16Array(N); v0 = new Uint8Array(N); m.D.z = relief(m.D.z); m.D.mer = O[m.D.mer.k].slice(); m.D.officiel = m.D.officiel && O[m.D.officiel.k].slice(); { const V = dePlans(O, m.lit.k, 3, N), z = m.D.z; m.lit = Float32Array.from(V, (v, k) => (Math.round(z[k] * 100) + deplie(v)) / 100); } }
    else if (m.type === 'image') { const a = O[m.h.k], c = O[m.h.k + 1], d = O[m.v.k], h = new Uint16Array(N), v = new Uint8Array(N); for (let k = 0; k < N; k++) { h[k] = h0[k] + deplie(a[k] | (c[k] << 8)); v[k] = v0[k] + d[k]; } m.h = h0 = h; m.v = v0 = v; }
    else if (m.type === 'fin') { const x = m.max; m.max = { h: cent(x.h), v: cent(x.v), dv: cent(x.dv), ta: heure(x.ta), t30: heure(x.t30), deja: O[x.deja.k].slice() }; }
    else if (m.points) { const { n, k } = m.points, V = dePlans(O, k, 3, n.reduce((s, q) => s + q, 0)); let q = 0; m.traces.forEach((t, i) => { const p = new Float32Array(n[i]), c = [0, 0]; for (let j = 0; j < p.length; j++) p[j] = (c[j & 1] += deplie(V[q++])) / 10; t.p = p; }); delete m.points; }
    yield m;
  }
}
