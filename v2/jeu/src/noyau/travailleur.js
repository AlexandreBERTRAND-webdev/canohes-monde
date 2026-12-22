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
self.onmessage = async ({ data: { id, url, cel } }) => {
  try {
    const rep = await fetch(url); if (!rep.ok) throw new Error('HTTP ' + rep.status);
    const brut = await decompresse(rep), lj = new DataView(brut).getUint32(0, true), entete = JSON.parse(new TextDecoder().decode(new Uint8Array(brut, 4, lj)));
    const base = Math.ceil((4 + lj) / 4) * 4, tampon = brut.slice(base), ter = entete.ter, r = ter.h, H = new TAB[r[2]](tampon, r[0], r[1]);
    const mor = relief(ter, H, cel), transfert = [tampon]; for (const m of mor) transfert.push(m.pos.buffer, m.nor.buffer);
    self.postMessage({ id, entete, tampon, relief: mor, poids: brut.byteLength }, transfert);
  } catch (e) { self.postMessage({ id, erreur: String(e && e.message || e) }); }
};
