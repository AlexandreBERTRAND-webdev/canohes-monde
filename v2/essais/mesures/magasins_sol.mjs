// Ce que des blocs calculés posent au sol autour des magasins : totems, stations et pompes, voitures garées, murs et clôtures, axes des voies (en Lambert-93), pour magasins_sol.py.
// Usage : node v2/essais/mesures/magasins_sol.mjs <sortie.json> <bloc/d.bin ou ix_iy.bin> ...   (fflate : npm ci dans v2/jeu)
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from '../../jeu/node_modules/fflate/esm/index.mjs';
import { ouvre, routes } from '../../jeu/src/noyau/decode.js';

const S = {};
for (const f of process.argv.slice(3)) {
  const lu = readFileSync(f),
    u = lu[0] === 31 && lu[1] === 139 ? gunzipSync(lu) : new Uint8Array(lu),
    { entete: E, tab } = ouvre(u.buffer.byteLength === u.byteLength ? u.buffer : u.slice().buffer);
  routes(E, tab);
  const D = E.decor || {},
    nom = f.match(/(\d+_\d+)(?!.*\d+_\d+)/)[1],
    [X0, Y0] = nom.split('_').map(v => v * 2000),
    place = L => (L || []).map(c => [c[0] + X0, c[1] + Y0, ...c.slice(2)]),
    V = D.voitures ? tab(D.voitures) : [],
    voitures = [],
    clotures = [];
  for (let i = 0; i < V.length; i += 5) voitures.push([V[i] + X0, V[i + 1] + Y0, V[i + 3]].map(v => +v.toFixed(2)));
  if (D.clot) {
    const p = tab(D.clot.p),
      g = tab(D.clot.g);
    for (let i = 0; i < p.length; i += 4) clotures.push([p[i] / 30 - 20 + X0, p[i + 1] / 30 - 20 + Y0, p[i + 2] / 30 - 20 + X0, p[i + 3] / 30 - 20 + Y0, g[i], g[i + 1] / 20].map(v => +v.toFixed(2)));
  }
  S[nom] = {
    totems: place(D.totems),
    stations: place(D.stations),
    voitures,
    clotures,
    rue: (D.commerces || []).filter(c => !c[12]).map(c => [c[8] + X0, c[9] + Y0]),   // boutiques à enseigne de rue : leur vitrine n'est pas forcément sur le mur d'entrée de l'inventaire
    routes: E.routes.map(r => ({ p: Array.from(r.p, (v, i) => +(v + (i % 3 === 0 ? X0 : i % 3 === 1 ? Y0 : 0)).toFixed(2)), l: r.l, n: r.n, niv: r.niv, nom: r.nom })),
  };
}
writeFileSync(process.argv[2], JSON.stringify(S));
console.log(Object.keys(S).length, 'blocs lus');
