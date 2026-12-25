// J.modeles : fabrique des véhicules. fabrique(id, { leger, couleur }) → THREE.Group, avant vers +X, posé à y = 0.
// userData : roues (chaque roue tourne par rotation.z ; son parent braque par rotation.y si userData.dirige), caisse (partie suspendue), feux(etat), helices, volets, pivot, triangles.
// Version légère pour le trafic : modeles.geometrieLegere(id) → { geometrie, materiau } prêts pour un InstancedMesh, couleur par instance (setColorAt) appliquée à la peinture seule.
// Tous viennent de public/vehicules/<id>.glb (outils/blender/vehicules.py). Trafic : 2 600 triangles sur bureau, 1 400 sur tablette, 800 au loin.
// Tant qu'un fichier n'est pas lu, une version simple est fabriquée sur place, puis remplacée sans rien recharger.
import * as THREE from 'three';
import { Piece } from './forge.js';
import { ROUTIERS, COULEURS } from './carrosseries.js';
import { VOLANTS } from './aeronefs.js';
import { creeMatieres, creeEnvironnement, TEINTES } from './materiaux.js';
import { litGlb, pourTrafic, creeMatieresGlb, enLots, ombreContact, ombreDeLot } from './glb.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { jumelle } from '../rendu/ombres.js';

