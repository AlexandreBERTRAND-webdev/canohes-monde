// La carte par-dessus le monde 3D : limite de commune, sélection, repères, mesure, échelle, vue verticale. Tout est dessiné sur une toile à part, en projetant des points du terrain :
// ni les ombres, ni la brume, ni le relief ne peuvent les cacher. Les gestes (« toucher ») passent d'abord ici quand la mesure est active.
import * as THREE from 'three';
import { D as FOND } from '../../../jeu/src/interface/donnees.js';
import { B } from '../bus.js';
import { L, etablissements, boiteDe, boiteDuLieu } from '../lieu.js';
import { $, bouton } from '../ui/commun.js';
import { place } from '../ui/place.js';
import { COUCHES } from './couches.js';
import * as aspect from './aspect.js';
import * as plan2d from './plan.js';
import { enVue, pointe } from './ou.js';
import * as coupures from './coupures.js';
import { E as SIM, R as AB, heures, enPose, placeDepart } from '../simulation.js';
import { S, TYPES, BROUILLON, ventA, nomVent } from '../scenario.js';
import { infos, coordonnees } from '../depart.js';
import { titreDans, SANS_ROUTE } from '../reperes.js';
import { preparees } from '../preparees.js';

const NORD = Math.PI / 2, allumees = new Set(['noms']), H = {}, dit = () => { sale = true; majOutils(); B.emet('carte'); };
let J = null, g = null, sale = true, verticale = false, mesure = null, plie = true, limite = null, reperes = [], routes = [], noms = null, vuVP = '', altitudes = 0, neuf = false, etape = '', tire = null;
export const couche = (id, oui) => { if (oui === undefined) return allumees.has(id); oui ? allumees.add(id) : allumees.delete(id); prepare(); dit(); };
/** Ce qu'un autre module dessine sur la toile : { dessous(o) sous les limites, lignes(o) sous les repères, dessine(o) par-dessus, legende() → lignes de « Repères », legendes() → légendes à part }. o : { g, trait, remplit, projette, sol, mot }. */
export const calques = [];
/** L'image de la toile est à refaire. */
export const salit = () => { sale = true; };
export const estVerticale = () => verticale;
export const vise = () => !!mesure;
export const planOuvert = () => plan2d.ouvert();
export const plan = oui => { plan2d.montre(oui); B.emet('carte'); };
globalThis.__C = { get verticale() { return verticale; }, get mesure() { return mesure; }, get echelle() { return H.metres; }, get allumees() { return [...allumees]; }, get reperes() { return reperes; }, get limite() { return limite; }, get vent() { return H.vent; }, departs: () => departs(), projette: (x, y) => projette(x, y, sol(x, y)), aspect };

