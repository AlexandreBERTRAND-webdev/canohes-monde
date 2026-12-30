// Ce que le scénario touche : habitants, logements, établissements, surfaces. Population : répartition des chiffres INSEE par logement, c'est une estimation.
import { BAT } from './grille.js';

/** Danger pour une personne (seuils UNSW, Smith et al. 2014) : 0 aucun, 1 gênant, 2 enfants et voitures, 3 adultes, 4 bâtiments menacés. */
export function danger(h, dv) {
  if (h < 0.05) return 0;
  if (h > 3 || dv > 1.5) return 4;
  if (h > 1.2 || dv > 0.6) return 3;
  if (h > 0.3 || dv > 0.3) return 2;
  return 1;
}
const TYPES = { ecole: 'École', college: 'Collège', lycee: 'Lycée', universite: 'Université', hopital: 'Hôpital ou clinique', retraite: 'Maison de retraite', handicap: 'Accueil de personnes handicapées', camping: 'Camping', pompiers: 'Caserne de pompiers', gendarmerie: 'Gendarmerie', mairie: 'Mairie', salle: 'Salle', hebergement: 'Hébergement', voyageurs: 'Aire d’accueil', epuration: 'Station d’épuration' };
export const nomType = t => TYPES[t] || t;

const caseDe = (D, x, y) => { const i = Math.floor((x - D.x0) / D.dx), j = Math.floor((y - D.y0) / D.dx); return i < 0 || j < 0 || i >= D.nx || j >= D.ny ? -1 : j * D.nx + i; };

/** Lieu à regarder dans une commune : le carré de 200 m où le plus d'habitants sont touchés. */
function foyer(m) { let b = null; for (const f of m.values()) if (!b || f.n > b.n) b = f; return b && { x: b.x / b.n, y: b.y / b.n }; }
const ajoute = (m, x, y, n) => { const c = Math.floor(x / 200) * 1e5 + Math.floor(y / 200), f = m.get(c) || m.set(c, { x: 0, y: 0, n: 0 }).get(c); f.x += x * n; f.y += y * n; f.n += n; };

/** Hauteur d'eau au-dessus du sol fin (25 m) : la cote du calcul moins le relief. (x, y) → [hauteur, case du calcul]. */
const auSol = (D, F, lit, hm) => (x, y) => { const k = caseDe(D, x, y), f = caseDe(F, x, y); if (k < 0 || f < 0 || hm[k] < 0.05) return [0, k]; return [Math.max(0, lit[k] + hm[k] - F.z[f]), k]; };
/**
 * Accord avec la carte de l'État (O : classes 0 à 4 sur la grille F), hors mer, étangs et lit des rivières. dans(x, y) : limite le compte à un lieu.
 * Rend { km2 de l'État, accord, retrouve : part de sa zone que le calcul retrouve, enTrop, classe : hauteurs justes à une classe près }, ou null si l'État ne dessine presque rien ici (moins de `mini` cases de 25 m).
 */
export function accordEtat(D, F, lit, hm, deja, O, dans = null, mini = 500) {
  const eau = auSol(D, F, lit, hm); let vp = 0, fp = 0, fn = 0, pres = 0;
  for (let j = 0; j < F.ny; j++) for (let i = 0; i < F.nx; i++) {
    const f = j * F.nx + i, x = F.x0 + (i + 0.5) * F.dx, y = F.y0 + (j + 0.5) * F.dx; if (F.mer[f]) continue;
    const [h, k] = eau(x, y); if (k < 0 || deja[k]) continue;
    const a = h > 0.1, o = O[f] > 0; if ((!a && !o) || (dans && !dans(x, y))) continue;
    if (a && o) { vp++; const c = h < 0.5 ? 1 : h < 1 ? 2 : h < 2 ? 3 : 4; if (Math.abs(c - O[f]) <= 1) pres++; } else if (a) fp++; else fn++;
  }
  return vp + fn > mini ? { accord: vp / (vp + fp + fn), retrouve: vp / (vp + fn), enTrop: fp / (vp + fp || 1), classe: pres / (vp || 1), km2: ((vp + fn) * F.dx * F.dx) / 1e6 } : null;
}
/**
 * F : domaine à 25 m (relief et bâtiments), lit et maxima sur le domaine de calcul D. Les totaux valent pour tout le rectangle calculé, communes voisines comprises :
 * à l'écran, seul le compte d'une commune se lit. `communes` : [{ c : rang de la commune, pop, popHaut, log, bat, foyer }], la plus touchée d'abord ; chaque bâtiment compte dans la sienne et nulle part ailleurs.
 */
