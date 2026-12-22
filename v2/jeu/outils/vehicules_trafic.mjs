// Prépare les véhicules du trafic : part des modèles détaillés, retire l'intérieur, simplifie le maillage à deux niveaux, écrit public/vehicules/trafic.bin.
// À relancer quand un modèle change : npm i --no-save meshoptimizer (licence MIT, outil seulement), puis node outils/vehicules_trafic.mjs [chemin de meshoptimizer]
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
globalThis.document ??= {
  createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }) }) }),
};
const { Piece, roue } = await import('../src/vehicules/forge.js'),
  { ROUTIERS } = await import('../src/vehicules/carrosseries.js'),
  { VOLANTS } = await import('../src/vehicules/aeronefs.js'),
  { TEINTES } = await import('../src/vehicules/materiaux.js');
const { MeshoptSimplifier: S } = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : 'meshoptimizer');
await S.ready;

const PLANS = { ...ROUTIERS, ...VOLANTS },
  NIVEAUX = { moyen: 2600, tablette: 1400 },
  PALETTE = Object.keys(TEINTES);
const GENS = ['peau', 'habit', 'cheveux', 'casquette'],
  DEDANS = ['interieur', 'siege'];
const OTE = {
  citadine: [...DEDANS, ...GENS, 'rouge'],
  berline: [...DEDANS, ...GENS, 'rouge'],
  police: [...DEDANS, ...GENS, 'rouge', 'bleu'],
  camionnette: [...DEDANS, ...GENS, 'rouge', 'vert'],
  pompiers: [...DEDANS, ...GENS],
  bus: [...DEDANS, ...GENS, 'rouge', 'vert', 'orange', 'bleu'],
  avion: DEDANS,
  canadair: DEDANS,
  helico: DEDANS,
};
const DEVIENT = {
  verre: 'verrefonce',
  'image:plaque': 'blanc',
  'image:police': 'bleu',
  'image:volet': 'gris',
  'image:busGirouette': 'noir',
  'image2:cadran': 'noir',
  chrome: 'jante',
};