// ── construction ──
export function construit() {
  H.toile = $('canvas', { class: 'r-toile', 'aria-hidden': 'true' }); g = H.toile.getContext('2d');
  H.commune = bouton('Commune entière', () => voirCommune(), 'r-outil');
  H.vert = bouton('Vue verticale', () => verticalise(!verticale), 'r-outil', { 'data-outil': 'verticale' });
  H.mesure = bouton('Mesurer', () => { mesure = mesure ? null : []; if (mesure) verticalise(true); dit(); }, 'r-outil', { 'data-outil': 'mesure' });
  H.couches = bouton('Couches', () => { H.liste.hidden = !H.liste.hidden; majOutils(); }, 'r-outil', { 'data-outil': 'couches' });
  H.aspect = bouton('Aspect réel', () => { aspect.choisis(J, !aspect.estCarte()); dit(); }, 'r-outil', { 'data-outil': 'aspect' });
  H.menu = bouton('Carte', () => { plie = !plie; if (plie) H.liste.hidden = true; majOutils(); }, 'r-outil r-menu');
  H.liste = $('div', { class: 'r-couches', hidden: true }, COUCHES.map(c => { const i = $('input', { type: 'checkbox', 'data-couche': c.id, on: { change: e => couche(c.id, e.target.checked) } }); i.checked = allumees.has(c.id); (H.cases ||= new Map()).set(c.id, i); return $('label', { class: 'r-case' }, i, $('span', {}, c.nom, $('small', {}, c.source))); }));
  H.rang = $('div', { class: 'r-outils', role: 'toolbar', 'aria-label': 'Outils de la carte' }, H.menu, $('div', { class: 'r-outils-rang' }, H.commune, H.vert, H.mesure, H.couches, H.aspect), H.liste);
  H.etiquette = $('p', { class: 'r-ou', 'aria-live': 'polite' });
  H.regle = $('div', { class: 'r-echelle', hidden: true }, $('span', { class: 'r-nord' }, 'N'), $('div', { class: 'r-barre-echelle' }), (H.graduations = $('div', { class: 'r-graduations' }, $('span', {}, '0'), $('span', {}), $('span', {}))));
  H.message = $('p', { class: 'r-mesure', role: 'status', hidden: true });
  B.ecoute('lieu', () => { prepare(); sale = true; majOutils(); });
  for (const n of ['simulation', 'scenario']) B.ecoute(n, () => { sale = true; majMessage(); });
  B.ecoute('etape', id => { etape = id; majMessage(); });
  majOutils();
  return [H.toile, plan2d.construit(), H.etiquette, H.rang, H.regle, H.message];
}
function majOutils() {
  if (!H.rang) return;
  H.rang.hidden = !J || plan2d.ouvert(); H.rang.classList.toggle('r-plie-outils', plie);
  for (const [b, v] of [[H.vert, verticale], [H.mesure, !!mesure], [H.couches, !H.liste.hidden], [H.aspect, !aspect.estCarte()], [H.menu, !plie]]) b.setAttribute('aria-pressed', String(v));
  for (const [id, i] of H.cases) i.checked = allumees.has(id);
  H.etiquette.textContent = L.commune ? (L.selection ? `${L.selection.nom}, ${L.commune.n}` : L.commune.n) : '';
  majMessage();
}
/** Le toucher attendu se dit sur la carte elle-même : le panneau ne suffit pas à le faire voir. */
function majMessage() {
  const n = J && etape === 'danger' && !mesure ? enPose() : null; H.message.hidden = !mesure && n === null;
  const t = mesure ? (mesure.length < 2 ? `Mesure : touchez ${mesure.length ? 'le deuxième' : 'le premier'} point.` : `Distance à plat : ${metres(longueur())}. Touchez la carte pour une autre mesure.`) : n !== null ? `Touchez la carte à l’endroit où le feu commence${n ? ` (départ ${n + 1})` : ''}.` : '';
  if (H.message.textContent !== t) H.message.textContent = t;
}
const longueur = () => Math.hypot(mesure[1][0] - mesure[0][0], mesure[1][1] - mesure[0][1]);
const metres = m => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} km`);

/** Légendes des couches allumées et de la limite, sous celle du risque. */
export function legendes() {
  if (!J || !L.commune) return [];
  const C = COUCHES.filter(c => allumees.has(c.id) && c.id !== 'noms' && !c.surface);
  return [...calques.flatMap(c => c.legendes?.() || []), { titre: 'Repères', lignes: [['limite de commune', '#1b2733', 'trait'], ...(coupures.combien('coupees') && coupures.estVisible() ? [['route coupée', '#d5232f', 'plein']] : []), ...(coupures.combien('detour') && coupures.estVisible() ? [['détour', '#1f6fe0', 'plein']] : []), ...calques.flatMap(c => c.legende?.() || []), ...(L.selection ? [['sélection', '#b3009b', 'trait']] : []), ...C.map(c => [c.lettre ? `${c.lettre} : ${c.nom.toLowerCase()}` : c.nom.toLowerCase(), c.couleur, c.lettre ? 'point' : 'plein'])] }];
}

// ── ce qu'il faut dessiner ──
/** Points tous les `pas` mètres au plus, avec une place pour l'altitude : { x, y, z } en tableaux. */
export function seme(p, pas, ferme) {
  const X = [], Y = [], n = p.length / 2;
  for (let i = 0; i < (ferme ? n : n - 1); i++) { const a = 2 * i, b = 2 * ((i + 1) % n), l = Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1]), k = Math.max(1, Math.ceil(l / pas)); for (let q = 0; q < k; q++) { X.push(p[a] + ((p[b] - p[a]) * q) / k); Y.push(p[a + 1] + ((p[b + 1] - p[a + 1]) * q) / k); } }
  if (!ferme) { X.push(p[2 * n - 2]); Y.push(p[2 * n - 1]); }
  return { x: X, y: Y, z: new Float32Array(X.length), ferme };
}
function prepare() {
  const c = L.commune; if (!c) return;
  if (limite?.c !== c) limite = { c, L: c.contours.map(p => seme(p, 60, true)) };
  const S = L.selection; if (H.sel !== S?.poly) { H.sel = S?.poly; H.selL = S ? seme(S.poly, 25, true) : null; }
  const b = boiteDe(c), m = 3000, dans = (x, y) => x > b[0] - m && x < b[2] + m && y > b[1] - m && y < b[3] + m, loin = (x, y) => Math.hypot(x - c.x, y - c.y) < 40000;
  reperes = COUCHES.filter(q => q.types && allumees.has(q.id)).flatMap(q => etablissements(q.loin ? null : c).filter(e => q.types.includes(e.type) && (!q.loin || loin(e.x, e.y))).map(e => ({ ...e, lettre: q.lettre, couleur: q.couleur, z: 0 })));
  if (allumees.has('pompiers')) { if (centres) reperes.push(...centres); else lisCentres(); }
  if (allumees.has('routes') && FOND.carte) { if (routes.c !== c) { routes = FOND.carte.routes.filter(r => +r.k <= 3 && r.b[0] < b[2] + m && r.b[2] > b[0] - m && r.b[1] < b[3] + m && r.b[3] > b[1] - m).map(r => ({ ...seme(r.p, 120, false), k: +r.k })); routes.c = c; } } else routes = [];
  if (allumees.has('noms') && J) lisNoms();
  neuf = true; altitudes = 0;
}
let lecture = null, centres = null, lectureC = null;
/** Les 41 centres du SDIS : nom et position, rien d'autre. */
const lisCentres = () => { const c = COUCHES.find(q => q.id === 'pompiers'); (lectureC ||= preparees('secours.json')).then(d => { centres = d.centres.map(q => ({ nom: q.nom, x: q.x, y: q.y, type: 'pompiers', lettre: c.lettre, couleur: c.couleur, z: 0 })); prepare(); sale = true; }, () => { lectureC = null; }); };
function lisNoms() {
  (lecture ||= fetch('donnees/noms.json').then(r => (r.ok ? r.json() : Promise.reject(new Error('noms'))))).then(d => { const c = L.commune; if (!c || noms?.c === c) return; const i = d.communes.indexOf(c.n), G = new Set(['Quartier', 'Lieu-dit habité', 'Plage', 'Port', 'Zone industrielle']); noms = d.noms.filter(n => n[3] === i && G.has(d.genres[n[4]]) && !/^(résidence|lotissement|hlm)/i.test(n[0])).slice(0, 60).map(n => ({ nom: n[0].replace(/ \(.*\)$/, ''), x: n[1], y: n[2], z: 0 })); noms.c = c; neuf = true; altitudes = 0; }).catch(() => { lecture = null; });
}
const sol = (x, y) => Math.max(0, J?.monde.solEn(x, y) || 0);
/** Pose une ligne de `seme` sur le relief du moment. */
export function poseAltitudes(l) { for (let i = 0; i < l.x.length; i++) { const z = sol(l.x[i], l.y[i]); if (Math.abs(z - l.z[i]) > 0.5) { l.z[i] = z; sale = true; } } }
/** Les altitudes arrivent avec les blocs : on les relit toutes les deux secondes. */
function relitAltitudes(t) {
  if (t < altitudes) return; altitudes = t + 2000;
  for (const l of [...(limite?.L || []), ...(H.selL ? [H.selL] : []), ...routes]) poseAltitudes(l);
  for (const r of [...reperes, ...(noms || [])]) r.z = sol(r.x, r.y);
  if (neuf) { sale = true; neuf = false; }
}

// ── projection et dessin ──
const VP = new THREE.Matrix4(), v = new THREE.Vector4(), a3 = new THREE.Vector3();
function clip(x, y, z) { J.monde.versScene(x, y, z, a3); v.set(a3.x, a3.y, a3.z, 1).applyMatrix4(VP); return [v.x, v.y, v.w]; }
const ecran = ([x, y, w]) => [((x / w + 1) / 2) * innerWidth, ((1 - y / w) / 2) * innerHeight];
/** Point de l'écran d'un point du terrain, ou null s'il est derrière. */
function projette(x, y, z) { const c = clip(x, y, z); return c[2] > 1 ? ecran(c) : null; }
function trace(l, lift = 2) {
  g.beginPath(); let avant = null; const n = l.x.length + (l.ferme ? 1 : 0);
  for (let k = 0; k < n; k++) {
    const i = k % l.x.length, c = clip(l.x[i], l.y[i], l.z[i] + lift);
    if (avant && (avant[2] > 1 || c[2] > 1)) { let p = avant, q = c; const coupe = (d, h) => { const s = (1 - h[2]) / (d[2] - h[2]); return [h[0] + (d[0] - h[0]) * s, h[1] + (d[1] - h[1]) * s, 1]; }; if (p[2] <= 1) p = coupe(q, p); else if (q[2] <= 1) q = coupe(p, q); if (avant[2] <= 1 || k === 1) g.moveTo(...ecran(p)); g.lineTo(...ecran(q)); }
    avant = c;
  }
}
/** Ajoute au tracé en cours une surface fermée, coupée au ras de la caméra. */
function remplit(l) {
  let P = []; for (let i = 0; i < l.x.length; i++) P.push(clip(l.x[i], l.y[i], l.z[i])); if (P.every(q => q[2] <= 1)) return;
  if (P.some(q => q[2] <= 1)) { const Q = []; P.forEach((q, i) => { const a = P[(i || P.length) - 1]; if (q[2] > 1 !== a[2] > 1) { const s = (1 - a[2]) / (q[2] - a[2]); Q.push([a[0] + (q[0] - a[0]) * s, a[1] + (q[1] - a[1]) * s, 1.0001]); } if (q[2] > 1) Q.push(q); }); P = Q; }
  P.forEach((q, i) => (i ? g.lineTo(...ecran(q)) : g.moveTo(...ecran(q)))); g.closePath();
}
function trait(l, couleur, e, tirets = [], halo = 'rgba(255,255,255,.85)') { trace(l); g.lineJoin = 'round'; g.setLineDash([]); g.lineWidth = e + 3; g.strokeStyle = halo; g.stroke(); g.setLineDash(tirets); g.lineWidth = e; g.strokeStyle = couleur; g.stroke(); g.setLineDash([]); }
const POLICE = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';
function mot(t, x, y, taille = 14, couleur = '#1b2733', gras = 600) { g.font = `${gras} ${taille}px ${POLICE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineJoin = 'round'; g.strokeText(t, x, y); g.fillStyle = couleur; g.fillText(t, x, y); }
function dessine() {
  const p = Math.min(2, devicePixelRatio || 1), l = Math.round(innerWidth * p), h = Math.round(innerHeight * p);
  if (H.toile.width !== l || H.toile.height !== h) { H.toile.width = l; H.toile.height = h; }
  g.setTransform(p, 0, 0, p, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
  if (!enVue() || !L.commune) return;
  const o = { g, trait, remplit, projette, sol, mot }; for (const c of calques) c.dessous?.(o);
  for (const r of routes) trait(r, '#5b3a8c', [4, 3.5, 2.5, 1.6][r.k] || 1.6);
  for (const q of limite?.L || []) trait(q, '#1b2733', 2.5, [10, 5]);
  if (H.selL) { trait(H.selL, '#b3009b', 3); trace(H.selL); g.fillStyle = 'rgba(179,0,155,.10)'; g.fill(); }
  for (const c of calques) c.lignes?.(o);
  const F = place.libre(), pris = [], dansF = q => q && q[0] > F.g && q[0] < F.g + F.l && q[1] > F.h && q[1] < F.b, loge = (x, y, w, k) => { if (pris.some(b => Math.abs(b[0] - x) < (b[2] + w) / 2 && Math.abs(b[1] - y) < (b[3] + k) / 2)) return false; pris.push([x, y, w, k]); return true; };
  const vus = reperes.map(r => [r, projette(r.x, r.y, r.z + 4)]).filter(([, q]) => dansF(q));
  for (const [r, q] of vus) { pris.push([q[0], q[1], 24, 24]); g.beginPath(); g.arc(q[0], q[1], 11, 0, 7); g.fillStyle = r.couleur; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.font = `700 14px ${POLICE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(r.lettre, q[0], q[1] + 0.5); }
  if (vus.length < 45) for (const [r, q] of vus) if (r.nom) { g.font = `600 14px ${POLICE}`; const w = g.measureText(r.nom).width + 8; if (loge(q[0], q[1] + 22, w, 18)) mot(r.nom, q[0], q[1] + 22, 14, r.couleur); }
  if (SIM.risque?.id === 'incendie') for (const d of departs()) { const q = projette(d.x, d.y, sol(d.x, d.y) + 2), r = SIM.etat !== 'fini'; if (q) pris.push([q[0], q[1] + (r ? 0 : -10), 180, r ? 76 : 56]); } // le nom d'un lieu ne passe pas sur un départ de feu
  if (allumees.has('noms')) for (const n of noms?.c === L.commune ? noms : []) { const q = projette(n.x, n.y, n.z + 6); if (!dansF(q)) continue; g.font = `600 14px ${POLICE}`; if (loge(q[0], q[1], g.measureText(n.nom).width + 24, 26)) mot(n.nom, q[0], q[1]); }
  const T = L.trace; if (T?.length) { const pts = T.map(([x, y]) => projette(x, y, sol(x, y) + 2)).filter(Boolean); g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.lineWidth = 3; g.strokeStyle = '#b3009b'; g.setLineDash([7, 4]); g.stroke(); g.setLineDash([]); for (const q of pts) point(q, '#b3009b'); }
  if (SIM.point && SIM.risque) { const [x, y] = SIM.point, q = projette(x, y, sol(x, y) + 2), n = { seisme: 'Épicentre', route: 'Coupure' }[SIM.risque.id]; if (q && n) { g.beginPath(); g.arc(q[0], q[1], 14, 0, 7); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#a3161f'; g.stroke(); point(q, '#a3161f'); mot(n, q[0], q[1] - 26, 15, '#a3161f', 700); } }
  if (SIM.risque?.id === 'incendie') { foyers(); fleche(F); }
  if (SIM.risque) for (const e of [...(SIM.scenario || S).evenements, ...(BROUILLON.actif ? [BROUILLON.actif] : [])]) changement(e);
  if (L.adresse) { const q = projette(L.adresse.x, L.adresse.y, sol(L.adresse.x, L.adresse.y) + 2); if (q) { point(q, '#1b2733'); mot(L.adresse.nom, q[0], q[1] - 18, 14, '#1b2733', 700); } }
  for (const c of calques) c.dessine?.(o);
  if (mesure?.length) { const P = mesure.map(([x, y]) => projette(x, y, sol(x, y) + 1)).filter(Boolean); if (P.length > 1) { g.beginPath(); g.moveTo(...P[0]); g.lineTo(...P[1]); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#1b2733'; g.stroke(); mot(metres(longueur()), (P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2 - 14, 17, '#1b2733', 800); } for (const q of P) point(q, '#1b2733'); }
}
/** Un changement daté qui a une place sur la carte : route coupée, autre départ, ligne d'arrêt. */
function changement(e) {
  const T = TYPES[e.type], V = e.valeur, quand = e.t ? `, à ${heures(e.t)}` : ''; if (!T.pose || e.type === 'depart') return; // un départ de feu : voir foyers()
  if (T.pose === 'ligne') { const P = V.points.map(([x, y]) => projette(x, y, sol(x, y) + 2)).filter(Boolean); if (!P.length) return; for (const [c, l] of [['#fff', 9], ['#1b2733', 5]]) { g.beginPath(); P.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.lineWidth = l; g.strokeStyle = c; g.stroke(); } for (const q of P) point(q, '#1b2733'); const m = P[P.length >> 1]; return mot(`Hypothèse : ligne tenue${quand}`, m[0], m[1] - 18, 14, '#1b2733', 700); }
  const q = V.x !== undefined && projette(V.x, V.y, sol(V.x, V.y) + 2); if (!q) return;
  const rien = titreDans(SIM, e) === SANS_ROUTE, c = rien ? '#1b2733' : '#a3161f'; point(q, c); mot(rien ? SANS_ROUTE : 'Route coupée' + quand, q[0], q[1] + 20, 14, c, 700);
}
function point(q, c) { g.beginPath(); g.arc(q[0], q[1], 6, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke(); }

/** Les départs montrés : ceux du résultat à l'écran, sinon ceux qu'on règle ; puis ceux ajoutés en cours de route, et celui qu'on est en train de poser. */
function departs() {
  const s = AB.B && SIM.nom === 'A' ? SIM.scenario : null, b = BROUILLON.actif, D = s ? s.danger.departs : SIM.departs, E = [...(s || S).evenements.filter(e => e.type === 'depart'), ...(b?.type === 'depart' && b.valeur.x !== undefined ? [b] : [])];
  return [...D, ...E.map(e => ({ x: e.valeur.x, y: e.valeur.y, t: e.t }))].map((d, i) => (tire?.i === i ? { ...d, x: tire.x, y: tire.y } : d));
}
/** Un départ de feu : une pastille numérotée, sa commune, son heure. Pas encore parti : pastille blanche. */
function foyers() {
  const D = departs(), regle = SIM.etat !== 'fini';
  D.forEach((d, i) => {
    const q = projette(d.x, d.y, sol(d.x, d.y) + 2); if (!q) return; const parti = regle || d.t <= SIM.t, c = '#a3161f';
    g.beginPath(); g.arc(q[0], q[1], 14, 0, 7); g.fillStyle = parti ? c : '#fff'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 2.5; g.strokeStyle = c; g.stroke();
    g.font = `700 15px ${POLICE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = parti ? '#fff' : c; g.fillText(String(i + 1), q[0], q[1] + 0.5);
    mot(`Départ ${i + 1}${tire?.i === i ? '' : ' : ' + infos(d).commune}${d.t ? `, à ${heures(d.t)}` : ''}`, q[0], q[1] - 28, 15, c, 700);
    if (regle) mot(coordonnees(d), q[0], q[1] + 28, 14);
  });
}
/** Le vent à l'heure montrée : [km/h, d'où il vient]. */
const ventVu = () => (SIM.etat === 'fini' && SIM.demande ? ventA(SIM.demande, SIM.t) : [SIM.valeurs.incendie.vent, +SIM.valeurs.incendie.vient]);
/** La flèche va dans le sens où le vent pousse le feu, tournée comme la carte. */
function fleche(F) {
  const [v, de] = ventVu(), V = J.explore.vue, a = ((de + 180) * Math.PI) / 180, r = Math.max(20, V.d * 0.05), z = sol(V.x, V.y), p = projette(V.x - Math.sin(a) * r, V.y - Math.cos(a) * r, z), q = projette(V.x + Math.sin(a) * r, V.y + Math.cos(a) * r, z), petit = F.l < 500, l = petit ? 118 : 132, h = petit ? 92 : 118, x = F.g + F.l - 64 - l / 2, y = F.h + 66 + h / 2;
  if (!p || !q) return; const m = Math.atan2(q[1] - p[1], q[0] - p[0]); H.vent = { v, de, m, x, y };
  g.fillStyle = '#fff'; g.fillRect(x - l / 2, y - h / 2, l, h); g.lineWidth = 1; g.strokeStyle = '#71808d'; g.strokeRect(x - l / 2, y - h / 2, l, h);
  const ecris = (t, dy, gras) => { g.font = `${gras} 14px ${POLICE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1b2733'; g.fillText(t, x, y + dy); };
  ecris(v ? `Vent ${v} km/h` : 'Vent nul', 13 - h / 2, 700); ecris(v ? nomVent(de) : '', h / 2 - 13, 400); if (!v) return;
  g.save(); g.translate(x, y); g.rotate(m); if (petit) g.scale(0.7, 0.7); g.beginPath(); g.moveTo(-30, -5); g.lineTo(8, -5); g.lineTo(8, -15); g.lineTo(32, 0); g.lineTo(8, 15); g.lineTo(8, 5); g.lineTo(-30, 5); g.closePath(); g.fillStyle = '#1f4e79'; g.fill(); g.restore();
}

// ── gestes et vues ──
/** Tirer la pastille d'un départ la déplace. Le geste est pris avant l'exploration, qui sinon ferait glisser la carte. */
function tirer(c) {
  const stop = e => { e.stopImmediatePropagation(); e.preventDefault(); };
  addEventListener('pointerdown', e => {
    if (e.target !== c || e.button || tire || etape !== 'danger' || SIM.risque?.id !== 'incendie' || SIM.etat === 'calcul' || mesure || enPose() !== null) return;
    const i = SIM.departs.findIndex(d => { const q = projette(d.x, d.y, sol(d.x, d.y) + 2); return q && Math.hypot(q[0] - e.clientX, q[1] - e.clientY) < 22; }); if (i < 0) return;
    stop(e); tire = { i, id: e.pointerId, x: SIM.departs[i].x, y: SIM.departs[i].y, bouge: false };
  }, true);
  addEventListener('pointermove', e => { if (!tire || e.pointerId !== tire.id) return; stop(e); const p = pointe(e.clientX, e.clientY); if (p) { Object.assign(tire, p, { bouge: true }); sale = true; } }, true);
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (!tire || e.pointerId !== tire.id) return; stop(e); const q = tire; tire = null; sale = true; if (n === 'pointerup' && q.bouge) placeDepart(q.i, q); }, true);
}
/** Un toucher sur la carte : rend vrai si la mesure l'a pris. */
export function touche(p) { if (!mesure) return false; if (mesure.length > 1) mesure = []; mesure.push([p.x, p.y]); dit(); return true; }
export const centre = () => ({ x: J.explore.vue.x, y: J.explore.vue.y });
export function verticalise(oui) {
  if (!J || oui === verticale) return; verticale = oui; if (!oui) mesure = null;
  const V = J.explore.vue; if (!oui) J.explore.vole({ x: V.x, y: V.y, d: V.d, e: 0.9, a: NORD }, 0.8);
  dit();
}
/** Cadre un rectangle du terrain dans la place libre de l'écran. */
export function voirBoite([x0, y0, x1, y1], duree) {
  if (!J) return;
  const F = place.libre(), t = 2 * Math.tan((J.camera.fov * Math.PI) / 360), e = verticale ? 1.54 : 1.05, l = Math.max(300, x1 - x0), h = Math.max(300, y1 - y0) * (verticale ? 1 : 0.95), d = (verticale ? 1.12 : 1.38) /* penchée, la vue agrandit le bord proche */ * Math.max((l * innerHeight) / (t * F.l), (h * innerHeight) / (t * (F.b - F.h)));
  J.explore.vole({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, d: Math.min(29000, Math.max(250, d)), e, a: NORD }, duree);
}
export const voirCommune = duree => { if (L.commune) voirBoite(boiteDe(L.commune), duree); };
export const voirLieu = duree => { if (!L.commune) return; const b = boiteDuLieu(), m = L.selection ? 150 : 0; voirBoite([b[0] - m, b[1] - m, b[2] + m, b[3] + m], duree); };
/** Va voir une adresse. */
export const va = p => { if (J) voirBoite([p.x - 400, p.y - 400, p.x + 400, p.y + 400]); };

/** Le monde 3D est prêt : le plan à plat laisse la place. */
export function branche(jeu) {
  J = jeu; plan2d.montre(!L.commune); plan2d.apres.ferme = true; // sans commune (lien hors du département), on la demande
  prepare(); dit(); tirer(J.renderer.domElement);
  B.ecoute('commune', () => { plan2d.montre(false); if (!L.adresse) voirCommune(); });
}
const ronds = [1, 2, 5];
function echelle(mpp) {
  let m = 1; for (let k = 0; k < 6; k++) for (const r of ronds) if ((r * 10 ** k) / mpp <= 170) m = r * 10 ** k;
  const w = m / mpp, u = m >= 1000 ? [m / 1000, 'km'] : [m, 'm'], S = H.graduations.children, n = q => q.toLocaleString('fr-FR');
  H.metres = { m, px: w }; H.regle.style.setProperty('--l', w.toFixed(1) + 'px');
  const a = n(u[0] / 2), b = `${n(u[0])} ${u[1]}`; if (S[1].textContent !== a) S[1].textContent = a; if (S[2].textContent !== b) S[2].textContent = b;
}
/** À chaque image, après la caméra de l'exploration. */
export function maj(t) {
  if (!J || !enVue()) return;
  const V = J.explore.vue, C = J.camera, fond = Math.max(16000, V.d * 2.5);
  if (Math.abs(C.far - fond) > fond * 0.05) { C.far = fond; C.updateProjectionMatrix(); } // une grande commune vue sur un téléphone se regarde de plus de 16 km : l'eau et le feu y disparaissaient
  if (verticale) { // à la verticale vraie, nord en haut : la seule vue où l'échelle vaut partout
    V.a = NORD; V.e = 1.54; const z = V.z ?? 0; J.monde.versScene(V.x, V.y, z + V.d, C.position); C.up.set(0, 0, -1); C.lookAt(J.monde.versScene(V.x, V.y, z, a3)); C.updateMatrixWorld();
    echelle((2 * V.d * Math.tan((C.fov * Math.PI) / 360)) / innerHeight);
  }
  H.regle.hidden = !verticale;
  relitAltitudes(t);
  C.matrixWorldInverse.copy(C.matrixWorld).invert(); VP.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse);
  const cle = VP.elements.map(q => q.toFixed(4)).join() + innerWidth + 'x' + innerHeight + J.monde.F.x + J.monde.F.y + (SIM.risque?.id === 'incendie' ? ventVu().join() + SIM.departs.concat(S.evenements).filter(d => d.t <= SIM.t).length : '');
  if (cle !== vuVP || sale) { vuVP = cle; sale = false; dessine(); }
}

