// Travailleur : télécharge un conteneur (d.bin ou l.bin), le décompresse, lit le JSON et prépare le maillage du relief hors du fil principal.
import { gunzipSync } from 'fflate';

async function decompresse(rep) {
  if (typeof DecompressionStream !== 'undefined') return new Response(rep.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const u = gunzipSync(new Uint8Array(await rep.arrayBuffer())); return u.byteOffset === 0 && u.byteLength === u.buffer.byteLength ? u.buffer : u.slice().buffer;
}

// Relief par morceaux de `cel` cellules : positions, normales et jupe (pour masquer les fentes entre niveaux de détail).
function relief(ter, H, cel) {
  const n = ter.n, pas = ter.pas, nm = (n - 1) / cel, z = k => ter.z0 + H[k] * ter.dz, res = [], cote = cel + 1;
  for (let mj = 0; mj < nm; mj++) for (let mi = 0; mi < nm; mi++) {
    const nb = cote * cote + 4 * cote, pos = new Float32Array(nb * 3), nor = new Int8Array(nb * 4); let zmin = 1e9, zmax = -1e9, v = 0;
    const X0 = mi * cel * pas, Y0 = mj * cel * pas;
    const met = (i, j, bas) => { const gi = mi * cel + i, gj = mj * cel + j, k = gj * n + gi, h = z(k);
      const i0 = Math.max(0, gi - 1), i1 = Math.min(n - 1, gi + 1), j0 = Math.max(0, gj - 1), j1 = Math.min(n - 1, gj + 1);
      const dx = (z(gj * n + i1) - z(gj * n + i0)) / ((i1 - i0) * pas), dy = (z(j1 * n + gi) - z(j0 * n + gi)) / ((j1 - j0) * pas), L = Math.hypot(dx, dy, 1);
      pos[v * 3] = i * pas; pos[v * 3 + 1] = h - bas; pos[v * 3 + 2] = -j * pas; nor[v * 4] = -dx / L * 127; nor[v * 4 + 1] = 127 / L; nor[v * 4 + 2] = dy / L * 127; v++;
      if (h < zmin) zmin = h; if (h > zmax) zmax = h; };
    for (let j = 0; j < cote; j++) for (let i = 0; i < cote; i++) met(i, j, 0);
    const jupe = Math.max(2, pas * 0.8);
    for (let i = 0; i < cote; i++) met(i, 0, jupe); for (let i = 0; i < cote; i++) met(i, cel, jupe); for (let j = 0; j < cote; j++) met(0, j, jupe); for (let j = 0; j < cote; j++) met(cel, j, jupe);
    res.push({ x: X0, y: Y0, pos, nor, zmin, zmax });
  }
  return res;
}

const TAB = { i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array, f32: Float32Array };

// ── découpage des tuiles : triangles rangés par case d'une soixantaine de mètres, pour n'envoyer que les cases visibles (voir rendu/plages.js) ──
const COTE_CASE = 62.5, PEU = 300; // m ; en dessous de ce nombre de triangles, on ne découpe pas
const NB = { pos: 3, col: 3, uv: 2, sty: 1 }; // valeurs par sommet

/** Rang d'une case le long d'une courbe en Z : des cases voisines restent voisines en mémoire, donc moins de plages à dessiner. */
const rangZ = (i, j) => { let r = 0; for (let b = 0; b < 3; b++) r |= ((i >> b) & 1) << (2 * b) | ((j >> b) & 1) << (2 * b + 1); return r; };

/** Trie une couche d'une tuile. Rend ses tableaux rangés, la fin de chaque case (en sommets) et sa boîte (0..1 dans la tuile). */
function decoupe(c, tab) {
  const src = {}, S = {}; for (const k in NB) if (c[k]) src[k] = tab(c[k]);
  const pos = src.pos, nt = pos.length / 9, nx = Math.min(8, Math.max(1, Math.round(c.e[0] / COTE_CASE))), nz = Math.min(8, Math.max(1, Math.round(c.e[2] / COTE_CASE)));
  if (nt < PEU || nx * nz < 2) { for (const k in src) S[k] = src[k].slice(); return { tab: S }; }
  const cas = new Uint8Array(nt), fin = new Uint32Array(65), boites = new Float32Array(64 * 6), K = 1 / (3 * 65536);
  for (let c2 = 0; c2 < 64; c2++) for (let k = 0; k < 3; k++) { boites[c2 * 6 + k] = 1e9; boites[c2 * 6 + 3 + k] = -1e9; }
  for (let t = 0; t < nt; t++) {
    const o = t * 9, r = rangZ(((pos[o] + pos[o + 3] + pos[o + 6]) * K * nx) | 0, ((pos[o + 2] + pos[o + 5] + pos[o + 8]) * K * nz) | 0);
    cas[t] = r; fin[r + 1]++;
    for (let q = 0; q < 9; q++) { const v = pos[o + q], b = r * 6 + (q % 3); if (v < boites[b]) boites[b] = v; if (v > boites[b + 3]) boites[b + 3] = v; }
  }
  for (let r = 0; r < 64; r++) fin[r + 1] += fin[r];
  const va = fin.slice(0, 64);
  const vers = new Uint32Array(nt); for (let t = 0; t < nt; t++) vers[t] = va[cas[t]]++;
  for (const k in src) { const n = NB[k] * 3, A = src[k], B = new A.constructor(A.length); for (let t = 0; t < nt; t++) { const a = t * n, b = vers[t] * n; for (let q = 0; q < n; q++) B[b + q] = A[a + q]; } S[k] = B; }
  // cases vides retirées
  const debuts = [], fins = [], B2 = []; for (let r = 0; r < 64; r++) if (fin[r + 1] > fin[r]) { debuts.push(fin[r] * 3); fins.push(fin[r + 1] * 3); for (let q = 0; q < 6; q++) B2.push(boites[r * 6 + q] / 65535); }
  return { tab: S, cases: { debuts: Uint32Array.from(debuts), fins: Uint32Array.from(fins), boites: Float32Array.from(B2) } };
}

const estRef = v => Array.isArray(v) && v.length === 3 && typeof v[2] === 'string' && v[2] in TAB;
/** Les tableaux des tuiles partent à part (libérés une fois sur la carte graphique) : on tasse ce qui reste et on corrige les références du JSON. */
function tasse(entete, tampon) {
  const refs = [], cherche = (o, prof) => { for (const v of Object.values(o)) if (estRef(v)) refs.push(v); else if (v && typeof v === 'object' && prof < 4 && !(Array.isArray(v) && typeof v[0] !== 'object')) cherche(v, prof + 1); };
  for (const [k, v] of Object.entries(entete)) if (k !== 'tuiles' && k !== 'routes' && k !== 'villes' && v && typeof v === 'object') estRef(v) ? refs.push(v) : cherche(v, 0);
  let n = 0; const oct = r => r[1] * TAB[r[2]].BYTES_PER_ELEMENT; for (const r of refs) n += Math.ceil(oct(r) / 4) * 4;
  const u = new Uint8Array(n), brut = new Uint8Array(tampon); let o = 0; for (const r of refs) { u.set(brut.subarray(r[0], r[0] + oct(r)), o); r[0] = o; o += Math.ceil(oct(r) / 4) * 4; }
  return u.buffer;
}

self.onmessage = async ({ data: { id, url, cel } }) => {
  try {
    const rep = await fetch(url); if (!rep.ok) throw new Error('HTTP ' + rep.status);
    const brut = await decompresse(rep), lj = new DataView(brut).getUint32(0, true), entete = JSON.parse(new TextDecoder().decode(new Uint8Array(brut, 4, lj)));
    const base = Math.ceil((4 + lj) / 4) * 4, tampon = brut.slice(base), tab = r => new TAB[r[2]](tampon, r[0], r[1]), ter = entete.ter, H = tab(ter.h);
    const mor = relief(ter, H, cel), transfert = []; for (const m of mor) transfert.push(m.pos.buffer, m.nor.buffer);
    const couches = []; // [nom, description, tableaux, cases]
    for (const t of Object.values(entete.tuiles || {})) for (const [nom, c] of Object.entries(t)) { const d = decoupe(c, tab); couches.push({ nom, o: c.o, e: c.e, ...d }); for (const a of Object.values(d.tab)) transfert.push(a.buffer); if (d.cases) transfert.push(d.cases.debuts.buffer, d.cases.fins.buffer, d.cases.boites.buffer); }
    const nbTuiles = couches.length; delete entete.tuiles; const reste = tasse(entete, tampon); transfert.push(reste);
    self.postMessage({ id, entete, tampon: reste, relief: mor, couches, nbTuiles, poids: brut.byteLength }, transfert);
  } catch (e) { self.postMessage({ id, erreur: String(e && e.message || e) }); }
};
