import { writeFileSync } from 'node:fs';
import { decompresse, ouvre, routes } from '../../jeu/src/noyau/decode.js';
// Extrait des blocs publiés les routes et les clôtures : node dump_jeu.mjs <sortie> ix_iy ...
const U='https://alexandrebertrand-webdev.github.io/canohes-monde-essai/', f=await (await fetch(U+'blocs.json')).json(), [S,...L]=process.argv.slice(2);
for (const c of L) { const d=ouvre(await decompresse(await fetch(new URL(f.bases[f.blocs[c]]+c+'/d.bin',U)))); routes(d.entete,d.tab); const D=d.entete.decor;
 writeFileSync(`${S}/jeu_${c}.json`, JSON.stringify({routes:d.entete.routes, clot:{p:Array.from(d.tab(D.clot.p),v=>+(v/30-20).toFixed(2)), g:Array.from(d.tab(D.clot.g))}, portail:Array.from(d.tab(D.o.portail)), escaliers:d.entete.escaliers})); }
