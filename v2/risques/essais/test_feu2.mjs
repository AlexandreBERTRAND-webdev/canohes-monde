// Vitesse du feu contre les cas témoins publiés (etude/incendie-modele.md, partie 4)
import { prepare, comportement, sousCouvert } from '../src/calcul/feu.js';
let rate = 0; const v = (n, a, b, t = 0.03) => { const ok = Math.abs(a / b - 1) < t; console.log(ok ? 'ok  ' : 'RATÉ', n, a.toFixed(3), 'attendu', b); if (!ok) rate++; };
{ const p = prepare('GS4', { mort1: 6, mort10: 7, mort100: 8, herbe: 60, bois: 90 }), w = sousCouvert(.5, 9.144, .5); const r = comportement(p, 9.25 / 3.6, 0, 1, 0, .3, w, null, 6, {}); v('Behave GS4 vitesse m/min', r.v * 60, 2.976); v('Behave GS4 intensité', r.I, 2073); v('Behave GS4 flamme', r.L, 2.6); v('longueur/largeur', 1 / Math.sqrt(1 - r.e ** 2), 1.159); }
const H = { mort1: 4, mort10: 5, mort100: 6, herbe: 30, bois: 70 }, f = (m, vent, g = 0, h = H) => { const r = comportement(prepare(m, h), vent / 3.6, 0, 1, 0, g, 0, null, 4, {}); return r; };
v('maquis haut V-MAa plat', f('VMAa', 40).v * 60, 41.2); v('intensité', f('VMAa', 40).I, 36700); v('pente 50 %', f('VMAa', 40, .5).v * 60, 47.8);
for (const [m, k] of [['VMMb', 1.5], ['VMAb', 1.4], ['VMMa', 2.4], ['SH5', 4.2], ['GS2', 1.4], ['GR2', 2.2], ['VHa', 5.1], ['VMH', 1.6]]) v(m + ' 40 km/h', f(m, 40).v * 3.6, k, .06);
console.log(rate ? 'RATÉ : ' + rate : 'Tout est bon'); process.exit(rate ? 1 : 0);
