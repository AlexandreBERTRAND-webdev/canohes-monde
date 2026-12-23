// Vérifie le codage serré : node test_format.mjs <dossier du bloc> [<triangles attendus.bin>]. Relit d.bin et n.bin avec le décodeur du jeu et mesure le temps.
// triangles attendus : un conteneur { tuiles: { couche: { "i_j": { pos, col, uv?, sty? } } } } en mètres, pour comparer triangle par triangle.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { couche, decompresse, ouvre, routes } from '../jeu/src/noyau/decode.js';

const [dos, attendu] = process.argv.slice(2);
let faux = 0;
const lis = async f => ouvre(await decompresse(new Response(readFileSync(join(dos, f)))));
const vus = {};
for (const f of ['d.bin', 'n.bin']) {
  const t0 = performance.now(), { entete, tab } = await lis(f), t1 = performance.now();
  let n = 0;
  for (const d of entete.couches) for (const t of couche(d, tab)) { n += t.tab.pos.length / 9; (vus[d.nom] ||= []).push(t); }
  if (entete.routes) routes(entete, tab);
  console.log(`${f} : ${n} triangles, ouvert en ${(t1 - t0).toFixed(0)} ms, remonté en ${(performance.now() - t1).toFixed(0)} ms ; formes ${JSON.stringify(entete.ter?.h)} ${JSON.stringify(entete.occ?.d)} ${JSON.stringify(entete.sol?.d)}`);
  if (entete.ter) console.log('  relief', tab(entete.ter.h).slice(0, 4), 'route', entete.routes?.[0]?.p.slice(0, 6));
}
if (attendu && existsSync(attendu)) {
  const { entete, tab } = ouvre(readFileSync(attendu).buffer.slice(0));
  for (const [nom, L] of Object.entries(entete.tuiles)) for (const [cle, d] of Object.entries(L)) {
    const t = vus[nom].find(q => `${q.i}_${q.j}` === cle), A = Object.fromEntries(['pos', 'col', 'uv', 'sty'].filter(k => d[k]).map(k => [k, tab(d[k])])), nt = A.pos.length / 9, S = new Map();
    const code = (P, C, U, Y, o, e) => { const r = []; for (let v = 0; v < 3; v++) { for (let x = 0; x < 3; x++) r.push(Math.round((o ? o[x] + (e[x] * P[v * 3 + x]) / 65535 : P[v * 3 + x]) / (x === 1 ? 0.005 : 0.01))); r.push(...C.slice(v * 3, v * 3 + 3), ...(U ? U.slice(v * 2, v * 2 + 2) : []), ...(Y ? [Y[v]] : [])); } return r.join(); };
    const par = (T, i, o, e) => code(T.pos.subarray(i * 9, i * 9 + 9), T.col.subarray(i * 9, i * 9 + 9), T.uv?.subarray(i * 6, i * 6 + 6), T.sty?.subarray(i * 3, i * 3 + 3), o, e);
    for (let i = 0; i < nt; i++) { const c = par(A, i, [0, 0, 0], [65535, 65535, 65535]); S.set(c, (S.get(c) || 0) + 1); }
    let m = 0;
    for (let i = 0; i < t.tab.pos.length / 9; i++) { const c = par(t.tab, i, t.o, t.e), n = S.get(c); n ? S.set(c, n - 1) : m++; }
    if (m || nt !== t.tab.pos.length / 9) { faux++; console.log('ÉCART', nom, cle, m, 'triangles sur', nt); }
  }
  console.log(faux ? 'ÉCHEC' : 'identique au quadrillage près');
}
process.exitCode = faux ? 1 : 0;
