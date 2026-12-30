// Calcule d'avance les crises proposées pour chaque commune, avec le travailleur de l'outil lui-même : ce qui est rangé est ce qu'il aurait envoyé.
//   node pretes.mjs <donnees du jeu> <sortie> [part=K/N] [communes=66038,66136] [cas=moyen,gloria]
//   node pretes.mjs --index <sortie> [<dossier des parts>...]   réunit les parts et écrit index.json (rate s'il manque un résultat)
// Crue : six scénarios par commune. Tempête en mer et tsunami : communes du littoral. Le reste (feu, séisme, route) se calcule en une à deux secondes, là où l'on touche la carte.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, copyFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { empreinte } from './empreinte.mjs';
import { cadre, auBord } from '../src/calcul/cadre.js';
import { cle, emballe, deballe } from '../src/pretes.js';
import { RISQUES } from '../src/ui/scenarios.js';
import { deplie, boite } from '../../jeu/src/interface/donnees.js';

const RQ = dirname(dirname(fileURLToPath(import.meta.url))), A = process.argv.slice(2), option = n => A.find(a => a.startsWith(n + '='))?.slice(n.length + 1);
const IMAGES = 56; // scénarios autres que celui proposé d'office : une image sur deux, l'outil glisse de l'une à l'autre

function demandes(donnees) {
  const C = JSON.parse(readFileSync(join(donnees, 'communes.json'), 'utf8')).map(c => ({ i: c.i, n: c.n, x: c.x, y: c.y, boites: c.c.map(deplie).map(boite) })), L = new Map();
  for (const risque of ['crue', 'submersion', 'tsunami']) {
    const R = RISQUES.find(r => r.id === risque), base = Object.fromEntries(R.champs.map(c => [c.id, c.v]));
    for (const c of C) {
      if (risque !== 'crue' && !auBord(c)) continue;
      for (const lieu of risque === 'crue' ? [null, { x: c.x, y: c.y }] : [null]) {
        const boites = cadre(risque, c, { lieu });
        for (const [cas] of R.champs.find(q => q.id === 'cas').v ? R.champs.find(q => q.id === 'cas').choix : []) {
          const P = { risque, cadre: boites, ...R.demande({ ...base, cas }, {}) }, k = cle(P), n = ((boites[2] - boites[0]) * (boites[3] - boites[1])) / 2500;
          if (!L.has(k)) L.set(k, { k, P, commune: c, cas, office: cas === base.cas, cout: risque === 'submersion' ? n / 15 : n });
        }
      }
    }
  }
  return [...L.values()];
}

if (A[0] === '--index') {
  const [, sortie, ...parts] = A, cles = [], E = new Set(); mkdirSync(sortie, { recursive: true });
  let octets = 0;
  for (const p of parts.length ? parts : [sortie]) for (const f of readdirSync(p)) {
    if (f.endsWith('.bin')) { if (p !== sortie) copyFileSync(join(p, f), join(sortie, f)); octets += readFileSync(join(p, f)).length; cles.push(f.slice(0, -4)); }
    else if (/^part.*\.json$/.test(f)) E.add(JSON.parse(readFileSync(join(p, f), 'utf8')).empreinte);
  }
  const voulus = process.env.DONNEES ? demandes(process.env.DONNEES).map(d => d.k) : cles, la = new Set(cles), manque = voulus.filter(k => !la.has(k));
  if (E.size !== 1 || [...E][0] !== empreinte(RQ)) { console.log('RATÉ : les parts ne viennent pas toutes de cette version', [...E].join(' ')); process.exit(1); }
  writeFileSync(join(sortie, 'index.json'), JSON.stringify({ empreinte: [...E][0], cles: [...la].sort() }));
  console.log(`${la.size} résultats prêts, ${(octets / 1e6).toFixed(0)} Mo, ${manque.length} manquants sur ${voulus.length}`);
  process.exit(manque.length ? 1 : 0);
}

