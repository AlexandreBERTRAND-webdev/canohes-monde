// Essai des données préparées (lot 3) : CDC-49, CDC-51, et ce dont les lots 6 et 7 ont besoin. Sans réseau.
//   [DONNEES=dossier] node test_preparees.mjs <reseau.bin>
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { prepareReseau } from '../../jeu/src/conduite/reseau_prepare.js';
import { gunzip } from '../src/calcul/grille.js';
import { temps, trajet, creeProche } from '../src/calcul/reseau.js';
import { completeReseau, lisPopulation, lisIsochrones, signature } from '../src/preparees.js';

const D = process.env.DONNEES || new URL('../donnees', import.meta.url).pathname, lis = f => readFileSync(join(D, f)), js = f => JSON.parse(lis(f)), rates = [];
const dit = (quoi, bon, detail = '') => { console.log(`${bon ? 'oui' : 'NON'}  ${quoi}${detail ? ' : ' + detail : ''}`); if (!bon) rates.push(quoi); };
const index = js('index.json'), secours = js('secours.json'), accueil = js('accueil.json'), R = prepareReseau(await gunzip(readFileSync(process.argv[2])));

// ── CDC-49 : les casernes ──
const C = secours.centres;
dit('CDC-49  41 centres', C.length === 41 && new Set(C.map(c => c.nom)).size === 41, String(C.length));
dit('CDC-49  nom et position seulement', C.every(c => Object.keys(c).sort().join() === 'nom,x,y'));
dit("CDC-49  ni centre d'appels, ni direction", !C.some(c => /codis|cta|direction|état-major/i.test(c.nom)));
{
  // chaque centre tombe sur une caserne de la BD TOPO déjà connue de l'outil, sauf Banyuls, que l'IGN n'a pas
  const F = index.etablissements.filter(e => e[0] === 'pompiers'), L = C.filter(c => Math.min(...F.map(f => Math.hypot(f[2] - c.x, f[3] - c.y))) > 60).map(c => c.nom);
  dit('CDC-49  position du bâtiment', L.join() === 'Banyuls-sur-Mer', `sans caserne de l'IGN à moins de 60 m : ${L.join(', ')}`);
}