// Roue de tablette : pneu à 14 côtés et disque de jante, posée après la simplification de la caisse pour rester ronde.
function roueSimple(q, id) {
  const P = new Piece(),
    l = Math.min(0.32, q.r * 0.62) * (/moto|velo/.test(id) ? 0.4 : 1),
    j = id === 'tracteur' ? 'jaune' : 'jante';
  P.cylindre('pneu', q.r, q.r, l, [0, 0, 0], [Math.PI / 2, 0, 0], 14);
  for (const s of [1, -1])
    P.pose(j, new THREE.CylinderGeometry(q.r * 0.62, q.r * 0.66, 0.01, 10, 1), [0, 0, s * (l / 2 + 0.004)], [Math.PI / 2, 0, 0]);
  return P;
}
// Pièces minces qui font reconnaître le véhicule de loin : simplifiées à part et décollées de la tôle, sinon elles disparaissent avec elle.
const MINCES = /^(phare|lueur|feufond|image:plaque|image:police)/;
function assembleMinces(id) {
  const P = new Piece(),
    A = PLANS[id]({ leger: false }).P;
  P.fusionne(A);
  const T = indexe(P, id, m => MINCES.test(m)),
    sortie = [];
  for (const c of new Set(T.coul)) {
    const I = Uint32Array.from({ length: T.ind.length / 3 }, (_, i) => i)
      .filter(i => T.coul[T.ind[i * 3]] === c)
      .reduce((l, i) => (l.push(T.ind[i * 3], T.ind[i * 3 + 1], T.ind[i * 3 + 2]), l), []);
    const [r] = S.simplify(new Uint32Array(I), T.pos, 3, Math.min(I.length, Math.max(8, Math.round((I.length / 3) * 0.12)) * 3), 0.02);
    sortie.push(...r);
  }
  for (let i = 0; i < T.pos.length; i++) T.pos[i] += T.nor[i] * 0.014;
  return { ...T, ind: new Uint32Array(sortie) };
}
function assemble(id, simple) {
  const plan = PLANS[id]({ leger: false }),
    P = new Piece();
  P.fusionne(plan.P);
  const M = new THREE.Matrix4(),
    demi = new THREE.Matrix4().makeRotationY(Math.PI);
  if (simple !== 'sans')
    for (const q of plan.roues) {
      M.makeTranslation(q.x, q.y, q.z);
      if (q.z < 0) M.multiply(demi);
      P.fusionne(simple ? roueSimple(q, id) : plan.roue(q), M);
    }
  for (const h of plan.helices || []) P.fusionne(h.P, new THREE.Matrix4().makeTranslation(...h.p));
  return indexe(P, id, simple === 'sans' ? m => !MINCES.test(m) : undefined);
}
function assembleRoues(id) {
  const plan = PLANS[id]({ leger: false }),
    P = new Piece();
  for (const q of plan.roues) P.fusionne(roueSimple(q, id), new THREE.Matrix4().makeTranslation(q.x, q.y, q.z));
  return plan.roues.length ? indexe(P, id) : 0;
}
function indexe(P, id, garde = () => true) {
  const pos = [],
    att = [],
    ind = [],
    coul = [],
    vus = new Map();
  for (const m of P.lots.keys()) {
    if ((OTE[id] || []).includes(m) || !garde(m)) continue;
    const n = DEVIENT[m] || m;
    if (n.startsWith('image')) continue;
    const c = PALETTE.indexOf(n);
    if (c < 0) {
      console.warn('teinte inconnue', n);
      continue;
    }
    const g = P.geometrie(m),
      a = g.attributes.position.array,
      b = g.attributes.normal.array,
      I = g.index ? g.index.array : Uint32Array.from({ length: a.length / 3 }, (_, i) => i);
    for (const i of I) {
      const k =
        [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]].map(v => Math.round(v * 1500)).join() +
        '|' +
        [b[i * 3], b[i * 3 + 1], b[i * 3 + 2]].map(v => Math.round(v * 12)).join() +
        '|' +
        c;
      let j = vus.get(k);
      if (j === undefined) {
        j = coul.length;
        vus.set(k, j);
        pos.push(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
        att.push(b[i * 3], b[i * 3 + 1], b[i * 3 + 2]);
        coul.push(c);
      }
      ind.push(j);
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(att), coul, ind: new Uint32Array(ind) };
}

const tetes = [],
  blocs = [];
let decalage = 0;
const range = t => {
  const o = decalage;
  blocs.push(Buffer.from(t.buffer, t.byteOffset, t.byteLength));
  decalage += t.byteLength;
  const r = (4 - (decalage % 4)) % 4;
  if (r) {
    blocs.push(Buffer.alloc(r));
    decalage += r;
  }
  return o;
};
for (const id of Object.keys(PLANS)) {
  for (const [niveau, but0] of Object.entries(NIVEAUX)) {
    const ajouts = niveau === 'tablette' ? [assembleRoues(id), assembleMinces(id)].filter(a => a && a.ind.length) : [],
      A = assemble(id, niveau === 'tablette' ? 'sans' : false),
      plein = A.ind.length / 3,
      but = but0 - ajouts.reduce((n, a) => n + a.ind.length / 3, 0);
    // la couleur compte comme un attribut très lourd : une vitre ne bave jamais sur la tôle
    const att = new Float32Array(A.coul.length * 4);
    for (let i = 0; i < A.coul.length; i++) {
      att.set(A.nor.subarray(i * 3, i * 3 + 3), i * 4);
      att[i * 4 + 3] = A.coul[i];
    }
    let [I] = S.simplifyWithAttributes(
      A.ind,
      A.pos,
      3,
      att,
      4,
      niveau === 'moyen' ? [0.35, 0.35, 0.35, 4] : [0.15, 0.15, 0.15, 4],
      null,
      but * 3,
      0.2,
      ['Prune'],
    );
    if (I.length / 3 > but * 1.12) console.log('  trop lourd', id, niveau, I.length / 3);
    if (I.length / 3 > but * 1.5) [I] = S.simplifySloppy(I, A.pos, 3, null, but * 3, 0.3);
    for (const ajout of ajouts) {
      const n0 = A.coul.length,
        colle = (a, b, T) => {
          const t = new T(a.length + b.length);
          t.set(a);
          t.set(b, a.length);
          return t;
        };
      A.pos = colle(A.pos, ajout.pos, Float32Array);
      A.nor = colle(A.nor, ajout.nor, Float32Array);
      A.coul = A.coul.concat(ajout.coul);
      I = colle(
        I,
        ajout.ind.map(i => i + n0),
        Uint32Array,
      );
    }
    const num = new Map(),
      ordre = [];
    const J = Uint16Array.from(I, i => {
      let j = num.get(i);
      if (j === undefined) {
        j = ordre.length;
        num.set(i, j);
        ordre.push(i);
      }
      return j;
    });
    const min = [1e9, 1e9, 1e9],
      max = [-1e9, -1e9, -1e9];
    for (const i of ordre)
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], A.pos[i * 3 + k]);
        max[k] = Math.max(max[k], A.pos[i * 3 + k]);
      }
    const pas = Math.max(...max.map((v, k) => v - min[k])) / 65535;
    const p = new Uint16Array(ordre.length * 3),
      n = new Int8Array(ordre.length * 4);
    ordre.forEach((i, j) => {
      for (let k = 0; k < 3; k++) {
        p[j * 3 + k] = Math.round((A.pos[i * 3 + k] - min[k]) / pas);
        n[j * 4 + k] = Math.round(A.nor[i * 3 + k] * 127);
      }
      n[j * 4 + 3] = A.coul[i];
    });
    tetes.push({
      id,
      niveau,
      sommets: ordre.length,
      triangles: J.length / 3,
      min: min.map(v => +v.toFixed(5)),
      pas,
      p: range(p),
      n: range(n),
      i: range(J),
    });
    console.log(id.padEnd(12), niveau.padEnd(6), plein, '→', J.length / 3, 'triangles', ordre.length, 'sommets');
  }
}
const ent = Buffer.from(JSON.stringify({ palette: PALETTE, modeles: tetes })),
  long = Buffer.alloc(4),
  bourre = Buffer.alloc((4 - (ent.length % 4)) % 4, 32);
long.writeUInt32LE(ent.length + bourre.length);
const dos = join(dirname(dirname(fileURLToPath(import.meta.url))), 'public/vehicules');
mkdirSync(dos, { recursive: true });
const tout = Buffer.concat([long, ent, bourre, ...blocs]);
writeFileSync(join(dos, 'trafic.bin'), tout);
console.log('trafic.bin', (tout.length / 1024).toFixed(0), 'ko');