const [donnees, sortie] = A, [K, N] = (option('part') || '0/1').split('/').map(Number), communes = option('communes')?.split(','), lesCas = option('cas')?.split(',');
mkdirSync(sortie, { recursive: true });
let L = demandes(donnees).filter(d => (!communes || communes.includes(d.commune.i)) && (!lesCas || lesCas.includes(d.cas)));
{ // le plus lourd d'abord, à la machine la moins chargée ; puis, dans chaque part, le scénario proposé d'office en premier
  const T = new Array(N).fill(0), parts = T.map(() => []);
  for (const d of L.sort((a, b) => b.cout - a.cout || (a.k < b.k ? -1 : 1))) { const m = T.indexOf(Math.min(...T)); T[m] += d.cout; parts[m].push(d); }
  L = parts[K].sort((a, b) => b.office - a.office);
}
const recus = [];
globalThis.postMessage = m => recus.push(m);
globalThis.fetch = async u => new Response(readFileSync(u.startsWith('risques/donnees/') ? join(RQ, u.slice(8)) : join(donnees, u.replace(/^donnees\//, ''))));
await import('../src/travailleur.js');
await globalThis.onmessage({ data: { type: 'base', base: '' } });

/** Relit le fichier et compare à ce que le calcul a envoyé. */
async function verifie(b, M) {
  let i = 0;
  const memes = (a, c, e, quoi) => { if (a.length !== c.length) throw new Error(quoi + ' : longueur'); for (let k = 0; k < a.length; k++) if (a[k] !== c[k] && !(Math.abs(a[k] - c[k]) <= e)) throw new Error(`${quoi}[${k}] : ${a[k]} au lieu de ${c[k]}`); };
  for await (const m of deballe(b)) {
    const o = M[i++];
    if (m.type !== o.type) throw new Error('ordre des messages');
    if (m.type === 'domaine') { memes(m.D.z, o.D.z, 0.006, 'relief'); memes(m.lit, o.lit, 0.006, 'lit'); memes(m.D.mer, o.D.mer, 0, 'mer'); if (o.D.officiel) memes(m.D.officiel, o.D.officiel, 0, 'officiel'); }
    else if (m.type === 'image') { memes(m.h, o.h, 0, 'hauteur'); memes(m.v, o.v, 0, 'vitesse'); }
    else if (m.type === 'fin') { for (const c of ['h', 'v', 'dv']) memes(m.max[c], o.max[c], 0.006, 'max ' + c); for (const c of ['ta', 't30']) memes(m.max[c], o.max[c], 2, 'heure ' + c); memes(m.max.deja, o.max.deja, 0, 'eau permanente'); if (JSON.stringify(m.bilan) !== JSON.stringify(o.bilan)) throw new Error('bilan'); }
    else if (m.type === 'routes') m.traces.forEach((t, j) => memes(t.p, o.traces[j].p, 0.06, 'tracé'));
  }
  if (i !== M.length) throw new Error('messages manquants');
}
let id = 0, rates = 0, octets = 0;
const t0 = Date.now();
for (const { k, P, commune, cas, office } of L) {
  const f = join(sortie, k + '.bin'); if (existsSync(f)) continue;
  recus.length = 0; const t = Date.now();
  await globalThis.onmessage({ data: { type: 'calcule', id: ++id, ...P, ...(office || P.risque === 'submersion' ? {} : { images: IMAGES }) } });
  try {
    const e = recus.find(m => m.type === 'erreur'); if (e) throw new Error(e.pile || e.message);
    if (!recus.some(m => m.type === 'fin') || recus.at(-1).type !== 'routes' || recus.at(-1).erreur) throw new Error('calcul incomplet ' + (recus.at(-1).erreur || ''));
    const b = gzipSync(emballe(recus), { level: 9 }); await verifie(b, recus); writeFileSync(f, b); octets += b.length;
    console.log(`${commune.n} ${P.risque} ${cas} : ${((Date.now() - t) / 1000).toFixed(0)} s, ${(b.length / 1024).toFixed(0)} ko`);
  } catch (e) { rates++; console.log(`RATÉ ${commune.n} ${P.risque} ${cas} : ${e.message}`); }
}
writeFileSync(join(sortie, `part-${K}.json`), JSON.stringify({ empreinte: empreinte(RQ), demandes: L.length, rates }));
console.log(`${rates ? 'RATÉ : ' + rates + ' sur ' : 'Tout est bon : '}${L.length} résultats, ${(octets / 1e6).toFixed(1)} Mo, ${((Date.now() - t0) / 60000).toFixed(0)} min`);
process.exit(rates ? 1 : 0);
