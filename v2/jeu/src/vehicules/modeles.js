// J.modeles : fabrique des véhicules. fabrique(id, { leger, couleur }) → THREE.Group, avant vers +X, posé à y = 0.
// userData : roues (chaque roue tourne par rotation.z ; son parent braque par rotation.y si userData.dirige), caisse (partie suspendue), feux(etat), helices, volets, pivot, triangles.
// Version légère pour le trafic : modeles.geometrieLegere(id) → { geometrie, materiau } prêts pour un InstancedMesh, couleur par instance (setColorAt) appliquée à la peinture seule.
// Ces maillages viennent de public/vehicules/trafic.bin (outils/vehicules_trafic.mjs) : 2 600 triangles sur bureau, 1 400 sur tablette.
// Au niveau 0, ou si le fichier manque : version fabriquée sur place, moins de 800.
import * as THREE from 'three';
import { Piece } from './forge.js';
import { ROUTIERS, COULEURS } from './carrosseries.js';
import { VOLANTS } from './aeronefs.js';
import { creeMatieres, creeEnvironnement, TEINTES } from './materiaux.js';
import { litGlb, pourTrafic, creeMatieresGlb, enLots, ombreContact } from './glb.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function creeModeles(renderer, detail = 1, ombres = true) {
  const env = creeEnvironnement(renderer),
    M = creeMatieres(env, detail),
    PLANS = { ...ROUTIERS, ...VOLANTS },
    legeres = new Map(),
    cache = new Map(),
    glb = new Map(), // modèles Blender déjà lus : id → { fiche, parts }
    MG = creeMatieresGlb(M, detail >= 2);

  // disque flou d'une hélice en rotation
  let texDisque = null;
  const disque = () => {
    if (texDisque) return texDisque;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const k = c.getContext('2d'),
      g = k.createRadialGradient(64, 64, 8, 64, 64, 63);
    g.addColorStop(0, 'rgba(40,42,48,.55)');
    g.addColorStop(0.55, 'rgba(60,64,70,.30)');
    g.addColorStop(0.9, 'rgba(80,84,90,.34)');
    g.addColorStop(0.93, 'rgba(240,200,40,.42)');
    g.addColorStop(0.98, 'rgba(240,200,40,.32)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    k.fillStyle = g;
    k.fillRect(0, 0, 128, 128);
    texDisque = new THREE.CanvasTexture(c);
    texDisque.colorSpace = THREE.SRGBColorSpace;
    texDisque.userData.partage = true;
    return texDisque;
  };

  function complet(id, couleur) {
    const plan = cache.get(id) || PLANS[id]({ leger: false });
    cache.set(id, plan);
    // deux-roues : le cavalier se cache pièce par pièce, il garde une matière par nom ; les autres passent par les lots des modèles Blender
    const parPiece = id === 'moto' || id === 'velo',
      ancien = M.pour(couleur ?? COULEURS[id] ?? 0xc8161f, undefined, !!VOLANTS[id]),
      feu = parPiece ? null : MG.feux(),
      lots = parPiece ? {} : { peinture: MG.peinture(couleur ?? COULEURS[id] ?? 0xc8161f), divers: MG.divers, dedans: MG.dedans, verre: MG.verre, feux: feu.matiere },
      mat = m => lots[m] || ancien(m),
      G = new THREE.Group(),
      caisse = new THREE.Group(),
      roues = [],
      helices = [],
      volets = [];
    let tri = plan.P.triangles;
    G.name = 'véhicule ' + id;
    G.rotation.order = 'YZX';
    caisse.rotation.order = 'YZX';
    if (!plan.geo) plan.geo = new Map();
    const pose = (piece, dans, cle) => {
      if (!plan.geo.has(cle)) plan.geo.set(cle, new Map(parPiece ? [...piece.lots.keys()].map(m => [m, piece.geometrie(m)]) : enLots(piece, /^(roue|helice)/.test(cle))));
      for (const [m, g] of plan.geo.get(cle)) {
        if (!g.attributes.position.count) continue;
        g.userData.partage = true;
        const o = new THREE.Mesh(g, mat(m));
        o.name = m;
        o.castShadow = ombres && !/^(verre|lueur|image|feux|dedans)/.test(m);
        o.receiveShadow = ombres && /^(peinture|blanc|pneu|noir|divers)/.test(m);
        if (/^verre$/.test(m)) o.renderOrder = 3;
        dans.add(o);
      }
    };
    pose(plan.P, caisse, 'caisse');
    G.add(caisse);
    for (const q of plan.roues) {
      const cle = 'roue' + q.r;
      if (!plan.geo.has(cle)) plan[cle] = plan.roue(q);
      const braque = new THREE.Group(),
        r = new THREE.Group(),
        face = new THREE.Group();
      braque.position.set(q.x, q.y, q.z);
      if (q.z < 0) face.rotation.y = Math.PI;
      pose(plan[cle], face, cle);
      tri += plan[cle].triangles;
      r.add(face);
      r.userData = { rayon: q.r, dirige: q.dirige, y: q.y };
      braque.add(r);
      G.add(braque);
      roues.push(r);
    }
    for (const h of plan.helices || []) {
      const g = new THREE.Group();
      g.position.set(...h.p);
      pose(h.P, g, 'helice' + h.rayon);
      tri += h.P.triangles;
      const d = new THREE.Mesh(
        new THREE.CircleGeometry(h.rayon, 40),
        new THREE.MeshBasicMaterial({ map: disque(), transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0 }),
      );
      if (h.axe === 'x') d.rotation.y = Math.PI / 2;
      else if (h.axe === 'y') d.rotation.x = Math.PI / 2;
      d.visible = false;
      d.renderOrder = 4;
      const s = new THREE.Group();
      s.position.set(...h.p);
      if (h.axe === 'x') d.position.x = 0.02;
      s.add(d);
      caisse.add(g, s);
      helices.push({ pales: g, disque: d, axe: h.axe });
    }
    for (const v of plan.volets || []) {
      const o = new THREE.Mesh(new THREE.BoxGeometry(v.c, 0.05, v.l), mat('peinture'));
      o.position.x = -v.c / 2;
      const g = new THREE.Group();
      g.position.set(v.a.x + 0.02, v.a.y - 0.05, v.a.z + (v.s * v.l) / 2);
      g.add(o);
      g.visible = false;
      caisse.add(g);
      volets.push(g);
      tri += 12;
    }
    // feux : { stop, recul, gauche, droite, gyro, phares } de 0 à 1
    if (!VOLANTS[id]) {
      const b = new THREE.Box3().setFromObject(caisse);
      // deux roues : le guidon est large, mais rien ne fait d'ombre sous lui
      const large = id === 'moto' || id === 'velo' ? 0.42 : b.max.z - b.min.z;
      G.add(ombreContact(b.max.x - b.min.x, large, (b.max.x + b.min.x) / 2));
    }
    const feux = e => {
      if (feu) return regleFeux(feu, e);
      const r = (n, v) => {
        mat(n).emissiveIntensity = v;
      };
      r('lueurstop', 0.45 + 2.4 * (e.stop || 0) + 0.5 * (e.phares || 0));
      r('lueurrecul', 1.6 * (e.recul || 0));
      r('lueurcligG', 2.4 * (e.gauche || 0));
      r('lueurcligD', 2.4 * (e.droite || 0));
      r('phare', 0.05 + 2.4 * (e.phares || 0));
      r('lueurgyro', 0.15 + 4 * (e.gyro || 0));
    };
    G.userData = {
      id,
      caisse,
      roues,
      feux,
      helices,
      volets,
      pivot: plan.pivot || 0,
      triangles: Math.round(tri),
      matieres: mat,
      reflets: refletsDe(G),
    };
    return G;
  }
  // feux par numéro (palette.js) : stop, recul, clignotants, jour, phares, gyrophare
  function regleFeux(feu, e) {
    feu.regle(0, 0.5 + 3 * (e.stop || 0) + 0.7 * (e.phares || 0));
    feu.regle(1, 2 * (e.recul || 0));
    feu.regle(2, 3 * (e.gauche || 0));
    feu.regle(3, 3 * (e.droite || 0));
    feu.regle(4, 1.5 + (e.phares || 0));
    feu.regle(5, 0.05 + 3 * (e.phares || 0));
    feu.regle(6, 0.15 + 5 * (e.gyro || 0));
  }

  // ── modèle Blender ──
  /** Lit public/vehicules/<id>.glb. Tant qu'il n'est pas lu, fabrique() rend la version calculée sur place. */
  async function chargeGlb(id, tampon) {
    if (glb.has(id)) return;
    glb.set(id, await litGlb(tampon));
    // le trafic et les voitures garées ont peut-être déjà pris l'ancienne forme : on change son contenu sur place
    for (const [cle, r] of legeres) {
      const g = cle.startsWith(id) && glb.get(id).parts.get(cle.slice(id.length));
      if (!g) continue;
      const neuve = pourTrafic(g);
      r.geometrie.dispose();
      for (const nom of Object.keys(r.geometrie.attributes)) r.geometrie.deleteAttribute(nom);
      for (const nom in neuve.attributes) r.geometrie.setAttribute(nom, neuve.attributes[nom]);
      r.geometrie.setIndex(neuve.index);
      r.geometrie.computeBoundingSphere();
      r.triangles = neuve.index.count / 3;
    }
  }
  const plaques = new Map();
  function geometriePlaques(id, L) {
    if (!plaques.has(id)) {
      const G = L.map(q => new THREE.PlaneGeometry(0.52, 0.11).rotateY((q.sens * Math.PI) / 2).rotateZ(-(q.inc || 0)).translate(q.x, q.y, q.z || 0)),
        g = mergeGeometries(G);
      g.userData.partage = true;
      plaques.set(id, g);
    }
    return plaques.get(id);
  }
  // images collées sur la tôle (bandeau de la police, marquages) : grilles de points relevées par Blender
  const decors = new Map();
  function geometrieDecor(id, k, { n: [nx, nz], sens, points }) {
    const cle = id + k;
    if (decors.has(cle)) return decors.get(cle);
    const g = new THREE.BufferGeometry(),
      uv = [],
      ind = [];
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) uv.push(sens > 0 ? i / nx : 1 - i / nx, j / nz);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const a = i * (nz + 1) + j,
          b = a + nz + 1;
        ind.push(...(sens > 0 ? [a, b, a + 1, b, b + 1, a + 1] : [a, a + 1, b, b, a + 1, b + 1]));
      }
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(ind);
    g.computeVertexNormals();
    g.userData.partage = true;
    decors.set(cle, g);
    return g;
  }
  function completGlb(id, couleur) {
    const { fiche, parts } = glb.get(id),
      G = new THREE.Group(),
      caisse = new THREE.Group(),
      feu = MG.feux(),
      mats = { peinture: MG.peinture(couleur ?? COULEURS[id] ?? 0xc8161f), divers: MG.divers, dedans: MG.dedans, verre: MG.verre, feux: feu.matiere },
      roues = [];
    let tri = 0;
    G.name = 'véhicule ' + id;
    G.rotation.order = caisse.rotation.order = 'YZX';
    G.add(caisse);
    const pose = (cle, dans) => {
      for (const lot in mats) {
        const g = parts.get(cle + ':' + lot);
        if (!g) continue;
        const o = new THREE.Mesh(g, mats[lot]);
        o.name = lot;
        o.castShadow = ombres && lot !== 'verre' && lot !== 'dedans' && lot !== 'feux';
        o.receiveShadow = ombres && lot !== 'feux';
        if (lot === 'verre') o.renderOrder = 3;
        dans.add(o);
        tri += g.index.count / 3;
      }
    };
    pose('caisse', caisse);
    if (fiche.plaques?.length) {
      const o = new THREE.Mesh(geometriePlaques(id, fiche.plaques), M.commune('image:plaque'));
      o.name = 'image:plaque';
      caisse.add(o);
    }
    for (const [k, d] of (fiche.decors || []).entries()) {
      const o = new THREE.Mesh(geometrieDecor(id, k, d), M.commune(d.image));
      o.name = d.image;
      o.receiveShadow = ombres;
      caisse.add(o);
    }
    for (const q of fiche.roues) {
      const braque = new THREE.Group(),
        r = new THREE.Group(),
        face = new THREE.Group();
      braque.position.set(q.x, q.y, q.z);
      if (q.z < 0) face.rotation.y = Math.PI;
      pose(q.objet, face);
      r.add(face);
      r.userData = { rayon: q.r, dirige: q.dirige, y: q.y };
      braque.add(r);
      G.add(braque);
      roues.push(r);
    }
    const b = parts.get('leger').boundingBox;
    G.add(ombreContact(b.max.x - b.min.x, b.max.z - b.min.z, (b.max.x + b.min.x) / 2));
    const feux = e => regleFeux(feu, e);
    feux({});
    G.userData = { id, blender: true, caisse, roues, feux, helices: [], volets: [], pivot: fiche.pivot || 0, triangles: Math.round(tri), matieres: M.commune, reflets: refletsDe(G) };
    return G;
  }
  const refletsDe = G => v => {
    for (const o of new Set(tousMat(G)))
      if (o.envMap) {
        o.userData.reflet ??= o.envMapIntensity;
        o.envMapIntensity = o.userData.reflet * v;
      }
  };
  const tousMat = G => {
    const t = [];
    G.traverse(o => {
      if (o.material) t.push(o.material);
    });
    return t;
  };

  // Maillages préparés : lus une fois au démarrage.
  let prepares = null;
  async function charge(url) {
    const t = await (await fetch(url)).arrayBuffer(),
      n = new DataView(t).getUint32(0, true),
      e = JSON.parse(new TextDecoder().decode(new Uint8Array(t, 4, n)));
    prepares = { ...e, tampon: t, base: 4 + n };
  }
  const RUGUEUX = m =>
    /^(pneu|noirmat|habit|peau|bleu|vert|siege)$/.test(m)
      ? 0.95
      : /^verre/.test(m)
        ? 0.06
        : /^(jante|acier|chrome)$/.test(m)
          ? 0.35
          : m === 'noir'
            ? 0.5
            : 0.28;
  function prepare(id, niveau) {
    const q = prepares && prepares.modeles.find(m => m.id === id && m.niveau === niveau);
    if (!q) return null;
    const { tampon: T, base: B, palette } = prepares,
      S = q.sommets,
      P = new Uint16Array(T, B + q.p, S * 3),
      N = new Int8Array(T, B + q.n, S * 4);
    const pos = new Float32Array(S * 3),
      nor = new Int8Array(S * 3),
      col = new Float32Array(S * 3),
      asp = new Float32Array(S * 2),
      teintes = palette.map(m => new THREE.Color(TEINTES[m]));
    for (let i = 0; i < S; i++) {
      for (let k = 0; k < 3; k++) {
        pos[i * 3 + k] = q.min[k] + P[i * 3 + k] * q.pas;
        nor[i * 3 + k] = N[i * 4 + k];
      }
      const m = N[i * 4 + 3],
        c = teintes[m];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
      asp[i * 2] = palette[m] === 'peinture' ? 1 : 0;
      asp[i * 2 + 1] = RUGUEUX(palette[m]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aspect', new THREE.BufferAttribute(asp, 2));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(T, B + q.i, q.triangles * 3), 1));
    return g;
  }

  // Une seule géométrie, couleurs par sommet ; l'attribut « aspect » dit où appliquer la couleur du véhicule et la rugosité de la matière.
  function geometrieLegere(id, niveau = detail >= 2 ? 'moyen' : detail >= 1 ? 'tablette' : 'leger') {
    const cle = id + niveau;
    if (legeres.has(cle)) return legeres.get(cle);
    const fin = glb.get(id)?.parts.get(niveau),
      toute = fin ? pourTrafic(fin) : prepare(id, niveau);
    if (toute) {
      const r = { geometrie: toute, materiau: matLeger(), triangles: toute.index.count / 3, couleur: COULEURS[id] };
      toute.userData.partage = true;
      toute.computeBoundingSphere();
      legeres.set(cle, r);
      return r;
    }
    const plan = PLANS[id]({ leger: true }),
      P = new Piece();
    P.fusionne(plan.P);
    for (const q of plan.roues) P.fusionne(plan.roue(q), new THREE.Matrix4().makeTranslation(q.x, q.y, q.z));
    for (const h of plan.helices || []) if (h.rayon > 1) P.fusionne(h.P, new THREE.Matrix4().makeTranslation(...h.p));
    const pos = [],
      nor = [],
      col = [],
      aspect = [],
      c = new THREE.Color();
    for (const m of P.lots.keys()) {
      if (m.startsWith('image')) continue;
      const g = P.geometrie(m, /pneu|peau/.test(m) ? 1.2 : 0.7).toNonIndexed(),
        n = g.attributes.position.count;
      c.set(TEINTES[m] ?? 0x888888);
      for (const v of g.attributes.position.array) pos.push(v);
      for (const v of g.attributes.normal.array) nor.push(v);
      for (let i = 0; i < n; i++) {
        col.push(c.r, c.g, c.b);
        aspect.push(m === 'peinture' ? 1 : 0, RUGUEUX(m));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aspect', new THREE.Float32BufferAttribute(aspect, 2));
    const r = { geometrie: mergeVertices(g, 1e-4), materiau: matLeger(), triangles: pos.length / 9, roues: plan.roues, couleur: COULEURS[id] };
    r.geometrie.userData.partage = true;
    r.geometrie.computeBoundingSphere();
    legeres.set(cle, r);
    return r;
  }
  // La couleur d'instance (ou de matériau) ne teinte que la carrosserie, pas les vitres ni les pneus.
  let mLeger = null;
  function matLeger() {
    if (mLeger) return mLeger;
    const m = (mLeger =
      detail < 1
        ? new THREE.MeshLambertMaterial({ vertexColors: true })
        : new THREE.MeshStandardMaterial({ vertexColors: true, envMap: M.ciel, envMapIntensity: 0.8, metalness: 0.12, roughness: 1 }));
    M.suit(m);
    m.userData.partage = true;
    m.onBeforeCompile = teintePeinture;
    m.customProgramCacheKey = () => 'vehicule-leger';
    return m;
  }
  function teintePeinture(s) {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aspect; varying float vRugueux;').replace(
      '#include <color_vertex>',
      `
      vRugueux = aspect.y; vColor = vec4( color, 1.0 );
      #ifdef USE_INSTANCING_COLOR
        vColor.rgb = mix( color, color * instanceColor, aspect.x );
      #endif
      #ifdef USE_BATCHING_COLOR
        vColor.rgb = mix( color, color * getBatchingColor( getIndirectIndex( gl_DrawID ) ).rgb, aspect.x );
      #endif`,
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRugueux;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRugueux;');
  }
  function leger(id, couleur, niveau) {
    const r = geometrieLegere(id, niveau),
      G = new THREE.Group(),
      g = r.geometrie.clone(),
      c = new THREE.Color(couleur ?? r.couleur),
      a = g.attributes.color,
      p = g.attributes.aspect;
    for (let i = 0; i < a.count; i++) if (p.getX(i) > 0.5) a.setXYZ(i, c.r, c.g, c.b);
    const o = new THREE.Mesh(g, r.materiau);
    o.castShadow = ombres;
    G.add(o);
    G.name = 'véhicule léger ' + id;
    G.rotation.order = 'YZX';
    G.userData = { id, roues: [], caisse: G, triangles: r.triangles, feux() {}, helices: [], volets: [], pivot: 0 };
    return G;
  }
  return {
    fabrique: (id, { leger: l = false, couleur } = {}) => {
      if (!PLANS[id]) id = 'citadine';
      return l ? leger(id, couleur, typeof l === 'string' ? l : undefined) : glb.has(id) ? completGlb(id, couleur) : complet(id, couleur);
    },
    geometrieLegere,
    ids: Object.keys(PLANS),
    couleurs: COULEURS,
    env,
    matieres: M,
    charge,
    chargeGlb,
    matiereLegere: matLeger,
  };
}

// Modèles faits sous Blender : celui du joueur est attendu au démarrage, les autres arrivent ensuite sans rien bloquer.
export const BLENDER = ['citadine', 'berline', 'camionnette', 'police'];
const litFichier = async url => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' : ' + r.status);
  return r.arrayBuffer();
};

export async function init(J) {
  J.modeles = creeModeles(J.renderer, J.qualite.niveau, J.qualite.ombres);
  const prend = async id => {
    try {
      await J.modeles.chargeGlb(id, await litFichier(`vehicules/${id}.glb`));
      J.bus.emet('modele', { id });
    } catch (e) {
      console.warn('véhicule', id, ': version de secours', e.message);
    }
  };
  const premier = BLENDER.includes(J.prm.get('vehicule')) ? J.prm.get('vehicule') : 'citadine';
  await Promise.all([
    J.modeles.charge('vehicules/trafic.bin').catch(e => console.warn('véhicules du trafic : version de secours', e.message)),
    ...(BLENDER.includes(premier) ? [prend(premier)] : []),
  ]);
  (async () => {
    for (const id of BLENDER) if (id !== premier) await prend(id);
  })();
}

/** Dès que le ciel du jeu fournit son environnement, les carrosseries le reflètent. */
export function maj(J) {
  if (J.envCiel) J.modeles.matieres.changeCiel(J.envCiel);
}
