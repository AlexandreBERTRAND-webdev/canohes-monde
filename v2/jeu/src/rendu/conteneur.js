// Lit un conteneur du jeu (même format que d.bin : gzip, JSON, tableaux binaires). Voir v2/CONTRAT.md.
import { gunzipSync } from 'fflate';
const TAB = { i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array, f32: Float32Array };

export async function litConteneur(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  let brut;
  if (typeof DecompressionStream !== 'undefined') brut = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  else brut = gunzipSync(new Uint8Array(await r.arrayBuffer())).slice().buffer;
  const lj = new DataView(brut).getUint32(0, true),
    entete = JSON.parse(new TextDecoder().decode(new Uint8Array(brut, 4, lj))),
    base = Math.ceil((4 + lj) / 4) * 4;
  return { entete, tab: q => new TAB[q[2]](brut, base + q[0], q[1]) };
}