export function bilanEau(D, F, lit, hm, vm, dv, ta, deja, index, tri) {
  const B = F.bat, r = { pop: 0, log: 0, bat: 0, popHaut: 0, niveaux: [0, 0, 0, 0, 0], km2: 0, classes: [0, 0, 0, 0], etablissements: [], sansEtage: 0, premier: Infinity };
  const C = new Map(), eau = auSol(D, F, lit, hm);
  for (let b = 0; b < B.length; b += BAT.n) {
    const [h, k] = eau(B[b], B[b + 1]);
    if (h < 0.1) continue;
    const d = danger(h, dv[k]), pop = B[b + BAT.pop], c = B[b + BAT.commune]; let q = C.get(c); if (!q) C.set(c, (q = { c, pop: 0, popHaut: 0, log: 0, bat: 0, M: new Map() }));
    r.bat++; r.log += B[b + BAT.log]; r.pop += pop; r.niveaux[d] += pop;
    q.bat++; q.log += B[b + BAT.log]; q.pop += pop;
    if (pop) ajoute(q.M, B[b], B[b + 1], pop * Math.min(2, h));
    if (h > 1) { r.popHaut += pop; q.popHaut += pop; }
    if (h > 1 && B[b + BAT.etages] === 1) r.sansEtage += pop;
    if (pop && ta[k] < r.premier) r.premier = ta[k];
  }
  r.communes = [...C.values()].map(({ M, ...q }) => ({ ...q, foyer: foyer(M) })).sort((a, b) => b.pop - a.pop || b.bat - a.bat);
  r.foyer = r.communes[0]?.foyer || null; // un compte limité à un lieu n'a qu'une commune : c'est là qu'il faut regarder
  const s = (D.dx * D.dx) / 1e6;
  for (let k = 0; k < hm.length; k++) if (!deja[k] && hm[k] > 0.1) { r.km2 += s; r.classes[hm[k] < 0.5 ? 0 : hm[k] < 1 ? 1 : hm[k] < 2 ? 2 : 3] += s; }
  for (const e of index.etablissements) { const [h, k] = eau(e[2], e[3]); if (h > 0.1) r.etablissements.push({ type: e[0], nom: e[1], x: e[2], y: e[3], h, t: ta[k] }); }
  r.etablissements.sort((a, b) => a.t - b.t);
  if (tri && F['t' + tri]) { const o = accordEtat(D, F, lit, hm, deja, F['t' + tri]); if (o) r.officiel = o; }
  return r;
}
export function bilanFeu(D, S, duree, index) {
  const r = { ha: 0, pop: 0, log: 0, bat: 0, etablissements: [], premier: Infinity, vmax: 0, Imax: 0, Lmax: 0, cimes: 0, ha1: 0, ha3: 0 }, N = D.nx * D.ny, a = (D.dx * D.dx) / 1e4;
  for (let k = 0; k < N; k++) if (S.t[k] <= duree) { r.ha += a; if (S.t[k] <= 3600) r.ha1 += a; if (S.t[k] <= 10800) r.ha3 += a; if (S.type[k]) r.cimes += a; if (S.I[k] > r.Imax) r.Imax = S.I[k]; if (S.L[k] > r.Lmax) r.Lmax = S.L[k]; }
  // un bâtiment est exposé si le feu passe à moins de 100 m : distance de l'obligation de débroussailler quand le maire l'étend
  const m = Math.ceil(100 / D.dx), expose = new Float32Array(N).fill(Infinity);
  for (let k = 0; k < N; k++) if (S.t[k] <= duree) { const i = k % D.nx, j = (k / D.nx) | 0; for (let y = Math.max(0, j - m); y <= Math.min(D.ny - 1, j + m); y++) for (let x = Math.max(0, i - m); x <= Math.min(D.nx - 1, i + m); x++) { const q = y * D.nx + x; if (S.t[k] < expose[q] && (x - i) ** 2 + (y - j) ** 2 <= m * m) expose[q] = S.t[k]; } }
  const B = D.bat;
  for (let b = 0; b < B.length; b += BAT.n) { const t = expose[B[b + BAT.k]]; if (t === Infinity) continue; r.bat++; r.log += B[b + BAT.log]; r.pop += B[b + BAT.pop]; if (B[b + BAT.pop] && t < r.premier) r.premier = t; }
  for (const e of index.etablissements) { const k = caseDe(D, e[2], e[3]); if (k >= 0 && expose[k] < Infinity) r.etablissements.push({ type: e[0], nom: e[1], x: e[2], y: e[3], t: expose[k] }); }
  r.etablissements.sort((x, y) => x.t - y.t);
  return r;
}