export function creeModeles(renderer, detail = 1, ombres = true) {
  const env = creeEnvironnement(renderer),
    M = creeMatieres(env, detail),
    PLANS = { ...ROUTIERS, ...VOLANTS },
    legeres = new Map(),
    cache = new Map(),
    glb = new Map(), // modèles Blender déjà lus : id → { fiche, parts }
    MG = creeMatieresGlb(M, detail >= 2);

  // disque flou d'une hélice en rotation : traînées des pales, bout à peine plus clair. Éclairé comme le reste, donc sombre la nuit.
  let texDisque = null;
  function disque(rayon) {
    if (!texDisque) {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const k = c.getContext('2d'),
        g = k.createRadialGradient(128, 128, 10, 128, 128, 127);
      g.addColorStop(0, 'rgba(26,28,32,.62)');
      g.addColorStop(0.3, 'rgba(34,36,41,.4)');
      g.addColorStop(0.84, 'rgba(48,51,57,.24)');
      g.addColorStop(0.9, 'rgba(150,152,155,.2)');
      g.addColorStop(0.965, 'rgba(150,152,155,.14)');
      g.addColorStop(1, 'rgba(150,152,155,0)');
      k.fillStyle = g;
      k.fillRect(0, 0, 256, 256);
      k.globalCompositeOperation = 'destination-out'; // traînées : le flou n'est jamais uniforme
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * 6.2832 + Math.sin(i * 7.1) * 0.12;
        k.fillStyle = `rgba(0,0,0,${0.05 + 0.05 * Math.sin(i * 3.7) ** 2})`;
        for (let j = 1; j < 5; j++) {
          k.beginPath();
          k.moveTo(128, 128);
          k.arc(128, 128, 128, a, a + 0.055 * j);
          k.fill();
        }
      }
      texDisque = new THREE.CanvasTexture(c);
      texDisque.colorSpace = THREE.SRGBColorSpace;
      texDisque.userData.partage = true;
    }
    const d = new THREE.Mesh(
      new THREE.CircleGeometry(rayon, 48),
      new THREE.MeshLambertMaterial({ map: texDisque, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, opacity: 0 }),
    );
    d.visible = false;
    d.renderOrder = 4;
    return d;
  }
  /** Pales et disque flou d'une hélice, accrochés à la caisse. h : { p, axe, rayon }. */
  function poseHelice(h, pales, caisse) {
    const d = disque(h.rayon),
      s = new THREE.Group();
    if (h.axe === 'x') {
      d.rotation.y = Math.PI / 2;
      d.position.x = 0.02;
    } else if (h.axe === 'y') d.rotation.x = Math.PI / 2;
    pales.position.set(...h.p);
    s.position.set(...h.p);
    s.add(d);
    caisse.add(pales, s);
    return { pales, disque: d, axe: h.axe };
  }
  /** Volet hypersustentateur : lame qui s'amincit vers l'arrière, charnière au bord avant. v : { s, l, c }, a : place de la charnière. */
  function poseVolet({ s, l, c, e = 0.06 }, [x, y, z], materiau, caisse) {
    const g = new THREE.BoxGeometry(c, e, l).translate(-c / 2, 0, 0),
      P = g.attributes.position,
      n = P.count,
      o = new THREE.Group();
    for (let i = 0; i < n; i++) if (P.getX(i) < -c / 2) P.setY(i, P.getY(i) * 0.15);
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 4));
    g.setAttribute('aspect4', new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, i) => [90, 20, 0, 255][i % 4]), 4));
    o.position.set(x, y, z + (s * l) / 2);
    o.add(new THREE.Mesh(g, materiau));
    o.visible = false;
    caisse.add(o);
    return o;
  }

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
      pose(h.P, g, 'helice' + h.rayon);
      tri += h.P.triangles;
      helices.push(poseHelice(h, g, caisse));
    }
    for (const v of plan.volets || []) {
      volets.push(poseVolet(v, [v.a.x + 0.02, v.a.y - 0.05, v.a.z], mat('peinture'), caisse));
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
    // appareils volants : feux de bout d'aile, balise rouge
    feu.regle(7, 0.35 + 3 * (e.phares || 0));
    feu.regle(8, 0.35 + 3 * (e.phares || 0));
    feu.regle(9, 0.1 + 6 * (e.gyro || 0));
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
    for (const { G, couleur, enfants } of replis.get(id) || []) {
      G.remove(...enfants);
      const N = completGlb(id, couleur);
      G.add(...N.children);
      G.userData = N.userData;
    }
    replis.delete(id);
  }
  // véhicules complets fabriqués avant la lecture de leur fichier : id → [{ G, couleur, enfants }]
  const replis = new Map();
  function repli(id, couleur) {
    const G = complet(id, couleur);
    replis.set(id, [...(replis.get(id) || []), { G, couleur, enfants: [...G.children] }]);
    return G;
  }
  const plaques = new Map();
  function geometriePlaques(id, L) {
    if (!plaques.has(id)) {
      const G = L.map(q => new THREE.PlaneGeometry(q.l || 0.52, q.h || 0.11).rotateY((q.sens * Math.PI) / 2).rotateZ(-(q.inc || 0)).translate(q.x, q.y, q.z || 0)),
        g = mergeGeometries(G);
      g.userData.partage = true;
      plaques.set(id, g);
    }
    return plaques.get(id);
  }
  // images collées sur la tôle (bandeau de la police, marquages) : grilles de points relevées par Blender
  const decors = new Map();
  /** Toutes les poses d'une même image sur un véhicule : une seule géométrie, un seul appel de dessin. */
  function geometrieDecors(id, image, L) {
    const cle = id + image;
    if (!decors.has(cle)) {
      const g = mergeGeometries(L.map(geometrieDecor));
      g.userData.partage = true;
      decors.set(cle, g);
    }
    return decors.get(cle);
  }
  function geometrieDecor({ n: [nx, nz], sens, points }) {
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
        o.castShadow = ombres && lot !== 'verre' && lot !== 'feux' && (lot !== 'dedans' || !!fiche.cavalier);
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
    for (const image of new Set((fiche.decors || []).map(d => d.image))) {
      const o = new THREE.Mesh(geometrieDecors(id, image, fiche.decors.filter(d => d.image === image)), M.commune(image));
      o.name = image;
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
    const helices = (fiche.helices || []).map(h => {
        const pales = new THREE.Group();
        pose(h.objet, pales);
        return poseHelice(h, pales, caisse);
      }),
      volets = (fiche.volets || []).map(v => poseVolet(v, v.a, mats.peinture, caisse));
    if (!fiche.vol) G.add(ombreContact(...empreinte(parts.get('leger'), fiche)));
    const feux = e => regleFeux(feu, e);
    feux({});
    G.userData = { id, blender: true, caisse, roues, feux, helices, volets, pivot: fiche.pivot || 0, triangles: Math.round(tri), matieres: M.commune, reflets: refletsDe(G) };
    return G;
  }
  /** Longueur, largeur et milieu de l'ombre au sol. Deux-roues : le guidon est large, mais rien ne fait d'ombre sous lui. */
  const empreinte = (g, fiche) => {
    const b = g.boundingBox || (g.computeBoundingBox(), g.boundingBox);
    return [b.max.x - b.min.x, fiche?.large || b.max.z - b.min.z, (b.max.x + b.min.x) / 2];
  };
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

  // Une seule géométrie, couleurs par sommet ; l'attribut « aspect » dit où appliquer la couleur du véhicule et la rugosité de la matière.
  function geometrieLegere(id, niveau = detail >= 2 ? 'moyen' : detail >= 1 ? 'tablette' : 'leger') {
    const cle = id + niveau;
    if (legeres.has(cle)) return legeres.get(cle);
    const lu = glb.get(id),
      fin = lu?.parts.get(niveau) || lu?.parts.get('leger'),
      pres = niveau !== 'leger' || detail < 1; // au loin, l'ombre au sol ne se verrait pas
    if (fin) {
      const g = pourTrafic(fin),
        r = { geometrie: g, materiau: matLeger(), triangles: g.index.count / 3, couleur: COULEURS[id] };
      if (pres && !lu.fiche.vol) g.userData.ombre = empreinte(fin, lu.fiche);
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
    if (pres && !VOLANTS[id]) r.geometrie.userData.ombre = empreinte(r.geometrie, plan.roues.length === 2 ? { large: 0.42 } : null);
    legeres.set(cle, r);
    return r;
  }
  // La couleur d'instance (ou de matériau) ne teinte que la carrosserie, pas les vitres ni les pneus.
  let mLeger = null,
    mGroupe = null,
    mVitre = null;
  function matLeger() {
    if (mLeger) return mLeger;
    const m = (mLeger =
      detail < 1
        ? new THREE.MeshLambertMaterial({ vertexColors: true })
        : new THREE.MeshStandardMaterial({ vertexColors: true, envMap: M.ciel, envMapIntensity: 0.8, metalness: 0.12, roughness: 1 }));
    M.suit(m);
    m.userData.partage = true;
    m.onBeforeCompile = teintePeinture;
    m.onBeforeRender = ombreDeLot;
    m.customProgramCacheKey = () => 'vehicule-leger';
    return m;
  }
  /** Vitres des voitures garées toutes proches, en maillage groupé : « aspect » = (opacité, rugosité), et la couleur d'exemplaire dit de combien elles se ferment (0 : on voit dedans, 1 : opaques, comme au niveau suivant). */
  function matVitre() {
    const m = M.suit(new THREE.MeshStandardMaterial({ vertexColors: true, envMap: M.ciel, envMapIntensity: 1.1, metalness: 0.12, roughness: 1, transparent: true, depthWrite: false }));
    m.userData.partage = true;
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aspect; varying float vRugueux;')
        .replace('#include <color_vertex>', 'vRugueux = aspect.y; vColor = vec4( color, mix( aspect.x, 1.0, getBatchingColor( getIndirectIndex( gl_DrawID ) ).r ) );');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vRugueux;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRugueux;');
    };
    m.customProgramCacheKey = () => 'vitre-groupee';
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
    fabrique: (id, { leger: l = false, couleur, seul = false } = {}) => {
      if (!PLANS[id]) id = 'citadine';
      return l ? leger(id, couleur, typeof l === 'string' ? l : undefined) : glb.has(id) ? completGlb(id, couleur) : (seul ? complet : repli)(id, couleur);
    },
    geometrieLegere,
    ids: Object.keys(PLANS),
    couleurs: COULEURS,
    env,
    matieres: M,
    chargeGlb,
    pieces: id => glb.get(id), // { fiche, parts } du fichier déjà lu, sinon undefined
    matiereLegere: matLeger,
    matiereGroupee: () => (mGroupe ||= M.suit(jumelle(matLeger()))), // pour un maillage groupé (voitures garées)
    vitreGroupee: () => (mVitre ||= matVitre()),
  };
}

