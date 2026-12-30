// L'arrivée des secours, sans navigateur : trajets, routes coupées, centres indisponibles, détail qui s'additionne (CDC-47, 50, 52, 53, 55).
// node v2/risques/essais/test_secours.mjs <reseau.bin> [--ign]   (--ign : six trajets comparés au service d'itinéraire de l'IGN, 15 % d'écart au plus)
import { readFileSync } from 'node:fs';
import { prepareReseau } from '../../jeu/src/conduite/reseau_prepare.js';
import { gunzip } from '../src/calcul/grille.js';
import { detour } from '../src/calcul/reseau.js';
import { completeReseau, lisIsochrones } from '../src/preparees.js';
import { prepareSecours, arrivee, trace, fourchette, vol, APPEL } from '../src/calcul/secours.js';
import { versGeo } from './geo.mjs';
let rate = 0; const dit = (n, ok, d = '') => { console.log(ok ? 'ok  ' : 'RATÉ', n, d); if (!ok) rate++; return ok; };
const D = new URL('../donnees/', import.meta.url), lis = n => readFileSync(new URL(n, D)), R = prepareReseau(await gunzip(readFileSync(process.argv[2]))), Q = await completeReseau(R, lis('routes.bin')), N = prepareSecours(Q, JSON.parse(lis('secours.json')).centres, (await lisIsochrones(lis('isochrones.bin'))).noeuds);
const min = s => (s / 60).toFixed(1), nom = e => R.noms[R.nom[e]] || R.nums[R.num[e]] || 'voie sans nom', dep = 8 * 60;
const demande = (p, o = {}) => arrivee(N, { x: p[0], y: p[1], appel: 0, miseEnRoute: 5, indisponibles: [], coupes: [], feu: false, ...o });
const suivi = (c, coupes) => { const q = new Map(coupes.map(k => [k.e, k.t])); return c.arcs.every((a, k) => !(q.get(a >> 1) <= c.heures[k])); }; // aucun tronçon pris après sa coupure
const FEU = [660071, 6179012]; // Trévillach, départ de référence

const t0 = performance.now(), A = demande(FEU); console.log(`     ${A.centres.length} centres en ${(performance.now() - t0).toFixed(0)} ms :`, A.centres.map(c => `${c.nom} ${min(c.s)} min`).join(', '));
const a = A.centres[0]; dit('le premier centre est celui de la route libre', a.nom === A.libre.nom && Math.abs(a.s - A.libre.s) < 2 && A.cause === null && a.fin === 'point', `${a.nom}, ${min(a.s)} min contre ${min(A.libre.s)}, cause ${JSON.stringify(A.cause)}, ${a.fin}, à ${a.reste.toFixed(0)} m du point`);
dit('du premier arrivé au dernier', A.centres.every((c, i, L) => !i || c.t >= L[i - 1].t) && A.centres.length === 5);
{ const t = trace(Q, a), c = N.centres.find(c => c.nom === a.nom); dit('le trajet part de la caserne et ses heures avancent', Math.hypot(t.p[0] - c.x, t.p[1] - c.y) < 400 && t.h.every((h, i) => !i || h >= t.h[i - 1]) && Math.abs(t.h.at(-1) - a.t) < 1 && t.h[0] === dep, `${t.h.length} points`); let trou = 0; for (let i = 2; i < t.p.length; i += 2) trou = Math.max(trou, Math.hypot(t.p[i] - t.p[i - 2], t.p[i + 1] - t.p[i - 1])); console.log(`     plus long segment : ${trou.toFixed(0)} m`); }
{ let ok = true; for (let s = 5; s < 5000; s += 7) for (const m of [1, 5, 20]) { const f = fourchette(s, m); ok &&= f.appel + m + f.route[0] === f.total[0] && f.appel + m + f.route[1] === f.total[1] && f.total[0] * 60 <= APPEL + m * 60 + s && f.total[1] * 60 >= APPEL + m * 60 + s; } dit('CDC-50 le détail s’additionne et l’arrivée est dans la fourchette', ok, JSON.stringify(fourchette(a.s, 5))); }

