// L'évacuation, sans navigateur : node test_evacuation.mjs [reseau.bin]. Un petit réseau fait à la main d'abord ; avec le fichier du réseau, Banyuls et Cerbère, puis Argelès l'été.
import { readFileSync } from 'node:fs';
import * as V from '../src/calcul/evacuation.js';
let rate = 0; const dit = (ok, t) => { console.log(ok ? 'ok   ' : 'RATÉ ', t); if (!ok) rate++; };
const h = s => (s === Infinity ? 'jamais' : (s / 3600).toFixed(2) + ' h');

/** Un réseau : E = [[a, b, longueur m, classe]], à double sens. */
function petit(nn, E, classes) {
  const ne = E.length, A = Int32Array.from(E, e => e[0]), B = Int32Array.from(E, e => e[1]), L = Float32Array.from(E, e => e[2]), P = Array.from({ length: nn }, () => []);
  E.forEach((e, i) => { P[e[0]].push(2 * i); P[e[1]].push(2 * i + 1); }); const S0 = new Int32Array(nn + 1); P.forEach((p, i) => { S0[i + 1] = S0[i] + p.length; });
  return { nn, ne, A, B, L, S0, S: Int32Array.from(P.flat()), ouvert: new Uint8Array(2 * ne).fill(1), secondes: Float32Array.from(L, l => l / 10), classe: Uint8Array.from(E, e => e[3]), classes };
}
const CLASSES = [{ evac: [600, 600], voies: 1 }, { evac: [300, 300], voies: 1 }];
/** 0 : le village. 3 : le lieu d'accueil. Par 1, la route courte ; par 2, le détour. */
const Q = petit(4, [[0, 1, 2000, 0], [1, 3, 2000, 0], [0, 2, 6000, 1], [2, 3, 6000, 1]], CLASSES);
const village = (o = {}) => [{ n: 0, h: 1000, e: 0, danger: Infinity, ordre: 7200, abri: Infinity, ...o }], R = { part: 100, preparation: 1800 };
const somme = E => { const s = E.serie; let e = 0; for (let i = 0; i < s.t.length; i++) e = Math.max(e, Math.abs(s.partir[i] + s.route[i] + s.arrives[i] - E.sims.retenu.partent)); return e; };
/** Le débit le plus fort, minute par minute et sur une heure, rapporté à la capacité retenue de la route. */
function charge(Q, E) { const T = E.trafic; let pire = 0; for (let i = 0; i < T.arcs.length; i++) { const [a, b] = Q.classes[Q.classe[T.arcs[i] >> 1]].evac, cap = (a + b) / 2; let s = 0; for (let m = 0; m < T.nm; m++) { const v = T.flux[i * T.nm + m]; s += v - (m >= 60 ? T.flux[i * T.nm + m - 60] : 0); pire = Math.max(pire, s / cap, (v * 60) / cap); } } return pire; }

const a = await V.evacue(Q, village(), [3], [], R), r = a.sims.retenu;
dit(Math.round(r.partent) === 1000 && Math.round(r.voitures) === 500, `1 000 habitants, ${Math.round(r.voitures)} voitures`);
dit(Math.abs(r.arrives - r.partent) < 1e-6 && r.bloques === 0, 'sans danger ni coupure, tout le monde arrive');
dit(somme(a) < 1e-6, 'partis, en route et arrivés font toujours le même total');
dit(charge(Q, a) <= 1.0001, `aucune route au-dessus de sa capacité (${charge(Q, a).toFixed(4)})`);
{ const g = await V.evacue(Q, village({ h: 5000 }), [3], [], R); dit(!a.trafic.arcs.includes(4) && g.trafic.arcs.includes(4) && charge(Q, g) <= 1.0001, 'cinq fois plus de monde : la file devient longue, une partie prend le détour'); }
dit(a.attente.length > 0 && a.attente[0].v > 10, `une file se forme : ${Math.round(a.attente[0].v)} voitures, ${Math.round(a.attente[0].s / 60)} min`);
dit(a.sims.bas.fin < r.fin && r.fin < a.sims.haut.fin, `fourchette de la fin : ${h(a.sims.bas.fin)}, ${h(r.fin)}, ${h(a.sims.haut.fin)}`);
dit(Math.abs(r.fin - a.sims.retenuAvant.fin - 3600) < 1, 'une heure plus tôt, tout finit une heure plus tôt');
const b = await V.evacue(Q, village({ ordre: 600 }), [3], [], R);
dit(Math.abs(b.sims.retenu.fin - b.sims.retenuAvant.fin - 600) < 1, 'l’ordre ne s’avance pas avant le début du scénario');

