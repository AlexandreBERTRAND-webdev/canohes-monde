// Écoulements sur la grille de 25 m : remplissage des creux (« priority-flood », Barnes et al. 2014), direction de plus grande pente (D8), surface drainée.
// node drainage.mjs <dossier r25> : lit z25.npy et riv.npy, écrit dir.npy (0..7, 255 sortie) et aire.npy (km²)
import { readFileSync, writeFileSync } from 'node:fs';
const D = process.argv[2], NX = 5120, NY = 3200, N = NX * NY;
export function npy(f, T) { const b = readFileSync(f), l = b.readUInt16LE(8); return new T(b.buffer.slice(b.byteOffset + 10 + l, b.byteOffset + b.length)); }
export function ecris(f, a, t) { const e = `{'descr': '${t}', 'fortran_order': False, 'shape': (${NY}, ${NX}), }`, n = 10 + e.length + 1, h = Buffer.alloc(10 + e.length + 1 + ((64 - (n % 64)) % 64), 32); h.write('\x93NUMPY', 'latin1'); h[6] = 1; h[7] = 0; h.writeUInt16LE(h.length - 10, 8); h.write(e, 10); h[h.length - 1] = 10; writeFileSync(f, Buffer.concat([h, Buffer.from(a.buffer, a.byteOffset, a.byteLength)])); }
const z = npy(`${D}/z25.npy`, Float32Array), riv = npy(`${D}/riv.npy`, Uint8Array);
const DI = [1, 1, 0, -1, -1, -1, 0, 1], DJ = [0, 1, 1, 1, 0, -1, -1, -1];
// les rivières cartographiées sont creusées : l'eau suit le vrai lit, même endigué ou couvert
for (let k = 0; k < N; k++) if (riv[k]) z[k] -= riv[k] === 2 ? 12 : 5;
const dir = new Uint8Array(N).fill(255), fait = new Uint8Array(N), ordre = new Int32Array(N); let no = 0;
let tas = new Int32Array(1 << 22), cle = new Float32Array(1 << 22), nt = 0;
const pousse = (k, v) => { let i = nt++; while (i) { const p = (i - 1) >> 1; if (cle[p] <= v) break; tas[i] = tas[p]; cle[i] = cle[p]; i = p; } tas[i] = k; cle[i] = v; };
const tire = () => { const r = tas[0], v = cle[--nt], k = tas[nt]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= nt) break; if (c + 1 < nt && cle[c + 1] < cle[c]) c++; if (cle[c] >= v) break; tas[i] = tas[c]; cle[i] = cle[c]; i = c; } tas[i] = k; cle[i] = v; return r; };
const vide = k => Number.isNaN(z[k]) || z[k] < -0.3 ;
for (let k = 0; k < N; k++) if (Number.isNaN(z[k])) fait[k] = 2;
for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; if (fait[k]) continue; let s = !i || !j || i === NX - 1 || j === NY - 1;
  for (let d = 0; !s && d < 8; d++) if (fait[(j + DJ[d]) * NX + i + DI[d]] === 2) s = true; if (s) { fait[k] = 1; pousse(k, z[k]); } }
while (nt) { const v0 = cle[0], k = tire(), j = (k / NX) | 0, i = k - j * NX; ordre[no++] = k;
  for (let d = 0; d < 8; d++) { const a = i + DI[d], b = j + DJ[d]; if (a < 0 || b < 0 || a >= NX || b >= NY) continue; const m = b * NX + a; if (fait[m]) continue; fait[m] = 1; dir[m] = (d + 4) & 7; pousse(m, Math.max(z[m], v0 + 1e-4)); } }
const aire = new Float32Array(N).fill(625e-6); for (let q = no - 1; q >= 0; q--) { const k = ordre[q], d = dir[k]; if (d < 8) aire[k + DJ[d] * NX + DI[d]] += aire[k]; }
// bassin versant de chaque case, d'après la case où l'eau quitte le calcul : 1 Agly, 2 Têt, 3 Tech, 4 plaine et Réart, 5 côte des Albères, 6 Cerdagne (Sègre, Carol), 7 Aude, 0 autre
const bas = new Uint8Array(N); for (let q = 0; q < no; q++) { const k = ordre[q], d = dir[k];
  if (d < 8) bas[k] = bas[k + DJ[d] * NX + DI[d]]; else { const x = 592000 + (k % NX) * 25, y = 6128000 + ((k / NX) | 0) * 25; bas[k] = x > 700000 ? (aire[k] > 900 && aire[k] < 1200 ? 1 : aire[k] > 1200 ? 2 : aire[k] > 600 ? 3 : y < 6163000 ? 5 : 4) : x < 646000 && y < 6158000 ? 6 : y > 6195000 && x < 660000 ? 7 : 0; } }
ecris(`${D}/bassin.npy`, bas, '|u1'); const T = Array(8).fill(0); for (const b of bas) T[b] += 625e-6; console.log('bassins km² :', T.map(v => v.toFixed(0)).join(' '));
ecris(`${D}/dir.npy`, dir, '|u1'); ecris(`${D}/aire.npy`, aire, '<f4'); console.log(no, 'cases, bassin maximal', Math.max(...Array.from({ length: 100 }, (_, i) => { let m = 0; for (let k = i * (N / 100 | 0); k < (i + 1) * (N / 100 | 0); k++) if (aire[k] > m) m = aire[k]; return m; })).toFixed(0), 'km²');
