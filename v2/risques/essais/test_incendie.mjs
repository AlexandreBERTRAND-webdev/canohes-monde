// Le feu du lot 4, sans navigateur : départs datés, vents opposés, sécheresse qui change, ligne d'arrêt, heure d'après, bilan heure par heure, végétation d'un point. node v2/risques/essais/test_incendie.mjs
import { readFileSync, existsSync } from 'node:fs';
import { creeCarte } from '../src/calcul/grille.js';
import { decrit, MOTS } from '../src/vegetation.js';
import { lambert93 } from '../../jeu/src/interface/adresses.js';
import { degres } from '../src/coordonnees.js';
import * as sc from '../src/scenario.js';
const D = new URL('../donnees/', import.meta.url).pathname; let rate = 0; const verifie = (n, ok, d = '') => { console.log(ok ? 'ok  ' : 'RATÉ', n, d); if (!ok) rate++; };
globalThis.fetch = async u => { const f = String(u).replace(/^.*risques\/donnees\//, D); return existsSync(f) ? new Response(readFileSync(f)) : new Response('', { status: 404 }); };
let M = [], id = 0; globalThis.postMessage = m => M.push(m); await import('../src/travailleur.js'); await globalThis.onmessage({ data: { type: 'base', base: 'http://x/' } });
const RETENUE = { x: 691775, y: 6169925 }, P0 = [660071, 6179012], cadre = [646000, 6165000, 674000, 6193000], base = { type: 'calcule', risque: 'incendie', cadre, duree: 4, secheresse: 'sec', jeu: 'principal', debrousse: false, departs: [{ x: P0[0], y: P0[1], t: 0 }], vents: [{ t: 0, vent: 40, vient: 320 }] };
const feu = async o => { M = []; await globalThis.onmessage({ data: { ...base, ...o, id: ++id } }); return { ...M.find(m => m.type === 'feu'), D: M.find(m => m.type === 'domaine').D }; }, combien = (t, f) => { let n = 0; for (let k = 0; k < t.length; k++) if (f(t[k], k)) n++; return n; };
/** Du départ au centre de la zone brûlée, en mètres. */
const sens = f => { let x = 0, y = 0, n = 0; for (let k = 0; k < f.t.length; k++) if (f.t[k] < Infinity) { x += (k % f.D.nx) * 25; y += ((k / f.D.nx) | 0) * 25; n++; } return [f.D.x0 + x / n - P0[0], f.D.y0 + y / n - P0[1]]; };
const A = await feu({});
{ const B = await feu({ vents: [{ t: 0, vent: 40, vient: 140 }] }), a = sens(A), b = sens(B), cos = (a[0] * b[0] + a[1] * b[1]) / Math.hypot(...a) / Math.hypot(...b); verifie('CDC-03 vents opposés : deux feux de sens opposés', cos < -0.7 && Math.hypot(...a) > 300 && Math.hypot(...b) > 300, `${a.map(Math.round)} m et ${b.map(Math.round)} m, cosinus ${cos.toFixed(2)}`); }
{ const F = [{ x: P0[0], y: P0[1], t: 0 }, { x: P0[0] - 2500, y: P0[1] + 2500, t: 0 }, { x: P0[0] + 2600, y: P0[1] + 2600, t: 3600 }], deux = await feu({ departs: F.slice(0, 2) }), trois = await feu({ departs: F }), avant = combien(trois.t, (t, k) => t < 3600 && t !== deux.t[k]), plus = combien(trois.t, (t, k) => t < Infinity && deux.t[k] === Infinity); let tot = Infinity; for (let k = 0; k < trois.t.length; k++) if (trois.t[k] !== deux.t[k]) tot = Math.min(tot, trois.t[k]);
  verifie('CDC-02 le troisième feu n’existe pas avant H+1', avant === 0 && plus > 50 && tot >= 3600, `${plus} cases de plus, la première à ${tot} s`); }
{ const B = await feu({ vents: [...base.vents, { t: 2, vent: 40, vient: 320, secheresse: 'extreme' }] }), avant = combien(A.t, (t, k) => (t <= 7200 || B.t[k] <= 7200) && t !== B.t[k]); verifie('la sécheresse change à H+2 : identique avant, plus étendu après', avant === 0 && B.bilan.ha > A.bilan.ha * 1.05, `${A.bilan.ha | 0} puis ${B.bilan.ha | 0} ha`); }
{ const long = await feu({ duree: 5 }), n = combien(A.t, (t, k) => t !== (long.t[k] <= 14400 ? long.t[k] : Infinity)), m = combien(A.apres, (t, k) => t !== (long.t[k] > 14400 ? long.t[k] : Infinity)); verifie('l’heure d’après la fin, tenue à part, est celle d’un calcul plus long', !n && !m && combien(A.apres, t => t < Infinity) > 50, `${n} et ${m} écarts`); }
{ const H = A.bilan.heures, ha = combien(A.t, t => t <= 7200) / 16; verifie('CDC-40 heure par heure : des cumuls justes', H.length === 4 && Math.abs(H[1].ha - ha) < 0.1 && H.every((h, i) => !i || (h.ha >= H[i - 1].ha && h.bat >= H[i - 1].bat)) && Math.abs(H[3].ha - A.bilan.ha) < 0.1 && H[3].bat === A.bilan.bat && Math.abs(H[3].pop - A.bilan.pop) < 1e-6, JSON.stringify(H.map(h => [Math.round(h.ha), Math.round(h.pop), h.bat]))); }
{ // la ligne coupe le feu sous le vent à H+1 : rien ne la traverse ensuite
  const u = [Math.sin((140 * Math.PI) / 180), Math.cos((140 * Math.PI) / 180)];
  const c = [P0[0] + u[0] * 1500, P0[1] + u[1] * 1500], points = [[c[0] - u[1] * 9000, c[1] + u[0] * 9000], [c[0] + u[1] * 9000, c[1] - u[0] * 9000]], B = await feu({ lignes: [{ t: 0, points }] }), loin = f => combien(f.t, (t, k) => t < Infinity && (f.D.x0 + ((k % f.D.nx) + 0.5) * 25 - c[0]) * u[0] + (f.D.y0 + (((k / f.D.nx) | 0) + 0.5) * 25 - c[1]) * u[1] > 60);
  verifie('CDC-42 ligne droite sous le vent : le feu ne la traverse pas', loin(A) > 100 && loin(B) === 0, `${loin(A)} cases au-delà sans ligne, ${loin(B)} avec`); }
{ const B = await feu({ departs: [...base.departs, { ...RETENUE, t: 0 }], cadre: [650000, 6165000, 696000, 6185000] }); verifie('un départ au milieu de la retenue de la Raho est dit sans feu', JSON.stringify(B.sansFeu) === '[1]', JSON.stringify(B.sansFeu)); }
// CDC-19 : trois points, chacun au milieu d'une grande tache d'un seul peuplement de la BD Forêt
const index = JSON.parse(readFileSync(D + 'index.json', 'utf8')), carte = creeCarte(index, async n => readFileSync(D + n + '.bin'));
verifie('chaque code de la BD Forêt a son mot', index.vegetation.every(([c]) => !c || MOTS[c]));
{ const G = await carte.domaine(655000, 6150000, 712000, 6190000, { couches: ['veg'], batiments: false });
  for (const [code, mot] of [['FF1G06-06', /chênes verts/], ['LA4', /garrigue/], ['FF1-10-10', /châtaigniers/]]) {
    const v = index.vegetation.findIndex(q => q[0] === code); let k = -1; for (let q = 0; q < G.veg.length && k < 0; q++) { const i = q % G.nx, j = (q / G.nx) | 0; if (G.veg[q] !== v || i < 6 || j < 6 || i > G.nx - 7 || j > G.ny - 7) continue; let n = 0; for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) if (G.veg[q + b * G.nx + a] === v) n++; if (n === 121) k = q; }
    const x = G.x0 + ((k % G.nx) + 0.5) * 25, y = G.y0 + (((k / G.nx) | 0) + 0.5) * 25, r = await decrit(carte, x, y); verifie(`CDC-19 ${code}`, k >= 0 && mot.test(r.texte) && r.source.includes(index.vegetation[v][1]) && r.feu === 'ici', `(${x}, ${y}) : ${r.texte} · ${r.source}`); } }
{ const r = await decrit(carte, RETENUE.x, RETENUE.y); verifie('au milieu de la retenue : rien ne brûle, et c’est dit', r.feu === null, r.texte); }
// le format : une sécheresse absente reste absente, une sécheresse donnée passe au calcul
{ const s = { version: 1, lieu: { commune: '66214', selection: null }, danger: { type: 'incendie', reglages: {}, departs: [{ x: P0[0], y: P0[1], t: 0 }, { x: P0[0] + 900, y: P0[1], t: 3600 }] }, evenements: [{ t: 60, type: 'vent', valeur: { vent: 30, vient: '140' } }, { t: 120, type: 'vent', valeur: { vent: 30, vient: '140', secheresse: 'extreme' } }], secours: {}, population: {} }, v = sc.verifie(s), d = sc.complete({ secheresse: 'sec', vents: [{ t: 0, vent: 40, vient: 320 }] }, v);
  verifie('format du scénario : anciens fichiers relus tels quels, sécheresse transmise', !('secheresse' in v.evenements[0].valeur) && v.evenements[1].valeur.secheresse === 'extreme' && d.departs[1].t === 3600 && sc.secheresseA(d, 100) === 'sec' && sc.secheresseA(d, 120) === 'extreme' && /sécheresse extrême/.test(sc.titreEvenement(v.evenements[1])), sc.titreEvenement(v.evenements[1])); }
{ const { lon, lat } = degres(...P0), g = [lon, lat], r = lambert93(lon, lat); verifie('coordonnées : aller et retour', Math.hypot(r.x - P0[0], r.y - P0[1]) < 0.05 && Math.abs(g[1] - 42.7) < 0.1, g.map(v => v.toFixed(5)).join(', ')); }
console.log(rate ? `RATÉ : ${rate}` : 'Tout est bon'); process.exit(rate ? 1 : 0);