const c = await V.evacue(Q, village(), [3], [{ e: 0, t: 8000, voulu: true }], R);
dit(c.sims.retenu.bloques === 0 && c.sims.retenu.fin > r.fin && c.trafic.arcs.includes(4), `sortie principale coupée : le flux passe par le détour, fin ${h(c.sims.retenu.fin)} au lieu de ${h(r.fin)}`);
{ const T = c.trafic, i = T.rang.get(0); let apres = 0; for (let m = Math.ceil(8000 / 60) + 1 - T.m0; m < T.nm; m++) apres += T.flux[i * T.nm + m]; dit(Math.abs(apres) < 1e-3, 'plus personne n’entre sur la route coupée'); }
dit(somme(c) < 1e-6 && charge(Q, c) <= 1.0001, 'le total et les capacités tiennent encore');
const d = await V.evacue(Q, village(), [3], [{ e: 0, t: 8000, voulu: true }, { e: 2, t: 8600, voulu: false }], R), dr = d.sims.retenu;
dit(dr.bloques > 50 && Math.abs(dr.bloques + dr.arrives - dr.partent) < 1e-3, `toutes les sorties coupées : ${Math.round(dr.bloques)} bloqués sur ${Math.round(dr.partent)}`);
dit(Math.abs(d.bloques.reduce((s, q) => s + q.p, 0) - dr.bloques) < 1e-3 && d.bloques.some(q => q.n === 0), 'les bloqués ont un endroit');
dit(d.dernier > 7200 && d.dernier <= 8600, `dernier départ possible : ${h(d.dernier)}`);
dit(d.sims.retenuAvant.bloques < dr.bloques, `une heure plus tôt : ${Math.round(d.sims.retenuAvant.bloques)} bloqués`);
const f = await V.evacue(Q, village({ danger: 9000 }), [3], [{ e: 0, t: 8000, voulu: false }], R);
dit(f.sims.retenu.surpris > 0 && f.sims.retenuAvant.surpris < f.sims.retenu.surpris, `partis après l’arrivée du danger : ${Math.round(f.sims.retenu.surpris)}, une heure plus tôt ${Math.round(f.sims.retenuAvant.surpris)}`);
dit(f.sims.retenu.rejoints > 0, `sur la route quand le danger la coupe : ${Math.round(f.sims.retenu.rejoints)}`);
const g = await V.evacue(Q, village({ abri: 7200 + 1800 }), [3], [], R);
dit(Math.abs(g.sims.retenu.partent - 500) < 30, `« rester à l’abri » après 30 min : ${Math.round(g.sims.retenu.partent)} sont déjà partis`);
dit((await V.evacue(Q, village(), [3], [], { ...R, souffle: async () => false })) === null, 'une demande plus récente arrête le calcul');

// à pied : une plage à l'ouest, un talus à l'est, une rivière au milieu avec un pont
{ const nx = 100, ny = 40, N = nx * ny, D = { nx, ny, dx: 10, z: new Float32Array(N), mer: new Uint8Array(N), veg: new Uint8Array(N), aire: new Float32Array(N) }, ponts = new Uint8Array(N);
  for (let k = 0; k < N; k++) { const i = k % nx, j = (k / nx) | 0; D.z[k] = i < 60 ? 1 : 1 + (i - 60) * 0.5; if (i < 5) D.mer[k] = 1; if (i === 40) { D.veg[k] = 103; if (j === 20) ponts[k] = 1; } }
  const M = V.marchable(D, ponts), C = V.hauteurs(D, M, 5, () => false), G = [{ k: 20 * nx + 10, h: 200, e: 0, danger: Infinity, ordre: 0, abri: Infinity }], p = { ...R, preparation: 300, touche: () => Infinity };
  const E = V.aPied(D, M, G, C, { ...p, vitesse: 1 }), F = V.aPied(D, M, G, C, { ...p, vitesse: 0.5 }), l = E.temps.long;
  dit(C.length > 0 && C.every(k => D.z[k] >= 5), 'les hauteurs sont à 5 m ou plus');
  dit(l > 580 && l < 900, `marche vers la hauteur : ${Math.round(l / 60)} min pour 580 m à vol d’oiseau`);
  dit(Math.abs(F.temps.long / l - 2) < 0.01, 'deux fois moins vite, deux fois plus long');
  dit(E.chemins[0].k.includes(20 * nx + 40), 'on passe la rivière par le pont');
  dit(E.sims.retenu.fin <= 300 * 2.6 + l + 1 && somme(E) < 1e-6, `tous en hauteur à ${Math.round(E.sims.retenu.fin / 60)} min, total constant`);
  const K = V.aPied(D, V.marchable(D, new Uint8Array(N)), G, C, { ...p, vitesse: 1 }); dit(K.sims.retenu.bloques === 200 && K.sims.retenu.arrives === 0, 'sans pont, ils sont bloqués et comptés');
  const Z = V.aPied(D, M, G, C, { ...p, vitesse: 1, touche: k => (k % nx < 45 ? 200 : Infinity) }); dit(Z.sims.retenu.rejoints > 0 && Z.dernier < 200, 'la vague rejoint ceux qui marchent encore sur la plage');
}
dit(V.dangerEn({ x0: 0, y0: 0, nx: 3, ny: 1, dx: 50, t: [Infinity, Infinity, 700] }, 25, 25, 100) === 700 && V.dangerEn({ x0: 0, y0: 0, nx: 3, ny: 1, dx: 50, t: [Infinity, Infinity, 700] }, 25, 25, 50) === Infinity, 'le danger se cherche à la distance demandée');

