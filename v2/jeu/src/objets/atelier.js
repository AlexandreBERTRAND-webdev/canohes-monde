// Bibliothèque des objets du décor : public/decor/objets.bin, fabriqué par outils/blender/decor.py (trois niveaux de détail, occlusion déjà calculée).
// Usage : await charge() ; modele('banc') → { niveaux: [0, 1, 2], rayon, centre } ; geometrie('banc', 0) → BufferGeometry (position, normal, color, mat).
import * as THREE from 'three';
import { gunzipSync } from 'fflate';

let J_ = null,
  D = null;
const memoire = new Map();

export async function charge(url = 'decor/objets.bin') {
  const r = await fetch(url);
  if (!r.ok) throw new Error('objets du décor : ' + r.status);
  D =
    typeof DecompressionStream !== 'undefined'
      ? await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      : gunzipSync(new Uint8Array(await r.arrayBuffer())).slice().buffer;
  const n = new DataView(D).getUint32(0, true);
  J_ = JSON.parse(new TextDecoder().decode(new Uint8Array(D, 4, n)));
  J_.base = 4 + n;
}
export const existe = nom => !!(J_ && J_[nom]);

/** Boule qui contient l'objet : centre [x, y, z] et rayon, tirés de la boîte du premier niveau. */
export function boule(nom) {
  const q = J_[nom].n[0];
  return { c: q.o.map((v, i) => v + q.e[i] / 2), r: Math.hypot(...q.e) / 2 };
}
/** Nombre de triangles d'un niveau, sans le déplier. */
export const triangles = (nom, k) => J_[nom].n[k].i[1] / 3;
/** Total des sommets et des indices de toute la bibliothèque : taille des tampons communs. */
export function total() {
  let v = 0,
    i = 0;
  for (const o of Object.values(J_)) if (o.n) for (const q of o.n) (v += q.k[1]), (i += q.i[1]);
  return [v, i];
}

export function geometrie(nom, niveau = 0) {
  const cle = nom + niveau;
  if (memoire.has(cle)) return memoire.get(cle);
  const o = J_[nom],
    q = o.n[niveau],
    lit = (T, [d, n]) => new T(D, J_.base + d, n),
    p = lit(Uint16Array, q.p),
    nq = lit(Int8Array, q.q),
    k = lit(Uint8Array, q.k),
    n = k.length,
    P = new Float32Array(n * 3),
    C = new Uint8Array(n * 4),
    M = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const m = o.m[k[i]],
      ao = (0.3 + 0.7 * Math.max(0, nq[i * 4 + 3] / 127)) ** 0.75; // l'occlusion assombrit la couleur (en valeurs d'écran)
    for (let j = 0; j < 3; j++) {
      P[i * 3 + j] = q.o[j] + (p[i * 3 + j] / 65535) * q.e[j];
      C[i * 4 + j] = m[j] * ao;
    }
    C[i * 4 + 3] = m[3]; // 255 : la teinte de l'objet s'applique ici
    M.set([m[4], m[5], m[6], nom === 'feuilles_haie' ? 5 : m[7]], i * 4); // 5 : lisse, et suit la haie qui s'aplatit (matieres.js)
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nq), 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(C, 4, true));
  g.setAttribute('mat', new THREE.BufferAttribute(M, 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(lit(Uint16Array, q.i)), 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  g.userData.partage = true;
  memoire.set(cle, g);
  return g;
}
/** Ajoute à la bibliothèque un objet fabriqué par le jeu : ses trois niveaux de détail, déjà au format des attributs ci-dessus. */
export function enregistre(nom, niveaux) {
  if (!J_ || J_[nom]) return;
  J_[nom] = {
    n: niveaux.map((g, k) => {
      g.computeBoundingBox();
      g.userData.partage = true;
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(g.index.array), 1));
      memoire.set(nom + k, g);
      const { min, max } = g.boundingBox;
      return { o: min.toArray(), e: max.clone().sub(min).toArray(), k: [0, g.attributes.position.count], i: [0, g.index.count] };
    }),
  };
}
/** Oublie une géométrie recopiée dans le tampon commun. */
export const oublie = (nom, niveau) => memoire.delete(nom + niveau);
