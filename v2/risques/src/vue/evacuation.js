// L'évacuation sur la carte : les routes qui portent du monde (plus larges quand le flux est plus fort), les files supposées, les lieux d'accueil, les gens bloqués, et les marcheurs quand on part à pied.
// Tout se dessine sur la toile de carte.js, d'après l'heure montrée seulement : revenir à une heure redonne la même image.
import { E, R } from '../simulation.js';
import * as carte from './carte.js';
import { solo, bon, lieuxDe, versHauteur, zonesDe } from '../evacuer.js';
import { delaiDepart } from '../calcul/evacuation.js';
import { rond } from '../ui/textes.js';
import { B } from '../bus.js';
import { L } from '../lieu.js';

export const INDIGO = '#3a2ea8', NOIR = '#14181c', ACCUEIL = '#6b3a00';
const FILE = 3; // voitures à l'arrêt à partir desquelles on parle de file
let montre = false, ouvert = false, m0 = null, lignes = [], tVu = -1, prochain = 0;
export const visible = oui => { if (oui === undefined) return montre; montre = oui; carte.salit(); B.emet('carte'); };
/** Le résultat dont on montre l'évacuation : celui de la carte, ou la demande faite sans danger. */
export const courant = () => (E.etat === 'fini' ? R[E.nom] : E.etat === 'repos' ? solo : null);
const actif = () => { const r = courant(); return montre && r?.scenario && bon(r) ? r : null; };
/** Sans ordre donné, il n'y a pas d'heure à montrer : la minute la plus chargée. */
function pire(m) { if (m.pire !== undefined) return m.pire; const T = m.trafic; let b = 0, q = -1; if (T) for (let k = 0; k < T.nm; k++) { let s = 0; for (let i = 0; i < T.routes.length; i++) s += T.file[i * T.nm + k] + T.flux[i * T.nm + k] * 0.01; if (s > q) { q = s; b = k; } } return (m.pire = T ? (T.m0 + b) * 60 : m.debut + 600); }
export const heure = r => (r.fictif ? pire(r.evac) : E.t);

function prepare(r) {
  if (m0 === r.evac) return; m0 = r.evac; prochain = 0; const T = r.evac.trafic;
  lignes = T ? T.routes.map((q, i) => ({ q, i, l: carte.seme(Array.from(q.p, (v, k) => v + (k % 2 ? q.y : q.x)), 40, false) })) : (r.evac.chemins || []).slice(0, 120).map(c => ({ c, l: carte.seme(c.xy, 40, false) }));
}
/** Voitures par heure entrées sur la route (sur cinq minutes) et voitures à l'arrêt, à l'heure t. */
export function etatRoute(T, i, t) { const k = Math.floor(t / 60) - T.m0; if (k < 0) return [0, 0]; let s = 0, n = 0; for (let j = Math.max(0, k - 2); j <= Math.min(T.nm - 1, k + 2); j++) { s += T.flux[i * T.nm + j]; n++; } return [n ? (s * 60) / n : 0, k < T.nm ? T.file[i * T.nm + k] : 0]; }
/** Les marcheurs d'un chemin à l'heure t : cinq départs, du plus rapide au plus lent. */
function marcheurs(c, m, prep, t) { const L = [], n = c.h.length; for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) { const s = t - c.ordre - delaiDepart(u, prep); if (s < 0 || t - s > c.abri || s >= c.h[n - 1]) continue; let a = 0, b = n - 1; while (b - a > 1) { const q = (a + b) >> 1; if (c.h[q] <= s) a = q; else b = q; } const f = (s - c.h[a]) / (c.h[b] - c.h[a] || 1); L.push([c.xy[2 * a] + (c.xy[2 * b] - c.xy[2 * a]) * f, c.xy[2 * a + 1] + (c.xy[2 * b + 1] - c.xy[2 * a + 1]) * f]); } return L; }
globalThis.__EV = { get r() { return courant(); }, get visible() { return montre; }, heure: () => heure(courant()), routes: t => { const r = actif(); if (!r?.evac.trafic) return []; const T = r.evac.trafic; return T.routes.map((q, i) => { const [v, f] = etatRoute(T, i, t ?? heure(r)); return { e: q.e, nom: q.nom, v, f, capacite: q.capacite, x: q.x + q.p[0], y: q.y + q.p[1] }; }); } };