const fichier = process.argv[2];
if (fichier) {
  const { prepareReseau } = await import('../../jeu/src/conduite/reseau_prepare.js'), P = await import('../src/preparees.js'), { gunzip } = await import('../src/calcul/grille.js'), { creeProche } = await import('../src/calcul/reseau.js');
  const tampon = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), D = new URL('../donnees/', import.meta.url), lit = n => tampon(readFileSync(new URL(n, D))), J = n => JSON.parse(readFileSync(new URL(n, D)));
  const N = prepareReseau(await gunzip(tampon(readFileSync(fichier)))), Q = await P.completeReseau(N, lit('routes.bin')), H = await P.lisPopulation(N, lit('population.bin')), ix = J('index.json'), ac = J('accueil.json'), proche = creeProche(N);
  const essai = async (noms, x, y, part, ete, coupes = []) => { const C = noms.map(n => ix.communes.findIndex(q => q[0] === n)), G = H.liste.filter(q => C.includes(q.c)).map(q => ({ n: q.n, h: q.h, e: 0, danger: Infinity, ordre: 0, abri: Infinity })); if (ete) for (const c of ac.campings.liste) if (C.includes(c.commune)) G.push({ n: proche(c.x, c.y, 2000), h: 0, e: c.emplacements || 0, danger: Infinity, ordre: 0, abri: Infinity }); const cib = []; for (let n = 0; n < N.nn; n++) if (Math.hypot(N.X[n] - x, N.Y[n] - y) < V.ABORDS) cib.push(n); const t = performance.now(), E = await V.evacue(Q, G, cib, coupes, { part, preparation: 1800 }); return Object.assign(E, { s: (performance.now() - t) / 1000 }); };
  const lieu = n => ac.salles.liste.find(s => s.nom.includes(n)), pv = lieu('Thierry Gonz'), elne = ac.salles.liste.find(s => ix.communes[s.commune][0] === 'Elne');
  const E = await essai(['Banyuls-sur-Mer', 'Cerbère'], pv.x, pv.y, 100, false), v = E.sims;
  dit(v.bas.fin < 5 * 3600 && v.haut.fin > 1.83 * 3600, `Banyuls et Cerbère vers Port-Vendres, tout le monde, hors saison : ${h(v.bas.fin)} à ${h(v.haut.fin)} (étude : 1 h 50 à 5 h), ${Math.round(v.bas.voitures)} à ${Math.round(v.haut.voitures)} voitures`);
  dit(somme(E) < 1e-3 && charge(Q, E) <= 1.001, `total constant, capacité tenue (${charge(Q, E).toFixed(4)})`);
  const T = E.trafic; let gros = 0, i0 = 0; for (let i = 0; i < T.arcs.length; i++) { let s = 0; for (let m = 0; m < T.nm; m++) s += T.flux[i * T.nm + m]; if (s > gros) { gros = s; i0 = i; } }
  const K = await essai(['Banyuls-sur-Mer', 'Cerbère'], pv.x, pv.y, 100, false, [{ e: T.arcs[i0] >> 1, t: 1800, voulu: true }]), k = K.sims.retenu;
  dit((k.fin > v.retenu.fin || k.bloques > 0) && somme(K) < 1e-3, `la route la plus chargée coupée à 30 min : fin ${h(k.fin)} au lieu de ${h(v.retenu.fin)}, ${Math.round(k.bloques)} bloqués (${K.s.toFixed(1)} s)`);
  const A = await essai(['Argelès-sur-Mer'], elne.x, elne.y, 65, true);
  dit(A.s < 10, `Argelès-sur-Mer l’été, ${Math.round(A.sims.retenu.partent)} personnes et ${Math.round(A.sims.retenu.voitures)} voitures : calcul en ${A.s.toFixed(1)} s (10 au plus)`);
  dit(somme(A) < 1e-2 && charge(Q, A) <= 1.001, `total constant, capacité tenue, fin ${h(A.sims.bas.fin)} à ${h(A.sims.haut.fin)}`);
} else console.log('      sans reseau.bin : Banyuls et Argelès ne sont pas rejoués');
console.log(rate ? `${rate} RATÉ` : 'Tout est bon'); process.exit(rate ? 1 : 0);
