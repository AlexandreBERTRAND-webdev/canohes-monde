import { writeFileSync } from 'node:fs';
import { couche, decompresse, ouvre, routes } from '../../jeu/src/noyau/decode.js';
// Extrait des blocs publiés les routes, les clôtures, les triangles d'enrobé (Float32 x, y, trois points par triangle) et la nature du sol (1000 x 1000, ligne 0 au nord) : node dump_jeu.mjs <sortie> ix_iy ...
const U='https://alexandrebertrand-webdev.github.io/canohes-monde-essai/', f=await (await fetch(U+'blocs.json')).json(), [S,...L]=process.argv.slice(2);
for (const c of L) { const d=ouvre(await decompresse(await fetch(new URL(f.bases[f.blocs[c]]+c+'/d.bin',U)))); routes(d.entete,d.tab); const D=d.entete.decor;
 writeFileSync(`${S}/jeu_${c}.json`, JSON.stringify({routes:d.entete.routes, clot:{p:Array.from(d.tab(D.clot.p),v=>+(v/30-20).toFixed(2)), g:Array.from(d.tab(D.clot.g))}, portail:Array.from(d.tab(D.o.portail)), escaliers:d.entete.escaliers})); 
 const T=[]; for (const q of d.entete.couches.filter(q=>q.nom==='chaussee')) for (const k of couche(q,d.tab)) for (let i=0;i<k.tab.pos.length;i+=3) T.push(k.o[0]+k.e[0]*k.tab.pos[i]/65535, -(k.o[2]+k.e[2]*k.tab.pos[i+2]/65535));
 writeFileSync(`${S}/jeu_${c}_enrobe.bin`, new Uint8Array(Float32Array.from(T).buffer)); writeFileSync(`${S}/jeu_${c}_sol.bin`, Uint8Array.from(d.tab(d.entete.sol.d))); }
