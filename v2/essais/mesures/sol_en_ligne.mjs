// Nature du sol réellement livrée aux joueurs : lit d.bin des blocs publiés sur le site d'essai et range la plaque « sol » (1000 x 1000 octets, 2 m par pixel, ligne 0 = nord).
// Usage : node v2/essais/mesures/sol_en_ligne.mjs <dossier de sortie> [ix_iy ...]   (sans bloc : tout le département). 4 téléchargements à la fois.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decompresse, ouvre } from '../../jeu/src/noyau/decode.js';

const SITE = process.env.SITE || 'https://alexandrebertrand-webdev.github.io/canohes-monde-essai/',
  [sortie, ...choix] = process.argv.slice(2);
mkdirSync(sortie, { recursive: true });
const fiche = await (await fetch(SITE + 'blocs.json')).json(),
  liste = choix.length ? choix : Object.keys(fiche.blocs);
let k = 0, octets = 0, rates = 0;
const un = async nom => {
  const f = join(sortie, nom + '.sol');
  if (existsSync(f)) return;
  const url = new URL(fiche.bases[fiche.blocs[nom]] + nom + '/d.bin', SITE).href;
  for (let e = 0; e < 4; e++)
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(r.status);
      octets += +r.headers.get('content-length') || 0;
      const { entete, tab } = ouvre(await decompresse(r));
      writeFileSync(f, tab(entete.sol.d));
      return;
    } catch (x) {
      if (e === 3) { rates++; console.log('raté', nom, x.message); }
      await new Promise(s => setTimeout(s, 2000 * (e + 1)));
    }
};
await Promise.all([0, 1, 2, 3].map(async () => { while (k < liste.length) await un(liste[k++]); }));
console.log(`${liste.length} blocs demandés, ${rates} ratés, ${(octets / 1e6).toFixed(0)} Mo lus`);
