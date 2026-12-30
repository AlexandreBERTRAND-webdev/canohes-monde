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

/** Lieu à regarder : le carré de 200 m où le plus d'habitants sont touchés. */
function foyer(m) { let b = null; for (const f of m.values()) if (!b || f.n > b.n) b = f; return b && { x: b.x / b.n, y: b.y / b.n }; }
const ajoute = (m, x, y, n) => { const c = Math.floor(x / 200) * 1e5 + Math.floor(y / 200), f = m.get(c) || m.set(c, { x: 0, y: 0, n: 0 }).get(c); f.x += x * n; f.y += y * n; f.n += n; };

/** F : domaine à 25 m (relief et bâtiments), lit et maxima sur le domaine de calcul D. */
export function bilanEau(D, F, lit, hm, vm, dv, ta, deja, index, tri) {
  const B = F.bat, r = { pop: 0, log: 0, bat: 0, popHaut: 0, niveaux: [0, 0, 0, 0, 0], km2: 0, classes: [0, 0, 0, 0], etablissements: [], sansEtage: 0, premier: Infinity };
  const M = new Map();
  /** hauteur au-dessus du sol fin : la cote du calcul moins le relief à 25 m */
  const eau = (x, y) => { const k = caseDe(D, x, y), f = caseDe(F, x, y); if (k < 0 || f < 0 || hm[k] < 0.05) return [0, k]; return [Math.max(0, lit[k] + hm[k] - F.z[f]), k]; };
  for (let b = 0; b < B.length; b += BAT.n) {
    const [h, k] = eau(B[b], B[b + 1]);
    if (h < 0.1) continue;
    const d = danger(h, dv[k]);
    r.bat++; r.log += B[b + BAT.log]; r.pop += B[b + BAT.pop]; r.niveaux[d] += B[b + BAT.pop];
    if (B[b + BAT.pop]) ajoute(M, B[b], B[b + 1], B[b + BAT.pop] * Math.min(2, h));
    if (h > 1) r.popHaut += B[b + BAT.pop];
    if (h > 1 && B[b + BAT.etages] === 1) r.sansEtage += B[b + BAT.pop];
    if (B[b + BAT.pop] && ta[k] < r.premier) r.premier = ta[k];
  }
  const s = (D.dx * D.dx) / 1e6;
  for (let k = 0; k < hm.length; k++) if (!deja[k] && hm[k] > 0.1) { r.km2 += s; r.classes[hm[k] < 0.5 ? 0 : hm[k] < 1 ? 1 : hm[k] < 2 ? 2 : 3] += s; }
  for (const e of index.etablissements) { const [h, k] = eau(e[2], e[3]); if (h > 0.1) r.etablissements.push({ type: e[0], nom: e[1], x: e[2], y: e[3], h, t: ta[k] }); }
  r.etablissements.sort((a, b) => a.t - b.t);
  r.foyer = foyer(M);
  // accord avec la carte de l'État, à 25 m, hors lit mineur
  if (tri && F['t' + tri]) {
    const O = F['t' + tri]; let vp = 0, fp = 0, fn = 0, pres = 0, n = 0;
    for (let j = 0; j < F.ny; j++) for (let i = 0; i < F.nx; i++) { const f = j * F.nx + i; if (F.mer[f]) continue; const [h, k] = eau(F.x0 + (i + 0.5) * F.dx, F.y0 + (j + 0.5) * F.dx); if (k < 0 || deja[k]) continue; const a = h > 0.1, o = O[f] > 0; if (a && o) { vp++; n++; const c = h < 0.5 ? 1 : h < 1 ? 2 : h < 2 ? 3 : 4; if (Math.abs(c - O[f]) <= 1) pres++; } else if (a) fp++; else if (o) fn++; }
    if (vp + fn > 500) r.officiel = { accord: vp / (vp + fp + fn), retrouve: vp / (vp + fn), enTrop: fp / (vp + fp), classe: pres / (n || 1), km2: ((vp + fn) * F.dx * F.dx) / 1e6 };
  }
  return r;
}
/** L'heure du scénario où tombe t : 0 pour la première heure. */
export const rangHeure = t => Math.max(0, Math.ceil(t / 3600) - 1);
/** Chaque heure compte aussi les précédentes. */
export const cumule = H => { for (let h = 1; h < H.length; h++) for (const c of ['ha', 'pop', 'bat']) H[h][c] += H[h - 1][c]; return H; };
/** heures : ce qui est atteint à la fin de chaque heure, depuis le début : [{ t, ha, pop, bat }]. */
export function bilanFeu(D, S, duree, index) {
  const r = { ha: 0, pop: 0, log: 0, bat: 0, etablissements: [], premier: Infinity, vmax: 0, Imax: 0, Lmax: 0, cimes: 0, heures: Array.from({ length: Math.max(1, Math.ceil(duree / 3600)) }, (_, h) => ({ t: Math.min(duree, (h + 1) * 3600), ha: 0, pop: 0, bat: 0 })) }, N = D.nx * D.ny, a = (D.dx * D.dx) / 1e4;
  for (let k = 0; k < N; k++) if (S.t[k] <= duree) { r.ha += a; r.heures[rangHeure(S.t[k])].ha += a; if (S.type[k]) r.cimes += a; if (S.I[k] > r.Imax) r.Imax = S.I[k]; if (S.L[k] > r.Lmax) r.Lmax = S.L[k]; }
  // un bâtiment est exposé si le feu passe à moins de 100 m : distance de l'obligation de débroussailler quand le maire l'étend
  const m = Math.ceil(100 / D.dx), expose = new Float32Array(N).fill(Infinity);
  for (let k = 0; k < N; k++) if (S.t[k] <= duree) { const i = k % D.nx, j = (k / D.nx) | 0; for (let y = Math.max(0, j - m); y <= Math.min(D.ny - 1, j + m); y++) for (let x = Math.max(0, i - m); x <= Math.min(D.nx - 1, i + m); x++) { const q = y * D.nx + x; if (S.t[k] < expose[q] && (x - i) ** 2 + (y - j) ** 2 <= m * m) expose[q] = S.t[k]; } }
  const B = D.bat;
  for (let b = 0; b < B.length; b += BAT.n) { const t = expose[B[b + BAT.k]]; if (t === Infinity) continue; r.bat++; r.log += B[b + BAT.log]; r.pop += B[b + BAT.pop]; const h = r.heures[rangHeure(t)]; h.bat++; h.pop += B[b + BAT.pop]; if (B[b + BAT.pop] && t < r.premier) r.premier = t; }
  cumule(r.heures);
  for (const e of index.etablissements) { const k = caseDe(D, e[2], e[3]); if (k >= 0 && expose[k] < Infinity) r.etablissements.push({ type: e[0], nom: e[1], x: e[2], y: e[3], t: expose[k] }); }
  r.etablissements.sort((x, y) => x.t - y.t);
  return r;
}