const flecheDe = (g, a, b, c) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1) return; const u = (b[0] - a[0]) / l, v = (b[1] - a[1]) / l, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; g.beginPath(); g.moveTo(x + u * 7, y + v * 7); g.lineTo(x - u * 5 - v * 6, y - v * 5 + u * 6); g.lineTo(x - u * 5 + v * 6, y - v * 5 - u * 6); g.closePath(); g.fillStyle = c; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke(); };
const enJeu = r => (E.etat !== 'fini' || r.fictif ? true : E.t >= r.evac.debut);
const calque = {
  lignes({ g, trait, projette, sol }) {
    const r = actif(); if (!r || !enJeu(r)) return; prepare(r); const t = heure(r), T = r.evac.trafic;
    if (!T) { for (const { l } of lignes) trait(l, INDIGO, 4, [10, 5]); return; }
    const vus = []; for (const q of lignes) { const [v, f] = etatRoute(T, q.i, t); if (v >= 20 || f >= FILE) vus.push([q, v, f]); }
    for (const [q, v, f] of vus.sort((a, b) => a[1] - b[1])) { const e = Math.min(9, 2.5 + v / 130); if (f >= FILE) { trait(q.l, NOIR, Math.max(6, e)); trait(q.l, '#fff', 2, [6, 7], NOIR); } else trait(q.l, INDIGO, e); }
    let n = 0; const pris = []; for (const [q, v] of vus.reverse()) { // le sens du flux, sur les routes assez longues à l'écran
      if (n >= 40 || v < 20) break; const { x, y } = q.l, k = x.length >> 1; if (k < 1) continue; const a = projette(x[k - 1], y[k - 1], sol(x[k - 1], y[k - 1]) + 2), b = projette(x[k], y[k], sol(x[k], y[k]) + 2); if (!a || !b || pris.some(p => Math.hypot(p[0] - a[0], p[1] - a[1]) < 70)) continue; pris.push(a); n++; q.q.sens > 0 ? flecheDe(g, a, b, INDIGO) : flecheDe(g, b, a, INDIGO);
    }
  },
  dessine(o) {
    const { g, projette, sol } = o, r0 = courant(), places = [], mot = (t, x, y, ...s) => { // un mot qui en recouvrirait un autre ne s'écrit pas : s'approcher le montre
      const l = t.length * 4.3; if (places.some(p => Math.abs(p[0] - x) < p[2] + l && Math.abs(p[1] - y) < 17)) return; places.push([x, y, l]); o.mot(t, x, y, ...s); }; if (!montre || !r0?.scenario) return; const r = actif(), pose = (x, y) => projette(x, y, sol(x, y) + 3), t = r && heure(r), T = r?.evac.trafic;
    if (!versHauteur(r0)) (r0.lieuxEvac || lieuxDe(r0)).forEach((d, i) => { const q = pose(d.x, d.y); if (!q) return; const [x, y] = q; g.beginPath(); g.moveTo(x - 13, y - 1); g.lineTo(x, y - 14); g.lineTo(x + 13, y - 1); g.lineTo(x + 9, y - 1); g.lineTo(x + 9, y + 11); g.lineTo(x - 9, y + 11); g.lineTo(x - 9, y - 1); g.closePath(); g.fillStyle = ACCUEIL; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke(); mot(d.nom, x, y - 26, 14, ACCUEIL, 700); const n = r?.evac.sims.retenu.parLieu?.[i]; if (n >= 1) mot(`${rond(n)} personnes à la fin${d.places ? `, ${rond(d.places[1])} places` : ''}`, x, y + 25, 14, ACCUEIL, 700); });
    if (!r || !enJeu(r)) return;
    if (r.evac.chemins) for (const c of r.evac.chemins) for (const [x, y] of marcheurs(c, r.evac, r.scenario.population.preparation * 60, t)) { const q = pose(x, y); if (!q) continue; g.beginPath(); g.arc(q[0], q[1], 3.5, 0, 7); g.fillStyle = INDIGO; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#fff'; g.stroke(); }
    if (T) { const F = lignes.map(l => [l, etatRoute(T, l.i, t)[1]]).filter(q => q[1] >= 10).sort((a, b) => b[1] - a[1]), pris = []; for (const [{ l }, f] of F) { if (pris.length >= 3) break; const k = l.x.length >> 1, q = pose(l.x[k], l.y[k]); if (!q || pris.some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < 150)) continue; pris.push(q); mot(`File supposée : ${rond(f)} voitures`, q[0], q[1] - 16, 14, NOIR, 700); } }
    const croix = []; for (const [b, n] of r.evac.bloques.map(b => [b, b.L.reduce((s, [q, p]) => s + (r.fictif || q <= t ? p : 0), 0)]).sort((a, b) => b[1] - a[1])) { const q = n >= 1 && pose(b.x, b.y); if (!q) continue; g.beginPath(); g.arc(q[0], q[1], 12, 0, 7); g.fillStyle = NOIR; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 3; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(q[0] - 5, q[1] - 5 * s); g.lineTo(q[0] + 5, q[1] + 5 * s); g.stroke(); } croix.push([q, n]); }
    for (const [q, n] of croix) mot(`Bloqués : ${rond(n)}`, q[0], q[1] + 23, 14, NOIR, 700); // après toutes les croix, qui sinon les couvriraient
  },
  legende() {
    const r = actif(); if (!r) return []; const X = [];
    if (r.evac.trafic) X.push([`voitures qui partent${r.fictif ? ', à l’heure la plus chargée' : ''}`, INDIGO, 'plein'], ['file supposée', NOIR, 'trait']); else X.push(['chemin à pied', INDIGO, 'trait']);
    if (!versHauteur(r)) X.push(['lieu d’accueil', ACCUEIL, 'point']); if (r.evac.bloques.length) X.push(['personnes bloquées', NOIR, 'point']); return X;
  },
};
carte.calques.push(calque);
export function maj(t) {
  if (!ouvert && courant()?.evac?.sims && !courant().fictif) { ouvert = true; visible(true); } // un ordre donné depuis le déroulé se voit aussi
  const r = actif(); if (!r) { if (m0) { m0 = null; lignes = []; carte.salit(); } return; }
  if (E.t !== tVu || m0 !== r.evac) { tVu = E.t; prepare(r); carte.salit(); }
  if (t > prochain) { prochain = t + 2000; for (const { l } of lignes) carte.poseAltitudes(l); }
}
/** Cadre la zone, les routes chargées et les lieux d'accueil. */
export function voir() {
  const r = actif(); if (!r) return; prepare(r); const X = [], Y = [], met = (x, y) => { X.push(x); Y.push(y); }; for (const { l } of lignes) for (let k = 0; k < l.x.length; k++) met(l.x[k], l.y[k]);
  if (!versHauteur(r)) for (const d of r.lieuxEvac) met(d.x, d.y); for (const z of zonesDe(r)) if (z.x) met(z.x, z.y); if (!X.length) return carte.voirCommune();
  const b = [X, Y].map(V => [V.reduce((a, v) => Math.min(a, v), Infinity), V.reduce((a, v) => Math.max(a, v), -Infinity)]); carte.voirBoite([b[0][0] - 300, b[1][0] - 300, b[0][1] + 300, b[1][1] + 300]);
}
// la première ouverture de l'étape allume les flux ; ensuite, l'utilisateur décide
B.ecoute('etape', id => { if (id !== 'population' || ouvert || !L.commune) return; ouvert = true; montre = true; });
