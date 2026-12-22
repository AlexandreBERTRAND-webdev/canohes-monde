// Silhouettes des piétons : corps arrondis (révolutions et capsules à normales douces), membres articulés animés dans le nuanceur.
// Deux modèles instanciés (pantalon, jupe) ; taille, teintes et pas changent d'une personne à l'autre. Pieds à y = 0, regard vers +X, 1,72 m.
import * as THREE from 'three';

// Zones de couleur : l'instance donne la teinte de chacune
const PEAU = 0,
  HAUT = 1,
  BAS = 2,
  CHEVEUX = 3,
  CHAUSSURE = 4;
// Membres : 0 tronc, 1 et 2 cuisses, 3 et 4 jambes, 5 et 6 bras, 7 et 8 avant-bras (impair : gauche)
const HANCHE = 0.9,
  GENOU = 0.49,
  EPAULE = 1.4,
  COUDE = 1.12;

class Corps {
  pos = [];
  nor = [];
  zone = [];
  membre = [];
  pose(geo, zone, membre, x, y, z, { rot, ech } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo,
      m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))),
        new THREE.Vector3(...(ech || [1, 1, 1])),
      );
    g.applyMatrix4(m);
    this.pos.push(...g.attributes.position.array);
    this.nor.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) {
      this.zone.push(zone);
      this.membre.push(membre);
    }
    return this;
  }
  // volume de révolution : liste de [rayon, hauteur], aplati d'avant en arrière
  tourne(points, zone, membre, x, z, plat = 1, large = 1, n = 14) {
    const courbe = new THREE.SplineCurve(points.map(p => new THREE.Vector2(p[0], p[1]))).getPoints(points.length * 3);
    for (const p of courbe) p.x = Math.max(0.001, p.x);
    return this.pose(new THREE.LatheGeometry(courbe, n), zone, membre, x, 0, z, { ech: [plat, 1, large] });
  }
  geometrie() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('zone', new THREE.Float32BufferAttribute(this.zone, 1));
    g.setAttribute('membre', new THREE.Float32BufferAttribute(this.membre, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.2);
    return g;
  }
}

function tete(c, long) {
  c.pose(new THREE.SphereGeometry(0.105, 16, 12), PEAU, 0, 0.01, 1.6, 0, { ech: [1, 1.22, 0.88] });
  c.pose(new THREE.CapsuleGeometry(0.05, 0.08, 3, 10), PEAU, 0, -0.005, 1.47, 0);
  c.pose(new THREE.SphereGeometry(0.018, 8, 6), PEAU, 0, 0.115, 1.59, 0, { ech: [1, 1.3, 0.8] }); // nez
  c.pose(new THREE.SphereGeometry(0.114, 20, 12, 0, 6.2832, 0, 1.6), CHEVEUX, 0, -0.018, 1.628, 0, { ech: [1.02, 1.2, 0.95], rot: [0, 0, 0.42] });
  if (long) c.pose(new THREE.CapsuleGeometry(0.075, 0.2, 4, 12), CHEVEUX, 0, -0.07, 1.5, 0, { ech: [0.7, 1, 1.15], rot: [0, 0, -0.1] });
}
function bras(c) {
  for (const s of [-1, 1]) {
    const k = s < 0 ? 0 : 1,
      z = s * 0.183;
    c.tourne(
      [
        [0.022, 1.42],
        [0.044, 1.385],
        [0.046, 1.28],
        [0.04, 1.13],
      ].reverse(),
      HAUT,
      5 + k,
      0,
      z,
    );
    c.tourne(
      [
        [0.043, 1.15],
        [0.04, 1.08],
        [0.033, 0.98],
      ].reverse(),
      HAUT,
      7 + k,
      0,
      z,
    );
    c.tourne(
      [
        [0.03, 0.99],
        [0.027, 0.92],
      ].reverse(),
      PEAU,
      7 + k,
      0,
      z,
    );
    c.pose(new THREE.SphereGeometry(0.036, 10, 8), PEAU, 7 + k, 0.005, 0.87, z, { ech: [1, 1.5, 0.6] });
  }
}
function jambes(c, zoneJambe) {
  for (const s of [-1, 1]) {
    const k = s < 0 ? 0 : 1,
      z = s * 0.088;
    c.tourne(
      [
        [0.05, 0.94],
        [0.088, 0.86],
        [0.076, 0.68],
        [0.058, 0.48],
      ].reverse(),
      zoneJambe,
      1 + k,
      0,
      z,
    );
    c.tourne(
      [
        [0.057, 0.5],
        [0.056, 0.36],
        [0.046, 0.2],
        [0.042, 0.07],
      ].reverse(),
      zoneJambe,
      3 + k,
      -0.004,
      z,
    );
    c.pose(new THREE.CapsuleGeometry(0.044, 0.15, 4, 10), CHAUSSURE, 3 + k, 0.045, 0.045, z, { rot: [0, 0, Math.PI / 2], ech: [0.95, 1, 0.98] });
  }
}
export function silhouette(jupe) {
  const c = new Corps();
  tete(c, jupe);
  bras(c);
  jambes(c, jupe ? PEAU : BAS);
  // buste : épaules, taille, bas de la veste
  c.tourne(
    [
      [0.05, 1.46],
      [0.13, 1.43],
      [0.176, 1.37],
      [0.17, 1.22],
      [jupe ? 0.145 : 0.165, 1.08],
      [jupe ? 0.14 : 0.176, 0.95],
      [jupe ? 0.12 : 0.174, 0.88],
    ].reverse(),
    HAUT,
    0,
    0,
    0,
    0.62,
    1,
    18,
  );
  if (jupe)
    c.tourne(
      [
        [0.15, 1.0],
        [0.19, 0.9],
        [0.225, 0.7],
        [0.25, 0.52],
        [0.24, 0.515],
      ].reverse(),
      BAS,
      0,
      0,
      0,
      0.8,
      0.95,
      20,
    );
  else
    c.tourne(
      [
        [0.14, 0.96],
        [0.158, 0.9],
        [0.15, 0.82],
        [0.05, 0.78],
      ].reverse(),
      BAS,
      0,
      0,
      0,
      0.6,
      1,
      16,
    );
  return c.geometrie();
}