// CDC-52 : la route du premier engin est coupée, avant son départ puis pendant son trajet
{ const e = a.arcs[a.arcs.length >> 1] >> 1, K = [{ e, t: 0, voulu: true }], B = demande(FEU, { coupes: K }), b = B.centres[0]; dit('CDC-52 coupée avant le départ : autre trajet ou autre centre, plus long, et la cause est rendue', b.t > a.t && suivi(b, K) && B.cause?.e === e, `${nom(e)} coupée : ${b.nom}, ${min(b.s)} min au lieu de ${min(a.s)}`);
  const i = 6, K2 = [{ e: a.arcs[i + 3] >> 1, t: a.heures[i] + 1, voulu: true }], C = demande(FEU, { coupes: K2 }), c = C.centres.find(c => c.nom === a.nom), r = c?.arcs.findIndex((q, k) => q !== a.arcs[k]); dit('CDC-52 coupée pendant le trajet : même début, puis il repart de là où il est', c && c.refaits.length === 1 && r >= i && c.t > a.t && suivi(c, K2), `${nom(K2[0].e)} coupée à ${min(K2[0].t)} min : ${min(c.s)} min au lieu de ${min(a.s)}`);
  const L = demande(FEU, { coupes: [{ e, t: 5 * 3600, voulu: true }] }); dit('CDC-52 coupée après le passage : rien ne change', L.centres[0].t === a.t && L.cause === null);
  const d = detour(Q, e, Uint8Array.from({ length: Q.ne }, (_, k) => +(k === e)), Q.facteur); dit('CDC-47 le détour évite le tronçon', d && d.arcs.every(q => q >> 1 !== e) && d.m > d.m0, `${nom(e)} : ${(d.m0 / 1000).toFixed(1)} km avant, ${(d.m / 1000).toFixed(1)} km après`); }
// CDC-53
{ const B = demande(FEU, { indisponibles: [a.nom] }); dit('CDC-53 centre indisponible : le classement se refait', B.centres.every(c => c.nom !== a.nom) && B.centres[0].nom === A.centres[1].nom, B.centres.map(c => c.nom).join(', ')); const C = demande(FEU, { miseEnRoute: 12 }); dit('CDC-53 mise en route plus longue : l’arrivée recule d’autant', Math.abs(C.centres[0].t - a.t - 420) < 1); }
dit('tous indisponibles : dit, pas de délai', demande(FEU, { indisponibles: N.centres.map(c => c.nom) }).aucun === 'centre');
// le feu devant le point : on s'arrête à son contact ; l'eau autour du point : au plus près
{ const K = []; for (let e = 0; e < R.ne; e++) if (Math.hypot(Q.X[Q.A[e]] - FEU[0], Q.Y[Q.A[e]] - FEU[1]) < 700) K.push({ e, t: 0 }); const B = demande(FEU, { feu: true, coupes: K }).centres[0]; dit('arrêté par le feu près du point : arrivé à son contact', B.fin === 'contact' && B.reste < 2000 && suivi(B, K), `à ${B.reste.toFixed(0)} m`); const C = demande(FEU, { coupes: K }).centres[0]; dit('point sans route : au plus près, et la distance est dite', C.fin === 'bord' && C.reste > 200 && C.reste < 2000 && suivi(C, K), `à ${C.reste.toFixed(0)} m`); }
{ const v = vol('canadair', 691300, 6177400), w = vol('dash', 691300, 6177400); dit('CDC-55 vol de Nîmes à Perpignan', Math.abs(v.s / 60 - 31) < 1 && Math.abs(w.s / 60 - 16) < 1, `${min(v.s)} et ${min(w.s)} min, ${(v.m / 1000).toFixed(0)} km`); }

if (process.argv.includes('--ign')) {
  // les lieux de référence du cahier des charges, et la montagne ; chaque fois, le trajet que l'outil montre
  const V = { 'Trévillach, départ du feu': FEU, 'Mairie de Collioure': 'Collioure', 'Mairie de Canohès': 'Canohès', 'Mairie de Villefranche-de-Conflent': 'Villefranche-de-Conflent', 'Mairie des Angles': 'Les Angles', 'Mairie de Lamanère': 'Lamanère' }, communes = JSON.parse(readFileSync(process.env.COMMUNES));
  const ign = async (p, q) => { for (let k = 0; k < 5; k++) { await new Promise(r => setTimeout(r, k ? 3000 * k : 400)); const g = n => versGeo(Q.X[n], Q.Y[n]).map(v => v.toFixed(6)).join(','), r = await fetch(`https://data.geopf.fr/navigation/itineraire?resource=bdtopo-osrm&profile=car&optimization=fastest&start=${g(p)}&end=${g(q)}&timeUnit=second&distanceUnit=meter&getSteps=false`).catch(() => null), j = r?.ok && (await r.json().catch(() => null)); if (j) return j; } throw new Error('le service de l’IGN ne répond pas'); };
  for (const [n, v] of Object.entries(V)) { const c = Array.isArray(v) ? null : communes.find(c => c.n === v), r = demande(c ? [c.x, c.y] : v).centres[0], fin = r.arcs.at(-1), i = await ign(N.centres.find(c => c.nom === r.nom).n, fin & 1 ? Q.A[fin >> 1] : Q.B[fin >> 1]), e = r.s / i.duration - 1, km = r.arcs.reduce((s, a) => s + Q.L[a >> 1], 0) / 1000; dit(`IGN : ${r.nom} vers ${n}`, Math.abs(e) <= 0.15, `${min(r.s)} min, ${km.toFixed(1)} km ; IGN ${min(i.duration)} min, ${(i.distance / 1000).toFixed(1)} km ; écart ${(100 * e).toFixed(0)} %`); }
}
console.log(rate ? `RATÉ : ${rate}` : 'Tout est bon'); process.exit(rate ? 1 : 0);
