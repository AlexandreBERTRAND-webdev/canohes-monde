// Crue, tempête en mer, tsunami : du domaine au bilan. Les résultats prêts ne dépendent que de ce fichier et de ce qu'il importe (prepare/empreinte.mjs) : changer le feu, les secours ou l'évacuation ne les périme pas.
// X : { carte, envoie(type, message, transferts), souffle(), actif(id) : ce calcul est-il encore demandé ?, routes(id, D, dit) : envoie les routes coupées }
import { aireKm2 } from './grille.js';
import { crue, demi, pointe, MER_CRUE } from './scenario_eau.js';
import { submersion, statique, tsunami } from './mer.js';
import { bilanEau } from './bilan.js';
import { hydrogramme } from './crue.js';
import { rivage } from './rivage.js';
import './coupees.js'; // les routes coupées sont rangées avec le résultat

const COUCHES = ['est', 'nord', 'veg', 'bati', 'dir', 'aire', 'mer', 'bas'];
const pourPage = (D, tri) => ({ x0: D.x0, y0: D.y0, nx: D.nx, ny: D.ny, dx: D.dx, z: D.z, mer: D.mer, officiel: tri ? D['t' + tri] : null, horsCarte: D.horsCarte });

/** Mer à niveau constant, projetée sur le relief comme sur les cartes de l'État : on montre la montée du niveau, pas une durée. */
async function niveau(X, id, P) {
  const { envoie } = X, D = await X.carte.domaine(...P.cadre, { couches: COUCHES, tri: P.tri ? [P.tri] : [] }), N = D.nx * D.ny, dep = 0.2, n = 24;
  if (!X.actif(id)) return;
  let lit = D.z, h = null;
  const ta = new Float32Array(N).fill(Infinity), t30 = new Float32Array(N).fill(Infinity), zero = new Float32Array(N), depart = statique(D, dep);
  for (let q = 0; q <= n; q++) {
    const s = dep + ((P.pic - dep) * q) / n;
    const r = statique(D, s, true);
    h = r.h;
    if (!q) { lit = r.z; envoie('domaine', { id, D: pourPage(D, P.tri), lit: Float32Array.from(r.z), duree: n, niveaux: [dep, P.pic] }); }
    const u = new Uint16Array(N);
    for (let k = 0; k < N; k++) { u[k] = h[k] * 100; if (h[k] > 0.05 && ta[k] === Infinity) ta[k] = q; if (h[k] > 0.3 && t30[k] === Infinity) t30[k] = q; }
    envoie('image', { id, t: q, h: u, v: new Uint8Array(N), part: q / n });
    await X.souffle();
    if (!X.actif(id)) return;
  }
  const deja = new Uint8Array(N);
  for (let k = 0; k < N; k++) if (D.mer[k] || D.veg[k] === 103 || depart.h[k] > 0.05) deja[k] = 1;
  const bilan = bilanEau(D, D, lit, h, zero, zero, ta, deja, X.carte.index, P.tri);
  for (let k = 0; k < N; k++) if (deja[k]) t30[k] = Infinity;
  envoie('fin', { id, max: { h, v: zero, dv: zero, ta, t30, deja }, bilan });
  await X.routes(id, D, k => t30[k]);
}