// ── dépôt public : ni téléphone, ni adresse électronique, ni grade, dans aucun fichier du lot ni dans les sources recopiées ──
{
  const S = new URL('../prepare/sources/', import.meta.url).pathname, entete = f => { const b = gunzipSync(lis(f)); return b.subarray(4, 4 + b.readUInt32LE(0)); };
  const T = { secours: lis('secours.json'), accueil: lis('accueil.json'), routes: entete('routes.bin'), isochrones: entete('isochrones.bin'), population: entete('population.bin'), bdtopo: gunzipSync(readFileSync(S + 'bdtopo_campings_casernes.geojson.gz')) };
  for (const f of ['sdis66_centres.json', 'data_es_66.json', 'insee_campings_66.json']) T[f] = readFileSync(S + f);
  const motifs = [['téléphone', /(?<![\d.])(?:\+33 ?|0)[1-9](?:[ .-]?\d\d){4}(?![\d.])/], ['adresse électronique', /[\w.-]+@[\w-]+\.\w+/], ['grade', /(?<!\p{L})(?:Monsieur|Capitaine|Lieutenant|Adjudant|Commandant)(?!\p{L})/iu], ['champ de contact', /"(?:tel|telephone|phone|mail|email|contact|responsable|effectif)[^"]*":/i]], mal = [];
  for (const [f, b] of Object.entries(T)) for (const [n, r] of motifs) { const m = b.toString('utf8').match(r); if (m) mal.push(`${f} ${n} « ${m[0]} »`); }
  dit('dépôt public  ni téléphone, ni contact, ni grade', !mal.length, mal.join(' ; ') || `${Object.keys(T).length} fichiers relus`);
}

// ── réseau complété ──
const Q = await completeReseau(R, lis('routes.bin')), ici = await completeReseau(R, lis('routes.bin'), { voisins: false }), P = await lisPopulation(R, lis('population.bin')), I = await lisIsochrones(lis('isochrones.bin'));
dit('réseau  les numéros du jeu ne changent pas', Q.nn0 === R.nn && Q.ne0 === R.ne && [0, 777, R.ne - 1].every(e => Q.A[e] === R.A[e] && Q.B[e] === R.B[e] && Q.L[e] === R.L[e] && Q.PX[Q.D[e]] === R.PX[R.D[e]]), `${Q.ne - R.ne} tronçons voisins`);
{
  let faux = -1;
  for (let e = R.ne; e < Q.ne && faux < 0; e++) { let l = 0; for (let i = Q.D[e]; i < Q.D[e + 1] - 1; i++) l += Math.hypot(Q.PX[i + 1] - Q.PX[i], Q.PY[i + 1] - Q.PY[i]); if (Math.abs(l - Q.L[e]) > 20 + 0.05 * Q.L[e]) faux = e; }
  dit('réseau  tracé des voisins complet', faux < 0 && Q.D[Q.ne] === Q.PX.length, faux < 0 ? '' : 'tronçon ' + faux);
}
dit('réseau  vitesse et capacité sur chaque tronçon', Q.vmoy.every(v => v >= 5 && v <= 130) && Q.classe.every(c => Q.classes[c]?.cap >= 100) && Q.secondes.every(s => s > 0 && s < 7200));
dit("réseau  débit d'évacuation : jamais plus que la capacité", Q.classes.every(c => c.evac[0] <= c.evac[1] && c.evac[1] <= c.cap && c.evac[1] <= 1300 * c.voies), 'route à deux voies ' + Q.classes.find(c => c.nom === 'route à deux voies').evac.join(' à '));
{ let refus = false; try { await completeReseau({ ...R, X: R.X.map(v => v + 1) }, lis('routes.bin')); } catch { refus = true; } dit('réseau  un réseau différent est refusé', refus && signature(R) > 0); }
{
  const proche = creeProche(R), V = { prades: [652491, 6168478], bourgmadame: [613400, 6149000], boulou: [685470, 6157894], cerbere: [713759, 6149570] };
  const N = Object.fromEntries(Object.entries(V).map(([k, p]) => [k, proche(...p, 1500)])), va = (G, a, b, coupe) => trajet(G, a, b, coupe, G.facteur), min = t => (t.s / 60).toFixed(0) + ' min';
  // la vallée de la Têt et ses versants coupés en amont d'Olette : la Cerdagne rejoint Prades par l'Aude
  const a = va(Q, N.bourgmadame, N.prades, null), coupe = new Uint8Array(Q.ne);
  for (let e = 0; e < Q.ne0; e++) if (Q.X[Q.A[e]] > 634000 !== Q.X[Q.B[e]] > 634000) coupe[e] = 1;
  const b = va(Q, N.bourgmadame, N.prades, coupe), c = va(ici, N.bourgmadame, N.prades, coupe.subarray(0, ici.ne)), L = new Set((b?.arcs || []).filter(d => d >> 1 >= Q.ne0).map(d => Q.ref(d >> 1)));
  dit('routes voisines  vallée de la Têt coupée : détour hors du 66', b && L.has('D118') && b.s > a.s && (!c || c.s >= b.s), b ? `${min(a)}, puis ${min(b)} par ${[...L].filter(Boolean).slice(0, 6).join(', ')} ; en restant dans le 66 : ${c ? min(c) : 'aucun trajet'}` : 'aucun trajet');
  // les passages vers l'Espagne, dans les deux sens
  const loin = creeProche(Q);
  for (const [nom, d, x, y] of [['Le Boulou, Figueras', 'boulou', 697500, 6130100], ['Cerbère, Portbou', 'cerbere', 713300, 6148000], ['Bourg-Madame, Puigcerdà', 'bourgmadame', 611900, 6148700]]) {
    const n = loin(x, y, 1500), t = va(Q, N[d], n, null), r = va(Q, n, N[d], null);
    dit(`routes voisines  ${nom}`, t && r && Math.max(t.s, r.s) < 2700 && Math.max(t.s / r.s, r.s / t.s) < 1.7, t && r ? `${min(t)} à l'aller, ${min(r)} au retour` : 'pas de trajet');
  }
}

// ── habitants par noeud ──
{
  const h = P.liste.reduce((s, q) => s + q.h, 0), l = Object.values(P.loin).reduce((s, v) => s + v, 0), attendu = index.communes.reduce((s, c) => s + (c[2] || 0), 0);
  dit('habitants par noeud  le compte y est', Math.abs(h + l - attendu) < 0.005 * attendu && P.liste.every(q => q.n < R.nn && q.c < index.communes.length && q.h > 0), `${Math.round(h + l)} sur ${attendu}, dont ${Math.round(l)} loin de toute route`);
}

// ── CDC-51 : zones à 10, 15 et 20 minutes ──
{
  dit('CDC-51  zones à 10, 15 et 20 min', I.seuils.join() === '10,15,20' && I.seuils.every(s => I.contours[s].length > 0), I.seuils.map(s => `${s} min : ${I.population[s]} %`).join(', '));
  dit('CDC-51  au moins 93 % des habitants à 15 min', I.population[15] >= 93 && I.population[15] <= 98.5, `${I.population[15]} %, le SDIS annonce plus de 95 %`);
  // les contours disent la même chose que la grille, et le calcul refait depuis les noeuds aussi
  const dans = (L, x, y) => { let d = false; for (const A of L) for (let i = 0, j = A.length - 2; i < A.length; j = i, i += 2) if (A[i + 1] > y !== A[j + 1] > y && x < ((A[j] - A[i]) * (y - A[i + 1])) / (A[j + 1] - A[i + 1]) + A[i]) d = !d; return d; };
  const X = P.liste.filter((_, i) => i % 40 === 0), t = temps(Q, I.noeuds, null, { facteur: Q.facteur, max: 3600 });
  let egal = 0, pop = 0, tout = 0;
  for (const q of X) { const m = I.minutes(R.X[q.n], R.Y[q.n]); egal += (m !== null && m <= 15) === dans(I.contours[15], R.X[q.n], R.Y[q.n]); }
  for (const q of P.liste) { tout += q.h; if (t[q.n] <= 900) pop += q.h; }
  dit('CDC-51  contours fidèles au calcul', egal / X.length > 0.95, `${((egal / X.length) * 100).toFixed(1)} % de ${X.length} lieux`);
  dit('CDC-51  refait depuis les 41 centres', I.noeuds.length === 41 && Math.abs((pop / tout) * 100 - I.population[15]) < 2, `${((pop / tout) * 100).toFixed(1)} % par le noeud le plus proche`);
}

// ── lieux d'accueil ──
{
  const L = accueil.salles.liste, K = accueil.campings.liste;
  dit('accueil  salles de 400 m² et plus, places théoriques', L.length === 110 && L.every(s => s.nom && s.m2 >= 400 && s.commune >= 0 && (s.m2_a_verifier ? !s.places : s.places[0] < s.places[1])) && accueil.salles.statut === 'supposé', `${L.length} (111 dans le fichier du ministère, moins le gymnase du centre pénitentiaire)`);
  const e = K.reduce((s, c) => s + (c.emplacements || 0), 0) + accueil.campings.sans_contour.reduce((s, c) => s + c.emplacements, 0);
  dit('accueil  campings et emplacements', K.length === 190 && Math.abs(e - 32634) < 40, `${K.length} campings, ${e} emplacements pour 32 634 selon l'Insee`);
  const seuls = K.filter(c => c.position_seule), zero = [...K, ...accueil.campings.sans_contour].filter(c => c.emplacements === 0);
  dit('accueil  aucun camping à 0 emplacement', !zero.length, zero.map(c => c.nom || 'commune ' + c.commune).join(', '));
  const mal = K.filter(c => (c.position_seule ? 'contour' in c || 'm2' in c : !(c.m2 >= 200 && c.contour?.length >= 6)));
  dit('accueil  un vrai contour ou une position seule', !mal.length && seuls.length > 0, mal.map(c => c.nom).join(', ') || `${K.length - seuls.length} contours, ${seuls.length} positions seules : ${seuls.map(c => c.nom).join(', ')}`);
}
console.log(rates.length ? `RATÉ : ${rates.join(' ; ')}` : 'Tout est bon');
process.exit(rates.length ? 1 : 0);
