// Recherche d'un lieu ou d'une adresse : node v2/essais/test_recherche.mjs [--donnees=<dossier de lieux.json et communes.json>] [--liste]
// Interroge le vrai géocodage de la Géoplateforme. Chaque demande doit proposer le bon endroit dans les trois premières lignes : le nom attendu, et une place à moins de `m` mètres.
// Sans --donnees, les lieux du jeu sont lus sur le site d'essai publié.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cherche, lambert93 } from '../jeu/src/interface/adresses.js';

const opt = n => process.argv.find(v => v.startsWith(`--${n}=`))?.split('=')[1],
  LISTE = process.argv.includes('--liste'),
  SITE = 'https://alexandrebertrand-webdev.github.io/canohes-monde-essai/',
  vrai = globalThis.fetch;
let coupe = false; // géocodage en panne
globalThis.fetch = async u => {
  if (u.startsWith('donnees/')) return opt('donnees') ? new Response(await readFile(join(opt('donnees'), u.slice(8)))) : vrai(SITE + u);
  if (coupe) throw new Error('réseau coupé');
  return vrai(u);
};

// demande, nom attendu, longitude, latitude, écart permis (m), rang permis
const CAS = [
  ['Canet plage', /canet/i, 3.0361, 42.6931, 800, 1],
  ['Canigou', /canigou/i, 2.4568, 42.5188, 300, 1],
  ['pic du Canigou', /canigou/i, 2.4568, 42.5188, 300, 1],
  ['Castillet', /castillet/i, 2.8941, 42.7006, 200, 1],
  ['Força Réal', /for[cç]a r[eé]al/i, 2.6972, 42.7275, 500, 1],
  ['forca real', /for[cç]a r[eé]al/i, 2.6972, 42.7275, 500, 1],
  ['Collioure', /^collioure/i, 3.0835, 42.526, 1000, 1],
  ['Font-Romeu', /font.romeu/i, 2.0434, 42.5034, 1500, 1],
  ['Le Barcarès', /barcar[eè]s/i, 3.036, 42.789, 2500, 1],
  ['Port-Vendres', /port.vendres/i, 3.1083, 42.5193, 1000, 1],
  ['Villefranche', /villefranche.de.conflent/i, 2.3663, 42.5866, 500, 1],
  ['Saint Cyprien plage', /saint.cyprien.plage/i, 3.035, 42.62, 2000, 1],
  ['St Cyprien', /saint.cyprien/i, 3.0063, 42.6185, 1500, 1],
  ['Arles sur Tech', /arles.sur.tech/i, 2.6345, 42.4566, 800, 1],
  ['lac de la Raho', /lac.*raho/i, 2.8998, 42.6376, 1000, 1],
  ['Torreilles plage', /torreilles.plage/i, 3.031, 42.767, 1500, 1],
  ['Argeles plage', /argel[eè]s/i, 3.049, 42.5512, 2500, 1],
  ['Carlit', /puig carlit/i, 1.9315, 42.5698, 600, 3],
  ['les Angles', /les angles/i, 2.0735, 42.5775, 1500, 1],
  ['Perpignan', /perpignan/i, 2.8956, 42.6985, 1200, 1],
  ['12 rue de la République, Perpignan', /^(12 )?rue de la r[eé]publique.*perpignan/i, 2.8955, 42.6975, 1500, 1],
  ['place de la Loge Perpignan', /^place de la loge.*perpignan/i, 2.8942, 42.7003, 400, 1],
  ['avenue du Canigou, Canet', /^avenue du canigou.*canet/i, 3.0, 42.703, 4000, 1],
];
const DEHORS = [
  ['Narbonne', /^narbonne \(11\)/i],
  ['Toulouse', /^toulouse \(31\)/i],
  ['Carcassonne', /^carcassonne \(11\)/i],
  ['Béziers', /^b[eé]ziers \(34\)/i],
  ['Paris', /^paris \(75\)/i],
  ['10 rue de la Paix, Paris', /paris \(75\)/i],
];

let echecs = 0;
const verifie = (nom, ok, detail) => {
  if (!ok) echecs++;
  console.log(`${ok ? 'bon  ' : 'RATÉ '} ${nom} : ${detail}`);
};
const loin = (a, b) => Math.round(Math.hypot((a.cx ?? a.x) - b.x, (a.cy ?? a.y) - b.y));

// la projection, contre un point que le géocodage donne dans les deux repères
{
  const f = (await (await vrai('https://data.geopf.fr/geocodage/search?limit=1&q=mairie+perpignan&depcode=66')).json()).features[0],
    p = lambert93(...f.geometry.coordinates),
    d = Math.hypot(p.x - f.properties.x, p.y - f.properties.y);
  verifie('projection Lambert 93', d < 1, `écart ${d.toFixed(2)} m`);
}
for (const [q, nom, lon, lat, m, rang] of CAS) {
  const { lieux, ailleurs } = await cherche(q),
    but = lambert93(lon, lat),
    k = lieux.findIndex(l => nom.test(l.nom) && loin(l, but) <= m);
  verifie(q, k >= 0 && k < rang && !ailleurs, k < 0 ? `absent ; proposé : ${lieux.map(l => `${l.nom} (${loin(l, but)} m)`).join(' | ') || 'rien'}` : `n° ${k + 1}, ${lieux[k].nom}, à ${loin(lieux[k], but)} m${ailleurs ? ', dit hors du 66 : ' + ailleurs : ''}`);
  if (LISTE) for (const l of lieux) console.log('         ' + l.nom);
}
for (const [q, dit] of DEHORS) {
  const { lieux, ailleurs } = await cherche(q);
  verifie(`${q} (hors du 66)`, dit.test(ailleurs), `« ${ailleurs} » ; dans le 66 : ${lieux.map(l => l.nom).slice(0, 3).join(' | ') || 'rien'}`);
}
coupe = true;
const panne = await cherche('Canigou').catch(() => null),
  muet = await cherche('rue des Lilas').then(() => false, () => true);
verifie('géocodage en panne', panne?.lieux.length > 0 && muet, `les lieux du jeu répondent encore (${panne?.lieux[0]?.nom}), une adresse dit que la recherche ne répond pas`);
const plage = await cherche('plage du Racou').catch(() => null); // un nom absent des destinations : lu dans donnees/noms.json, s'il est là
if (opt('donnees') && (await readFile(join(opt('donnees'), 'noms.json')).catch(() => null))) verifie('géocodage en panne, nom de lieu', /racou/i.test(plage?.lieux[0]?.nom), plage?.lieux[0]?.nom || 'rien');
console.log(echecs ? echecs + ' échec(s)' : 'Tout est bon.');
process.exitCode = echecs ? 1 : 0;
