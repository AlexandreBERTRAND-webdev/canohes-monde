// Le séisme de 1996 rejoué sur les localités dont l'étude garde l'intensité observée (etude/seisme-alea.md, 4.1). Les 23 localités du contrôle d'origine n'ont pas toutes été notées : ce fichier vérifie que la formule rend les mêmes valeurs qu'alors.
// node v2/risques/essais/test_seisme.mjs
import { intensite, SEISMES } from '../src/calcul/seisme.js';
const S = SEISMES[1996], T = [['Albières', 25, 5, 5.1], ['Amélie-les-Bains', 29, 4.5, 4.9], ['Albas', 32, 4, 4.9], ['Alet-les-Bains', 39, 5, 4.6], ['Ajac', 50, 4, 4.3], ['Alairac', 57, 4.5, 4.1]];
let rate = 0, pres = 0; const dit = (ok, t) => { console.log(ok ? 'ok   ' : 'RATÉ ', t); if (!ok) rate++; };
{ const i = intensite(S.mw, S.prof); dit(Math.abs(i - 6.3) < 0.06, `épicentre : ${i.toFixed(2)} calculé, 6,3 dans l'étude, VI observé`); }
for (const [n, km, vu, etude] of T) { const i = intensite(S.mw, Math.hypot(km, S.prof)); if (Math.abs(i - vu) <= 1) pres++; dit(Math.abs(i - etude) < 0.11, `${n}, ${km} km : ${i.toFixed(2)} calculé, ${etude} dans l'étude, ${vu} observé`); }
dit(pres === T.length, `${pres} localités sur ${T.length} à moins d'un degré`);
console.log(rate ? `RATÉ : ${rate}` : 'Tout est bon'); process.exit(rate ? 1 : 0);
