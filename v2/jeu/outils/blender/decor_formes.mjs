// Vide les formes de code (formes_rue.js, formes_lieux.js, monuments.js) dans un fichier JSON que decor.py reprend : occlusion, niveaux de détail, export.
// Usage : node v2/jeu/outils/blender/decor_formes.mjs <sortie.json> [noms]
import { writeFileSync } from 'node:fs';
import { RUE } from '../../src/objets/formes_rue.js';
import { LIEUX } from '../../src/objets/formes_lieux.js';
import { MONUMENTS } from '../../src/objets/monuments.js';

const [sortie, ...noms] = process.argv.slice(2),
  TOUT = { ...RUE, ...LIEUX, ...MONUMENTS },
  R = {};
for (const n of noms.length ? noms : Object.keys(TOUT)) {
  const f = TOUT[n]();
  R[n] = { pos: [...f.pos].map(v => +v.toFixed(4)), nor: [...f.nor].map(v => +v.toFixed(3)), col: [...f.col], mat: [...f.mat], tein: [...f.tein], idx: [...f.idx] };
  if (!sortie.endsWith('.json')) console.log(n.padEnd(18), f.idx.length / 3, 'triangles', f.pos.length / 3, 'sommets');
}
if (sortie.endsWith('.json')) writeFileSync(sortie, JSON.stringify(R));
