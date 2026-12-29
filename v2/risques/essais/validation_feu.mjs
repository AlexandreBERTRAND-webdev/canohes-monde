// Trois feux réels rejoués sans réglage (etude/incendies-historiques.md) : surface calculée contre surface mesurée.
import { carte, index } from './lis.mjs';
import { incendie } from '../src/calcul/scenario_feu.js';
const CAS = {
  'Trévillach 04/07/2026': { l93: [660080, 6178960], cadre: [655000, 6165000, 680000, 6184000], base: { secheresse: 'extreme' }, vents: [[0, 18, 300], [2, 14, 270], [15.5, 22, 315]], mesures: [[2.23, 220], [17.1, 1037]] },
  'Saint-André 14/08/2023': { l93: [695400, 6160200], cadre: [688000, 6152000, 704000, 6168000], base: { secheresse: 'sec' }, vents: [[0, 27, 170]], mesures: [[1.4, 66]] },
  'Cerbère 16/04/2023': { l93: [713350, 6150700], cadre: [702000, 6143000, 716500, 6158000], base: { secheresse: 'hiver' }, vents: [[0, 85, 320]], mesures: [[8.23, 668]] },
};
for (const [nom, c] of Object.entries(CAS)) { const D = await carte.domaine(...c.cadre, { couches: ['veg', 'bati', 'mer'], batiments: false }); const k = Math.floor((c.l93[1] - D.y0) / 25) * D.nx + Math.floor((c.l93[0] - D.x0) / 25);
  for (const jeu of ['principal', 'severe']) { const t0 = performance.now(), R = incendie(D, index, { departs: [k], duree: c.mesures.at(-1)[0] * 3600, tranches: c.vents.map(([t, vent, vient]) => ({ t: t * 3600, vent, vient, jeu, ...c.base })) });
    console.log(nom, jeu, `${(performance.now() - t0 | 0)} ms`, c.mesures.map(([h, ha]) => { let n = 0, d = 0; for (let q = 0; q < R.t.length; q++) if (R.t[q] <= h * 3600) { n++; d = Math.max(d, Math.hypot(q % D.nx - k % D.nx, (q / D.nx | 0) - (k / D.nx | 0))); } return `${h} h : ${(n / 16).toFixed(0)} ha, ${(d * .025).toFixed(1)} km (mesuré ${ha} ha)`; }).join(' ; ')); } }
