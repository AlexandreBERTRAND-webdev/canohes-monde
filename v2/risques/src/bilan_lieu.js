// Le bilan du lieu choisi : la commune seule, ou la sélection seule. Le travailleur compte tout le rectangle calculé, communes voisines comprises ; ici on recompte avec les mêmes fonctions, sur les seuls bâtiments du lieu.
// Hors de src/calcul/ exprès : les résultats calculés d'avance restent valables.
import { creeCarte, BAT } from './calcul/grille.js';
import { bilanEau, bilanFeu, accordEtat } from './calcul/bilan.js';
import { seisme } from './calcul/seisme.js';
import { L, boiteDuLieu, dansLeLieu, nomDuLieu, rangDe, lis, noms } from './lieu.js';
import { contours } from './contour.js';

let grille = null;
const ouvre = () => (grille ||= (async () => {
  const lisF = async n => { const r = await fetch('risques/donnees/' + n); if (!r.ok) throw new Error(n + ' : ' + r.status); return r; };
  return creeCarte(await (await lisF('index.json')).json(), async n => (await lisF(n + '.bin')).arrayBuffer());
})().catch(e => { grille = null; throw e; }));

const caseDe = (D, x, y) => { const i = Math.floor((x - D.x0) / D.dx), j = Math.floor((y - D.y0) / D.dx); return i < 0 || j < 0 || i >= D.nx || j >= D.ny ? -1 : j * D.nx + i; };
/** Les bâtiments gardés, avec leur case dans la grille G. */
function garde(bat, G, dedans) {
  const R = [];
  for (let b = 0; b < bat.length; b += BAT.n) { if (!dedans(bat, b)) continue; const k = caseDe(G, bat[b], bat[b + 1]); if (k < 0) continue; const q = bat.slice(b, b + BAT.n); q[BAT.k] = k; R.push(...q); }
  return Float64Array.from(R);
}
/** Surface (km²) des cases de D touchées et dans le lieu. */
function surface(D, touchee) { let n = 0; for (let k = 0; k < D.nx * D.ny; k++) if (touchee(k) && dansLeLieu(D.x0 + ((k % D.nx) + 0.5) * D.dx, D.y0 + (((k / D.nx) | 0) + 0.5) * D.dx)) n++; return (n * D.dx * D.dx) / 1e6; }

/** L'heure où la vague gagne vraiment la terre : un dixième de l'étendue la plus forte. */
function arrive(serie) {
  // les bas-fonds au bord d'un étang se remplissent à leur niveau de repos dans les trois premières minutes, bien avant la vague
  const repos = Math.max(0, ...serie.filter(q => q[0] <= 180).map(q => q[1])), m = Math.max(0, ...serie.map(q => q[1]));
  return m > repos ? serie.find(q => q[1] >= repos + (m - repos) / 10)[0] : Infinity;
}
const centre = (D, k) => [D.x0 + ((k % D.nx) + 0.5) * D.dx, D.y0 + (((k / D.nx) | 0) + 0.5) * D.dx];
/** De l'eau gagne-t-elle la terre à moins de r mètres de ce point ? */
function mouillee(D, h, deja, x, y, r) { const n = Math.ceil(r / D.dx), c = caseDe(D, x, y); if (c < 0) return false; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const u = (c % D.nx) + i, v = ((c / D.nx) | 0) + j; if (u < 0 || v < 0 || u >= D.nx || v >= D.ny || Math.hypot(i, j) * D.dx > r) continue; const k = v * D.nx + u; if (!deja[k] && h[k] > 0.1) return true; } return false; }
/** Le rectangle à regarder : l'eau autour des habitants les plus touchés ; sans habitant touché, le kilomètre carré le plus inondé. null si tout est au sec. */
function zone(D, Z, h, foyer) {
  if (!Z.length) return null;
  let f = foyer; if (!f) { const G = new Map(); for (const k of Z) { const [x, y] = centre(D, k), c = Math.floor(x / 1000) * 1e5 + Math.floor(y / 1000), g = G.get(c) || G.set(c, { x: 0, y: 0, n: 0 }).get(c), p = Math.min(2, h[k]); g.x += x * p; g.y += y * p; g.n += p; } const g = [...G.values()].sort((a, b) => b.n - a.n)[0]; f = { x: g.x / g.n, y: g.y / g.n }; }
  // le plus large des cadres où l'eau occupe encore une bonne place : une vallée étroite se regarde de plus près qu'une plaine
  const C = Z.map(k => centre(D, k)), a = D.dx * D.dx; let boite = null;
  for (const r of [1200, 800, 500, 350]) {
    const P = C.filter(([x, y]) => Math.hypot(x - f.x, y - f.y) < r), bord = i => { const V = P.map(p => p[i]).sort((a, b) => a - b), q = f[i ? 'y' : 'x'], u = V.length ? V[Math.floor(V.length * 0.03)] : q, v = V.length ? V[Math.ceil(V.length * 0.97) - 1] : q, m = Math.max(40, (450 - (v - u)) / 2); return [u - m, v + m]; }, [xa, xb] = bord(0), [ya, yb] = bord(1);
    boite = [xa, ya, xb, yb]; if (P.length * a > 0.2 * (xb - xa) * (yb - ya)) break;
  }
  return boite;
}
/** La carte de l'État dans le lieu : l'accord avec le calcul, et son contour autour du lieu. { officiel, contour }, vides quand l'État n'a rien dessiné ici. */
async function etat(E, C, deja) {
  const tri = E.demande.tri; if (!tri || !E.D.officiel) return { officiel: null, contour: null };
  const [x0, y0, x1, y1] = boiteDuLieu(), F = await C.domaine(x0 - 400, y0 - 400, x1 + 400, y1 + 400, { couches: ['mer'], tri: [tri], batiments: false }), O = F['t' + tri];
  let n = 0; for (let k = 0; k < O.length; k++) if (O[k] && !F.mer[k] && dansLeLieu(...centre(F, k))) n++;
  return n < 40 ? { officiel: null, contour: null } : { officiel: accordEtat(E.D, F, E.lit, E.max.h, deja, O, dansLeLieu, 0), contour: contours(F, k => O[k] > 0) };
}
/** Le quartier de 200 m où le séisme abîme le plus de logements, au plus près du centre du lieu. Un quartier, jamais une maison. */
function quartierTouche(E, D) {
  const c = L.selection || L.commune; let b = null, note = -1e9;
  for (let k = 0; k < E.seisme.classe.length; k++) { const q = E.seisme.classe[k]; if (!q) continue; const [x, y] = centre(D, k), n = q * 1e6 - Math.hypot(x - c.x, y - c.y); if (n > note && dansLeLieu(x, y)) { note = n; b = { x, y }; } }
  return b;
}

