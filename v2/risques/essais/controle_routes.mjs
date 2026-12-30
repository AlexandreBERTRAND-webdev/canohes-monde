// Contrôle des temps de route avec le service d'itinéraire de l'IGN : trajets d'un centre de secours vers des habitants tirés au sort (toujours les mêmes), et grands axes.
//   [DONNEES=dossier] node controle_routes.mjs <reseau.bin> [nombre de trajets]
// Réseau : trois demandes par seconde ; plus vite, l'IGN refuse.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { prepareReseau } from '../../jeu/src/conduite/reseau_prepare.js';
import { gunzip } from '../src/calcul/grille.js';
import { temps, trajet, creeProche } from '../src/calcul/reseau.js';
import { completeReseau, lisPopulation, lisIsochrones } from '../src/preparees.js';
import { versGeo } from './geo.mjs';

const D = process.env.DONNEES ? pathToFileURL(process.env.DONNEES + '/') : new URL('../donnees/', import.meta.url), R = prepareReseau(await gunzip(readFileSync(process.argv[2]))), Q = await completeReseau(R, readFileSync(new URL('routes.bin', D))), P = await lisPopulation(R, readFileSync(new URL('population.bin', D))), I = await lisIsochrones(readFileSync(new URL('isochrones.bin', D))), N = +process.argv[3] || 60;
const ign = async (a, b) => { for (let k = 0; k < 5; k++) { await new Promise(r => setTimeout(r, k ? 3000 * k : 300)); const g = n => versGeo(Q.X[n], Q.Y[n]).map(v => v.toFixed(6)).join(','); const q = await fetch(`https://data.geopf.fr/navigation/itineraire?resource=bdtopo-osrm&profile=car&optimization=fastest&start=${g(a)}&end=${g(b)}&timeUnit=second&distanceUnit=meter&getSteps=false`).catch(() => null); const j = q?.ok && (await q.json().catch(() => null)); if (j) return j; } throw new Error("le service de l'IGN ne répond pas"); };
let g = 66; const hasard = () => ((g = (Math.imul(g, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const T = I.noeuds.map(n => temps(Q, [n], null, { facteur: Q.facteur, max: 3600 })), E = [];
for (let i = 0; i < N; i++) {
  let v = hasard() * P.liste.reduce((s, q) => s + q.h, 0), q = 0; while ((v -= P.liste[q].h) > 0) q++;
  const n = P.liste[q].n, k = T.map((t, j) => [t[n], j]).sort((a, b) => a[0] - b[0])[0]; if (k[0] === Infinity) continue;
  const r = await ign(I.noeuds[k[1]], n); E.push({ nous: k[0], eux: r.duration });
}
const L = E.map(e => e.nous / e.eux).sort((a, b) => a - b), q = f => L[Math.floor(f * (L.length - 1))], minutes = c => (E.reduce((s, e) => s + e[c], 0) / E.length / 60).toFixed(1);
console.log(`${E.length} trajets centre de secours vers habitants : rapport à l'IGN médian ${q(0.5).toFixed(2)}, 8 sur 10 entre ${q(0.1).toFixed(2)} et ${q(0.9).toFixed(2)} ; moyenne ${minutes('nous')} min contre ${minutes('eux')} ; à 15 min ou moins : ${E.filter(e => e.nous <= 900).length} contre ${E.filter(e => e.eux <= 900).length}`);
const proche = creeProche(R), V = { Perpignan: [691300, 6177400], Prades: [652491, 6168478], 'Mont-Louis': [627641, 6156939], 'Banyuls-sur-Mer': [709521, 6153010], 'Prats-de-Mollo': [657429, 6145124], 'Le Boulou': [685470, 6157894], 'Font-Romeu': [621853, 6156676] };
let rate = Math.abs(q(0.5) - 1) > 0.1 ? 1 : 0;
for (const b of Object.keys(V).slice(1)) { const [n, m] = [V.Perpignan, V[b]].map(p => proche(...p)), r = trajet(Q, n, m, null, Q.facteur), i = await ign(n, m), e = r.s / i.duration - 1; if (Math.abs(e) > 0.15) rate++; console.log(`Perpignan vers ${b} : ${(r.s / 60).toFixed(0)} min, ${(r.m / 1000).toFixed(1)} km ; IGN ${(i.duration / 60).toFixed(0)} min, ${(i.distance / 1000).toFixed(1)} km ; écart ${(e * 100).toFixed(0)} %`); }
console.log(rate ? `RATÉ : ${rate} écart(s) trop grand(s)` : 'Tout est bon');
process.exit(rate ? 1 : 0);
