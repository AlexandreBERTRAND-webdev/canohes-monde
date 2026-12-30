// Les secours sur la carte : le trajet des trois premiers centres, un véhicule repère qui avance avec la frise, l'appareil venu de Nîmes, les zones à 10, 15 et 20 minutes.
// Tout se dessine sur la toile de carte.js : la position ne dépend que de l'heure montrée.
import { E, R } from '../simulation.js';
import * as carte from './carte.js';
import * as coupures from './coupures.js';
import { solo, position, appareil } from '../arrivee.js';
import { NIMES } from '../calcul/secours.js';
import { lisIsochrones } from '../preparees.js';
import { B } from '../bus.js';
import { L } from '../lieu.js';
import { S } from '../scenario.js';

export const VERT = '#00705a', VERT2 = '#4d9b8b', CIEL = '#3b3f8f', BLEU = '#1f6fe0';
const ZONES = [[20, '#e3c65b'], [15, '#6fb39a'], [10, '#2f7f8f']];
let montre = false, r0 = null, lignes = [], tVu = -1, zones = null, lecture = null, prochain = 0;
export const visible = oui => { if (oui === undefined) return montre; montre = oui; carte.salit(); B.emet('carte'); };
/** Le résultat dont on montre les secours : celui de la carte, ou la demande faite sans danger. */
export const courant = () => (E.etat === 'fini' ? R[E.nom] : E.etat === 'repos' ? solo : null);
const actif = () => { const r = courant(); return montre && r?.secours?.centres?.length ? r : null; };
const heure = r => (r === solo || r.niveaux || !E.duree || E.risque?.id === 'seisme' || E.risque?.id === 'route' ? r.secours.depart : E.t);
globalThis.__V = { get lignes() { return lignes; }, vehicules: () => { const r = actif(); return r ? r.secours.centres.filter(c => c.trace).map(c => ({ nom: c.nom, ...position(r, c, heure(r)) })) : []; }, get zones() { return zones; } };

/** Les lignes à suivre, refaites quand le résultat change. Un point tous les 40 m au plus : la ligne épouse le relief. */
function prepare(r) {
  if (r0 === r.secours) return; r0 = r.secours; prochain = 0;
  lignes = r.secours.centres.filter(c => c.trace?.h.length > 1).map(c => ({ c, ...carte.seme(c.trace.p, 40, false) }));
}
const lisZones = () => (lecture ||= fetch('risques/donnees/isochrones.bin').then(q => { if (!q.ok) throw new Error('isochrones'); return q.arrayBuffer(); }).then(lisIsochrones).then(I => { zones = Object.fromEntries(ZONES.map(([s]) => [s, I.contours[s].map(p => carte.seme(p, 400, true))])); carte.salit(); }).catch(() => { lecture = null; }));