/** Débit changé en route : la crue choisie, multipliée par le dernier facteur ; il s'établit en dix minutes. Avant le premier changement, rien ne bouge. */
function debitDate(P) {
  const tp = P.montee * 3600;
  return t => { let f = 1; for (const q of P.debitsDates) if (t > q.t) f += (q.facteur - f) * Math.min(1, (t - q.t) / 600); return hydrogramme(t, tp) * f; };
}
/** P.reprise (reprise.js) : on repart d'un état connu ; les images d'avant le changement sont déjà dans la page, on n'envoie que la suite. */
export async function eau(X, id, P) {
  if (P.risque === 'submersion' && P.methode !== 'dynamique') return niveau(X, id, P);
  const { envoie } = X, F = await X.carte.domaine(...P.cadre, { couches: COUCHES, tri: P.tri ? [P.tri] : [] }), D = P.fin ? F : demi(F), Z = P.reprise || null;
  if (!X.actif(id)) return;
  let S;
  if (P.risque === 'crue') S = crue(D, { periode: P.periode, tp: P.montee ? P.montee * 3600 : 0, petits: P.petits || 0, mer: P.mer ?? MER_CRUE, lit: P.lit || 0.067, debit: P.debitsDates && debitDate(P), loi: P.debits ? (s, x, y, b) => (P.debits[b] ? P.debits[b].q * Math.min(1.3, (s / P.debits[b].s) ** 0.7) : pointe(s, b, x, P.periode)) : undefined });
  else if (P.risque === 'submersion') S = submersion(D, P);
  else S = tsunami(D, P);
  const { E } = S, N = D.nx * D.ny, pasImage = S.duree / (P.images || 110), infini = () => new Float32Array(N).fill(Infinity), T = Z ? Z.depart : 0;
  if (Z && Z.h.length !== N) throw new Error('État de reprise d’un autre calcul.');
  const { h: hm, v: vm, dv, ta, t30 } = Z ? Z.max : { h: new Float32Array(N), v: new Float32Array(N), dv: new Float32Array(N), ta: infini(), t30: infini() };
  const plein = []; for (let k = 0; k < N; k++) if (E.h[k] > 0.05) plein.push(k);
  const suivi = S.kg >= 0 && S.R ? { q: S.pointe, km2: S.grand, tp: S.tp } : null;
  envoie('domaine', { id, D: pourPage(D, P.tri), lit: Float32Array.from(S.lit), duree: S.duree, suivi });
  const part = () => (E.t - T) / (S.duree - T);
  let suivante = 0, juge = 0, souff = performance.now();
  /** Laisse la page parler ; rend faux quand le calcul n'est plus demandé. */
  const respire = async () => { if (performance.now() - souff > 120) { await X.souffle(); souff = performance.now(); } return X.actif(id); };
  if (Z) {
    if (T > 0) E.reprend(T, Z.h);
    while (Z.change - E.t > 1e-3) { E.avance(Math.min(60, Z.change - E.t)); if (!(await respire())) return; }
    suivante = (Math.floor(Z.change / pasImage + 1e-6) + 1) * pasImage; juge = E.t;
  }
  while (E.t < S.duree) {
    if (E.t >= suivante) { suivante += pasImage; image(); }
    E.avance();
    if (E.t >= juge) { juge += Math.max(60, pasImage / 4); for (let k = 0; k < N; k++) { const h = E.h[k]; if (h < 0.05 || D.mer[k]) continue; if (h > hm[k]) hm[k] = h; if (h > 0.1 && ta[k] === Infinity) ta[k] = E.t; if (h > 0.3 && t30[k] === Infinity) t30[k] = E.t; const v = E.vitesse(k); if (v > vm[k]) vm[k] = v; if (v * h > dv[k]) dv[k] = v * h; } }
    if (!(await respire())) return;
  }
  image();
  function image() {
    const h = new Uint16Array(N), v = new Uint8Array(N);
    for (let k = 0; k < N; k++) { h[k] = Math.min(65535, E.h[k] * 100); if (h[k] > 5) v[k] = Math.min(255, E.vitesse(k) * 10); }
    envoie('image', { id, t: E.t, h, v, part: part() }, [h.buffer, v.buffer]);
  }
  const deja = rivage(D, S.lit); // mer et son bord, étangs, lit des rivières : l'eau y est chez elle
  for (let k = 0; k < N; k++) if (D.mer[k] || D.veg[k] === 103 || aireKm2(D.aire[k]) > 20) deja[k] = 1;
  for (const k of plein) deja[k] = 1;
  const bilan = bilanEau(D, F, S.lit, hm, vm, dv, ta, deja, X.carte.index, P.tri);
  for (let k = 0; k < N; k++) if (deja[k]) t30[k] = Infinity; // t30 : heure où une route est coupée (30 cm d'eau)
  envoie('fin', { id, max: { h: hm, v: vm, dv, ta, t30, deja }, bilan, controle: { entre: E.entre, sorti: E.sorti, pas: E.pas } });
  await X.routes(id, D, k => t30[k]);
}