/** E : l'état de la simulation finie. Rend le même objet que le bilan du travailleur, limité au lieu, avec son nom ; null si ce risque ne se compte pas par lieu. */
export async function decompte(E) {
  if (!E.bilan && !E.seisme) return null;
  await lis();
  const D = E.D, S = L.selection, nom = nomDuLieu(), rang = rangDe(L.commune), [x0, y0, x1, y1] = boiteDuLieu(), C = await ouvre(),
    // les bâtiments d'une commune se reconnaissent à leur numéro de commune ; ceux d'une sélection, à leur place
    F = await C.domaine(x0 - 50, y0 - 50, x1 + 50, y1 + 50, { couches: ['mer'] }), dedans = S ? (B, b) => dansLeLieu(B[b], B[b + 1]) : (B, b) => B[b + BAT.commune] === rang,
    index = { etablissements: C.index.etablissements.filter(e => (S ? dansLeLieu(e[2], e[3]) : e[4] === rang)) };
  if (E.seisme) {
    F.bat = garde(F.bat, F, dedans);
    const T = [...seisme(F, E.demande.source).communes.values()], r = { nom, log: 0, bas: 0, haut: 0, popBas: 0, popHaut: 0, I: 0 };
    for (const t of T) { r.log += t.log; r.bas += t.bas; r.haut += t.haut; r.popBas += t.popBas; r.popHaut += t.popHaut; r.I += t.I * t.log; }
    const k = caseDe(D, (x0 + x1) / 2, (y0 + y1) / 2); r.I = r.log ? r.I / r.log : k >= 0 ? E.seisme.I[k] : 0; r.foyer = quartierTouche(E, D); return r;
  }
  if (E.feu) {
    const Z = { ...D, bat: garde(F.bat, D, dedans) }, V = new Float32Array(D.nx * D.ny), f = E.feu, t = q => ({ t: q, I: f.I, L: f.L, type: V });
    const b = bilanFeu(Z, t(f.t), E.duree, index), ha = q => surface(D, k => q[k] <= E.duree) * 100, a = ha(f.t), c = ha(f.autre);
    return { ...b, nom, ha: a, ha1: surface(D, k => f.t[k] <= 3600) * 100, Lmax: E.bilan.Lmax, Imax: E.bilan.Imax, prudent: { ha: a }, severe: { ha: c } };
  }
  F.bat = garde(F.bat, F, dedans);
  const m = E.max, deja = m.deja || E.plein, zero = new Float32Array(D.nx * D.ny), b = bilanEau(D, F, E.lit, m.h, zero, m.dv || zero, m.ta || zero, deja, index, null), a = (D.dx * D.dx) / 1e6, Z = [];
  for (let k = 0; k < deja.length; k++) if (!deja[k] && m.h[k] > 0.1 && dansLeLieu(...centre(D, k))) Z.push(k);
  const serie = E.images.map(q => { let n = 0; for (const k of Z) if (q.h[k] > 10) n++; return [q.t, n * a]; }), c = await etat(E, C, deja), plages = (await noms('Plage')).filter(p => dansLeLieu(p.x, p.y) || p.commune === L.commune.n && !S).filter(p => mouillee(D, m.h, deja, p.x, p.y, 125)).map(p => p.nom);
  // un tsunami part du large : ce qui se mouille au bord avant lui n'est que la mer qui se met en place au début du calcul
  if (E.scenario.danger.type === 'tsunami') { b.arrivee = arrive(serie); if (b.premier < b.arrivee) b.premier = b.arrivee; }
  return { ...b, nom, km2: Z.length * a, serie, zone: zone(D, Z, m.h, b.foyer), plages, ...c };
}
