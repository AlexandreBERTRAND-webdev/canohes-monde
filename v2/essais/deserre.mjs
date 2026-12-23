// Récrit des blocs serrés (format 3 : d.bin et n.bin) en format 2, pour les essais qui lisent d.bin directement (test_routes.py, test_autopilote.mjs).
// Usage : node v2/essais/deserre.mjs <dossier des blocs> <sortie> [ix_iy ...]
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { couche, decompresse, estRef, ouvre, routes } from '../jeu/src/noyau/decode.js';

const [source, sortie, ...choix] = process.argv.slice(2),
  NOMS = { Int8Array: 'i8', Uint8Array: 'u8', Int16Array: 'i16', Uint16Array: 'u16', Int32Array: 'i32', Uint32Array: 'u32', Float32Array: 'f32' };
const lis = async f => ouvre(await decompresse(new Response(readFileSync(f))));

for (const nom of choix.length ? choix : readdirSync(source).filter(d => existsSync(join(source, d, 'd.bin')))) {
  const morceaux = [];
  let taille = 0;
  const range = A => {
    const o = taille;
    morceaux.push(Buffer.from(A.buffer, A.byteOffset, A.byteLength), Buffer.alloc(-A.byteLength & 3));
    taille += A.byteLength + (-A.byteLength & 3);
    return [o, A.length, NOMS[A.constructor.name]];
  };
  const { entete, tab } = await lis(join(source, nom, 'd.bin')),
    refs = (v, t = tab) => (estRef(v) ? range(t(v)) : Array.isArray(v) ? v.map(w => refs(w, t)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, w]) => [k, refs(w, t)])) : v);
  mkdirSync(join(sortie, nom), { recursive: true });
  for (const f of ['l.bin', 'p.jpg']) if (existsSync(join(source, nom, f))) copyFileSync(join(source, nom, f), join(sortie, nom, f));
  if (!entete.couches) { copyFileSync(join(source, nom, 'd.bin'), join(sortie, nom, 'd.bin')); continue; } // déjà en format 2
  routes(entete, tab);
  const { couches, ...corps } = entete, reste = refs(corps), tuiles = {}, pres = join(source, nom, 'n.bin');
  const prends = (C, t) => { for (const d of C) for (const q of couche(d, t)) (tuiles[`${q.i}_${q.j}`] ||= {})[q.nom] = { o: q.o, e: q.e, ...Object.fromEntries(Object.entries(q.tab).map(([k, A]) => [k, range(A)])) }; };
  prends(couches, tab);
  if (existsSync(pres)) { const n = await lis(pres); prends(n.entete.couches, n.tab); if (n.entete.bati) reste.bati = { ...reste.bati, ...refs(n.entete.bati, n.tab) }; }
  const tete = Buffer.from(JSON.stringify({ ...reste, v: 2, tuiles })), avant = Buffer.alloc(4);
  avant.writeUInt32LE(tete.length);
  writeFileSync(join(sortie, nom, 'd.bin'), gzipSync(Buffer.concat([avant, tete, Buffer.alloc(-(4 + tete.length) & 3), ...morceaux]), { level: 1 }));
  console.log(nom, Object.keys(tuiles).length, 'tuiles');
}