function dessineZones(o) {
  if (!zones) return void lisZones();
  const { g, remplit } = o; for (const [s, c] of ZONES) { g.beginPath(); for (const l of zones[s]) remplit(l); g.fillStyle = c; g.globalAlpha = 0.34; g.fill('evenodd'); g.globalAlpha = 1; g.lineWidth = 1.5; g.strokeStyle = c; g.stroke(); }
}
/** Un fourgon vu de côté, sur un rond blanc. */
function vehicule(g, [x, y], c, no, a = 1) {
  g.globalAlpha = a; g.beginPath(); g.arc(x, y, 16, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = c; g.stroke();
  g.fillStyle = c; g.fillRect(x - 10, y - 6, 12, 9); g.beginPath(); g.moveTo(x + 3, y - 3); g.lineTo(x + 8, y - 3); g.lineTo(x + 11, y + 1); g.lineTo(x + 11, y + 3); g.lineTo(x + 3, y + 3); g.fill();
  for (const d of [-6, 7]) { g.beginPath(); g.arc(x + d, y + 5, 2.6, 0, 7); g.fill(); }
  g.fillStyle = '#fff'; g.font = '700 9px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(no), x - 4, y - 1); g.globalAlpha = 1;
}
/** Les détours des routes coupées par l'utilisateur, une fois leur heure passée. Le ruban posé sur la chaussée ne se voit pas de loin. */
let dDe = null, dL = [], dVu = null, nVu = 0;
function detours() {
  const q = E.etat === 'fini' && !E.chantier && coupures.estVisible() ? E.routes?.detours : null; if (!q) return [];
  if (dDe !== q) { dDe = q; dL = q.filter(d => d?.traces).map(d => ({ t: d.t, lignes: d.traces.map(k => carte.seme(Array.from(k.p, (v, i) => v + (i % 2 ? k.y : k.x)), 40, false)) })); }
  return dL.filter(d => E.niveaux || d.t <= E.t);
}
const calque = {
  dessous(o) { if (carte.couche('zones')) dessineZones(o); },
  lignes({ trait }) { for (const d of detours()) for (const l of d.lignes) trait(l, BLEU, 3.5); const r = actif(); if (!r) return; prepare(r); for (let i = lignes.length; i--; ) trait(lignes[i], i ? VERT2 : VERT, i ? 3 : 5); },
  dessine(o) {
    const { g, projette, sol, mot } = o, r = actif();
    if (S.secours.point) { const q = projette(S.secours.point.x, S.secours.point.y, sol(S.secours.point.x, S.secours.point.y) + 2); if (q) { g.beginPath(); g.arc(q[0], q[1], 9, 0, 7); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 3; g.strokeStyle = VERT; g.stroke(); mot('Arrivée demandée', q[0], q[1] - 34, 14, VERT, 700); } }
    if (r) {
      const t = heure(r);
      const poses = []; for (let i = lignes.length; i--; ) {
        const c = lignes[i].c, q = position(r, c, t), p = q && projette(q.x, q.y, sol(q.x, q.y) + 3); if (!p) continue;
        while (poses.some(b => Math.hypot(b[0] - p[0], b[1] - p[1]) < 30)) p[0] += 32; // arrivés au même endroit : côte à côte
        poses.push(p); vehicule(g, p, i ? VERT2 : VERT, i + 1);
        if (!i) mot(q.etat === 'centre' ? `${c.nom} : au centre` : q.etat === 'place' ? `${c.nom} : sur place` : `${c.nom} : en route`, p[0], p[1] + 29, 15, VERT, 700);
      }
    }
    const v = E.etat === 'fini' && E.D && !E.niveaux && E.risque.id !== 'seisme' && montre && appareil(E.scenario); if (!v || E.t < v.t0) return;
    const reste = Math.max(0, v.m * (1 - (E.t - v.t0) / v.s)), ux = (NIMES.x - v.x) / v.m, uy = (NIMES.y - v.y) / v.m, z = sol(v.x, v.y) + 400, P = [0, 25000].map(m => projette(v.x + ux * m, v.y + uy * m, z)), q = projette(v.x + ux * reste, v.y + uy * reste, z); // les 25 derniers kilomètres
    if (P[0] && P[1]) { g.beginPath(); g.moveTo(...P[0]); g.lineTo(...P[1]); g.setLineDash([3, 7]); g.lineWidth = 2.5; g.strokeStyle = CIEL; g.stroke(); g.setLineDash([]); }
    if (q) { g.beginPath(); g.moveTo(q[0], q[1] - 11); g.lineTo(q[0] + 10, q[1] + 9); g.lineTo(q[0] - 10, q[1] + 9); g.closePath(); g.fillStyle = CIEL; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); mot(reste ? `${v.nom} : en vol` : `${v.nom} : temps de vol écoulé`, q[0], q[1] - 24, 14, CIEL, 700); }
  },
  legende() {
    const r = actif(), l = []; if (r) { l.push(['trajet du premier centre', VERT, 'plein']); if (lignes.length > 1 || r.secours.centres.length > 1) l.push(['trajet des deux suivants', VERT2, 'plein']); }
    return l;
  },
  legendes() { return carte.couche('zones') ? [{ titre: 'Route depuis un centre de secours', lignes: [...ZONES].reverse().map(([s, c]) => [`${s} min ou moins`, c]), note: 'Route seule, sans l’appel ni la mise en route. Estimé, à 20 % près.' }] : []; },
};
carte.calques.push(calque);
/** À chaque image : le véhicule avance avec la frise, la ligne suit le relief qui se précise. */
export function maj(t) {
  const r = actif(); if (!r && r0) { r0 = null; lignes = []; carte.salit(); }
  const D = detours(), k = D.length ? dDe : null; if (k !== dVu || D.length !== nVu) { dVu = k; nVu = D.length; prochain = 0; carte.salit(); }
  if (!r && !D.length && !(montre && E.scenario?.secours.avion)) return;
  if (E.t !== tVu || (r && r0 !== r.secours)) { tVu = E.t; if (r) prepare(r); carte.salit(); }
  if (t > prochain) { prochain = t + 2000; for (const l of [...lignes, ...D.flatMap(d => d.lignes)]) carte.poseAltitudes(l); }
}
/** Cadre le trajet du premier centre. */
export function voir() { const r = actif(); if (!r) return; prepare(r); const l = lignes[0], b = [Math.min(...l.x), Math.min(...l.y), Math.max(...l.x), Math.max(...l.y)], m = 300; carte.voirBoite([b[0] - m, b[1] - m, b[2] + m, b[3] + m]); }
// la première ouverture de l'étape allume les casernes et les trajets ; ensuite, l'utilisateur décide
let ouvert = false;
B.ecoute('etape', id => { if (id !== 'secours' || ouvert || !L.commune) return; ouvert = true; montre = true; carte.couche('pompiers', true); });