// Modèles faits sous Blender : celui du joueur est attendu au démarrage, les autres arrivent ensuite sans rien bloquer.
// Ordre d'arrivée : ce qui roule partout, puis l'avion (premier choix en vol), puis le reste.
export const BLENDER = ['citadine', 'berline', 'camionnette', 'avion', 'bus', 'camion', 'moto', 'police', 'pompiers', 'tracteur', 'canadair', 'helico', 'velo'];
const litFichier = async url => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' : ' + r.status);
  return r.arrayBuffer();
};

export async function init(J) {
  J.modeles = creeModeles(J.renderer, J.qualite.niveau, J.qualite.ombres);
  const pris = new Map();
  /** Lit un modèle, une seule fois ; le parc le demande dès qu'on choisit un véhicule, sans attendre son tour. */
  const prend = (J.modeles.demande = id => {
    if (!pris.has(id) && BLENDER.includes(id))
      pris.set(
        id,
        litFichier(`vehicules/${id}.glb`)
          .then(t => J.modeles.chargeGlb(id, t))
          .then(() => J.bus.emet('modele', { id }))
          .catch(e => console.warn('véhicule', id, ': version de secours', e.message)),
      );
    return pris.get(id);
  });
  const premier = J.prm.get('vehicule');
  await prend(BLENDER.includes(premier) ? premier : 'citadine');
  // les voitures qu'on voit partout pendant le chargement, le reste une fois le jeu affiché, un par un
  const pret = new Promise(r => J.bus.ecoute('pret', r));
  (async () => {
    for (const [i, id] of BLENDER.entries()) {
      if (i === 3) await pret;
      if (i >= 3) await new Promise(r => setTimeout(r, 300));
      await prend(id);
    }
  })();
}

/** Dès que le ciel du jeu fournit son environnement, les carrosseries le reflètent. */
export function maj(J) {
  if (J.envCiel) J.modeles.matieres.changeCiel(J.envCiel);
}
