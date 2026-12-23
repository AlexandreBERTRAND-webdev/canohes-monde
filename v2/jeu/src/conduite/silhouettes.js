// Silhouettes des piétons : corps d'un seul tenant sculptés hors ligne (outils/blender/vehicules_pietons.py), membres pliés en douceur dans le nuanceur.
// Deux modèles instanciés (pantalon, jupe) ; taille, carrure, teintes, manches courtes et short changent d'une personne à l'autre. Pieds à y = 0, regard vers +X, 1,72 m.
import * as THREE from 'three';

// Zones de couleur du fichier : 0 peau, 1 haut, 2 bas, 3 cheveux, 4 chaussures, 5 avant-bras, 6 mollets
// Membres : 0 tronc et tête, 1 et 2 jambes, 3 et 4 bras (impair : gauche), 5 jupe
const HANCHE = 0.9,
  GENOU = 0.48,
  CHEVILLE = 0.09,
  EPAULE = 1.38,
  COUDE = 1.13;

// ── lecture du fichier, une seule fois pour tous les lots ──
let lecture = null;
const modeles = () =>
  (lecture ||= fetch('vehicules/pietons.bin')
    .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
    .then(litModeles));

/** Fichier pietons.bin → deux géométries (pantalon, jupe). */
export function litModeles(tampon) {
  const v = new DataView(tampon),
    res = [];
  let o = 8;
  for (let k = v.getUint32(4, true); k > 0; k--) {
    const n = v.getUint32(o, true),
      ni = v.getUint32(o + 4, true),
      g = new THREE.BufferGeometry();
    o += 8;
    const pos = new Float32Array(n * 3),
      p = new Int16Array(tampon, o, n * 4);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) pos[i * 3 + c] = p[i * 4 + c] / 16000;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(tampon, o + n * 8, n * 4), 4, true));
    g.setAttribute('partie', new THREE.BufferAttribute(new Uint8Array(tampon, o + n * 12, n * 2), 2));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(tampon, o + n * 14, ni), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.2);
    // vertexColors attend un attribut « color » : blanc, la vraie teinte vient de l'instance
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(n * 3).fill(255), 3, true));
    res.push(g);
    o += Math.ceil((n * 14 + ni * 2) / 4) * 4;
  }
  return res;
}

// ── marche ──
// f : phase de la jambe gauche. sin f > 0 : jambe devant. Le genou plie quand la jambe revient vers l'avant, le pied reste à plat au sol,
// le bassin et les épaules tournent en sens contraire, le poids passe d'une jambe à l'autre.
const MARCHE = `
  attribute vec2 partie;         // zone de couleur, membre
  attribute vec4 pas;            // phase, ampleur, couleur de peau (partie décimale) et tenue (partie entière), carrure
  attribute vec3 teinteHaut; attribute vec3 teinteBas; attribute vec3 teinteCheveux;
  vec3 tourneZ( vec3 v, float a ) { float c = cos( a ), s = sin( a ); return vec3( c * v.x - s * v.y, s * v.x + c * v.y, v.z ); }
  vec3 tourneY( vec3 v, float a ) { float c = cos( a ), s = sin( a ); return vec3( c * v.x + s * v.z, v.y, c * v.z - s * v.x ); }
  void plie( inout vec3 p, inout vec3 n, vec3 c, float a ) { p = tourneZ( p - c, a ) + c; n = tourneZ( n, a ); }
  void marche( inout vec3 p, inout vec3 n ) {
    float m = partie.y, A = pas.y, gauche = mod( m, 2. ), f = pas.x + ( gauche > .5 ? 0. : 3.14159 ), y = p.y;
    if ( m > .5 && m < 2.5 ) {
      float avant = max( 0., cos( f + .55 ) ),
        genou = - ( .06 + ( .14 * max( 0., sin( f - .5 ) ) + .95 * avant * avant ) * A ),
        hanche = ( .42 * sin( f ) + .05 ) * A;
      plie( p, n, vec3( 0., ${CHEVILLE}, 0. ), - ( hanche + genou ) * .62 * smoothstep( .15, .07, y ) );
      plie( p, n, vec3( .006, ${GENOU}, 0. ), genou * smoothstep( ${GENOU} + .07, ${GENOU} - .07, y ) );
      plie( p, n, vec3( 0., ${HANCHE}, 0. ), hanche + .03 );
    } else if ( m > 2.5 && m < 4.5 ) {
      float s = - sin( f );
      plie( p, n, vec3( -.01, ${COUDE}, 0. ), ( .2 + ( .22 + .2 * s ) * A ) * smoothstep( ${COUDE} + .05, ${COUDE} - .05, y ) );
      plie( p, n, vec3( -.01, ${EPAULE}, 0. ), .36 * s * A - .04 );
      y = ${EPAULE};
    } else if ( m > 4.5 ) {
      float b = smoothstep( .95, .55, y );                     // la jupe suit les cuisses
      p.x *= 1. + .55 * b * A * abs( sin( f ) ); p.x += .05 * b * sin( 2. * f ) * A;
    }
    float tour = A * sin( pas.x ) * mix( .1, - .13, smoothstep( .85, 1.35, y ) ) * ( 1. - .75 * smoothstep( 1.42, 1.5, y ) );
    p = tourneY( p, tour ); n = tourneY( n, tour );
    p.z += .018 * A * cos( pas.x ) * smoothstep( .1, .9, y );
    p.x += ( y - .9 ) * .045 * A * A * step( .9, y );
  }`;
