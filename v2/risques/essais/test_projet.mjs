// Contrôle du mode projet sur des lieux dont on connaît la réponse. node v2/risques/essais/test_projet.mjs
import { carte, index } from './lis.mjs';
import * as P from '../src/calcul/projet.js';
let rate = 0; const verifie = (n, ok, d) => { console.log(ok ? 'ok  ' : 'RATÉ', n, ':', d); if (!ok) rate++; };
{ const E = P.emprise({ x: 0, y: 0, cap: Math.PI / 2, l: 40, p: 10 }), X = E.map(e => e[0]), Y = E.map(e => e[1]); verifie('emprise tournée', Math.abs(Math.max(...Y) - 20) < 1e-6 && Math.abs(Math.max(...X) - 5) < 1e-6, `${Math.max(...X).toFixed(1)} × ${Math.max(...Y).toFixed(1)}`); }
const LIEUX = {
  'Canet, front de mer': { x: 702780, y: 6177300, dit: (n, R) => !R.relief.eau && n.mer >= 1 && n.tsunami >= 1 && n.incendie <= 2 },
  'Perpignan, berge de la Têt': { x: 690700, y: 6178120, dit: n => n.crue >= 2 && n.mer === 0 },
  'Garrigue au-dessus de Cases-de-Pène': { x: 679500, y: 6187300, dit: n => n.incendie >= 2 && n.mer === 0 },
  'Font-Romeu': { x: 624300, y: 6156700, dit: n => n.mer === 0 && n.tsunami === 0 },
};
for (const [nom, l] of Object.entries(LIEUX)) {
  const D = await carte.domaine(l.x - 5000, l.y - 5000, Math.max(l.x + 5000, l.x > 690000 ? 712000 : 0), l.y + 5000, { couches: ['est', 'nord', 'veg', 'bati', 'dir', 'aire', 'mer', 'bas'], tri: index.tri }), K = P.cases(D, P.emprise({ ...l, l: 40, p: 30 })), t = performance.now();
  const R = { relief: P.relief(D, K), officiel: P.officiel(D, K, index.tri), mer: P.mer(D, K), riviere: P.riviere(D, K), vegetation: P.vegetation(D, index, K), seisme: P.seismes(l.x, l.y), feu: P.feu(D, index, K) }, n = P.niveaux(R);
  verifie(nom, l.dit(n, R), JSON.stringify(n) + ` en ${((performance.now() - t) / 1000).toFixed(1)} s`);
  console.log('     ', JSON.stringify(R, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
}
console.log(rate ? `RATÉ : ${rate}` : 'Tout est bon'); process.exit(rate ? 1 : 0);