// Animation de marche : rotation des membres autour de la hanche, du genou, de l'épaule et du coude
const MARCHE = `
  attribute float zone; attribute float membre;
  attribute vec4 pas;            // phase, ampleur, couleur de peau (0..1), carrure
  attribute vec3 teinteHaut; attribute vec3 teinteBas; attribute vec3 teinteCheveux;
  vec3 tourneZ( vec3 v, float a ) { float c = cos( a ), s = sin( a ); return vec3( c * v.x - s * v.y, s * v.x + c * v.y, v.z ); }
  void marche( inout vec3 p, inout vec3 n ) {
    float m = membre + 0.5, gauche = step( 1.0, mod( m, 2.0 ) ) , f = pas.x + ( gauche > 0.5 ? 0.0 : 3.14159 );
    if ( m < 1.0 ) { p.x += ( p.y - 0.9 ) * 0.04 * pas.y; return; }
    if ( m < 5.0 ) {
      if ( m > 3.0 ) { float g = - max( 0.0, sin( f + 1.9 ) ) * 0.72 * pas.y; vec3 c = vec3( 0.0, ${GENOU}, 0.0 ); p = tourneZ( p - c, g ) + c; n = tourneZ( n, g ); }
      float h = sin( f ) * 0.48 * pas.y; vec3 c = vec3( 0.0, ${HANCHE}, 0.0 ); p = tourneZ( p - c, h ) + c; n = tourneZ( n, h );
    } else {
      if ( m > 7.0 ) { float g = 0.32 + 0.25 * pas.y; vec3 c = vec3( 0.0, ${COUDE}, 0.0 ); p = tourneZ( p - c, g ) + c; n = tourneZ( n, g ); }
      float h = - sin( f ) * 0.42 * pas.y; vec3 c = vec3( 0.0, ${EPAULE}, 0.0 ); p = tourneZ( p - c, h ) + c; n = tourneZ( n, h );
    }
  }`;
const TEINTE = `
  vec3 peau = mix( vec3( 0.78, 0.52, 0.38 ), vec3( 0.20, 0.10, 0.06 ), pas.z );
  vColor.rgb = zone < 0.5 ? peau : zone < 1.5 ? teinteHaut : zone < 2.5 ? teinteBas : zone < 3.5 ? teinteCheveux : vec3( 0.045, 0.04, 0.04 );`;

function anime(m, couleur) {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + MARCHE);
    if (couleur) {
      s.vertexShader = s.vertexShader
        .replace('#include <color_vertex>', '#include <color_vertex>\n' + TEINTE)
        .replace(
          '#include <beginnormal_vertex>',
          'vec3 objectNormal = vec3( normal ), pMarche = vec3( position ); marche( pMarche, objectNormal ); pMarche.xz *= pas.w;',
        )
        .replace('#include <begin_vertex>', 'vec3 transformed = pMarche;');
    } else
      s.vertexShader = s.vertexShader.replace(
        '#include <begin_vertex>',
        'vec3 nMarche = vec3( 0.0, 1.0, 0.0 ), transformed = vec3( position ); marche( transformed, nMarche ); transformed.xz *= pas.w;',
      );
  };
  m.customProgramCacheKey = () => 'pieton' + (couleur ? '' : ' ombre');
  return m;
}
export const matierePieton = () => anime(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }), true);
export const ombrePieton = () => anime(new THREE.MeshDepthMaterial(), false);

/** Lot de piétons instanciés. pose(i, matrice, personne) puis fin(n). */
export function creeLot(jupe, places, ombres) {
  const g = silhouette(jupe),
    attr = (nom, t) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(places * t), t);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(nom, a);
      return a;
    },
    A = { pas: attr('pas', 4), haut: attr('teinteHaut', 3), bas: attr('teinteBas', 3), cheveux: attr('teinteCheveux', 3) };
  // vertexColors attend un attribut « color » : on le remplit de blanc, la vraie teinte vient de l'instance
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  const o = new THREE.InstancedMesh(g, matierePieton(), places);
  o.customDepthMaterial = ombrePieton();
  o.name = 'piétons';
  o.frustumCulled = false;
  o.castShadow = ombres;
  o.receiveShadow = true;
  o.count = 0;
  return {
    maille: o,
    pose(i, m, p) {
      o.setMatrixAt(i, m);
      A.pas.setXYZW(i, p.phase, p.ampleur, p.peau, p.carrure);
      p.haut.toArray(A.haut.array, i * 3);
      p.bas.toArray(A.bas.array, i * 3);
      p.cheveux.toArray(A.cheveux.array, i * 3);
    },
    fin(n) {
      o.count = n;
      o.visible = n > 0;
      if (!n) return;
      o.instanceMatrix.needsUpdate = true;
      for (const a of Object.values(A)) a.needsUpdate = true;
    },
  };
}