const TEINTE = `
  float zone = partie.x, tenue = floor( pas.z );
  vec3 peau = mix( vec3( .74, .47, .33 ), vec3( .16, .08, .05 ), fract( pas.z ) );
  bool nu = zone < .5 || ( zone > 4.5 && zone < 5.5 && mod( tenue, 2. ) > .5 ) || ( zone > 5.5 && tenue > 1.5 );
  vColor.rgb = nu ? peau : zone < 1.5 || ( zone > 4.5 && zone < 5.5 ) ? teinteHaut : zone < 2.5 || zone > 5.5 ? teinteBas : zone < 3.5 ? teinteCheveux : vec3( .045, .04, .04 );`;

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

// Tenue d'une personne (manches courtes, short), tirée de son pas : toujours la même pour elle.
const tenue = p => (p.tenue ??= (Math.floor(p.repos * 7.3) % 5 < 2 ? 1 : 0) + (!p.jupe && Math.floor(p.repos * 3.1) % 4 === 0 ? 2 : 0));

/** Lot de piétons instanciés. pose(i, matrice, personne) puis fin(n). Invisible tant que le modèle n'est pas lu. */
export function creeLot(jupe, places, ombres, source = modeles()) {
  const attr = t => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(places * t), t);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    },
    A = { pas: attr(4), teinteHaut: attr(3), teinteBas: attr(3), teinteCheveux: attr(3) },
    o = new THREE.InstancedMesh(new THREE.BufferGeometry(), matierePieton(), places);
  let pret = false;
  o.customDepthMaterial = ombrePieton();
  o.name = 'piétons';
  o.frustumCulled = false;
  o.castShadow = ombres;
  o.receiveShadow = true;
  o.count = 0;
  o.visible = false;
  source
    .then(L => {
      const g = L[jupe ? 1 : 0].clone();
      for (const nom in A) g.setAttribute(nom, A[nom]);
      o.geometry.dispose();
      o.geometry = g;
      pret = true;
    })
    .catch(e => console.warn('piétons', e.message));
  return {
    maille: o,
    pose(i, m, p) {
      o.setMatrixAt(i, m);
      A.pas.setXYZW(i, p.phase, p.ampleur, tenue(p) + Math.min(0.99, p.peau), p.carrure);
      p.haut.toArray(A.teinteHaut.array, i * 3);
      p.bas.toArray(A.teinteBas.array, i * 3);
      p.cheveux.toArray(A.teinteCheveux.array, i * 3);
    },
    fin(n) {
      o.count = n;
      o.visible = pret && n > 0;
      if (!o.visible) return;
      o.instanceMatrix.needsUpdate = true;
      for (const a of Object.values(A)) a.needsUpdate = true;
    },
  };
}
