// Petits effets des véhicules : poussière des chemins, éclaboussures, eau larguée par le Canadair, fumée de pneus, et ombre portée de l'avion au sol.
import * as THREE from 'three';

const N = 500;
export function creeEffets(J) {
  const pos = new Float32Array(N * 3),
    info = new Float32Array(N * 2),
    col = new Float32Array(N * 3),
    etat = Array.from({ length: N }, () => ({ vie: 0 }));
  let suivant = 0,
    actifs = 0;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('info', new THREE.BufferAttribute(info, 2).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('teinte', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { echelle: { value: 600 }, jour: { value: 1 } },
    vertexShader: `
      attribute vec2 info; attribute vec3 teinte; varying float a; varying vec3 c; uniform float echelle;
      void main() {
        a = info.y; c = teinte; vec4 p = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * p; gl_PointSize = min(220., info.x * echelle / max(1., -p.z));
      }`,
    fragmentShader: `
      varying float a; varying vec3 c; uniform float jour;
      void main() {
        float d = length(gl_PointCoord - .5) * 2., k = a * smoothstep(1., .15, d);
        if (k < .01) discard;
        gl_FragColor = vec4(c * jour, k);
        #include <colorspace_fragment>
      }`,
  });
  const P = new THREE.Points(g, m);
  P.frustumCulled = false;
  P.visible = false;
  P.renderOrder = 6;
  P.name = 'poussières';
  J.scene.add(P);
  const teinte = new THREE.Color();

  /** Jette une particule. o : { x, y, z, vx, vy, vz, taille, grossit, vie, opacite, couleur, poids } en coordonnées du monde. */
  function jette(o) {
    const i = suivant;
    suivant = (suivant + 1) % N;
    etat[i] = { ...o, age: 0, vie: o.vie || 1 };
    teinte.set(o.couleur ?? 0xcbb48c);
    col.set([teinte.r, teinte.g, teinte.b], i * 3);
    g.attributes.teinte.needsUpdate = true;
    actifs = Math.max(actifs, 1);
  }
  const h = a => (Math.random() - 0.5) * a;

  const poussiere = (x, y, z, force, couleur) =>
    jette({
      x: x + h(0.6),
      y: y + h(0.6),
      z: z + 0.15,
      vx: h(1.4),
      vy: h(1.4),
      vz: 0.5 + Math.random() * 0.8,
      taille: 0.6 + force * 0.5,
      grossit: 2.2,
      vie: 1.1 + Math.random() * 0.7,
      opacite: 0.22 * force,
      couleur,
      poids: -0.1,
      frein: 1.5,
    });
  const eclabousse = (x, y, z, n = 6, v = 3) => {
    for (let k = 0; k < n; k++)
      jette({
        x: x + h(1.6),
        y: y + h(1.6),
        z: z + 0.1,
        vx: h(v),
        vy: h(v),
        vz: v * (0.6 + Math.random() * 0.7),
        taille: 0.35,
        grossit: 1.1,
        vie: 0.9,
        opacite: 0.7,
        couleur: 0xeef7fb,
        poids: 9,
        frein: 0.6,
      });
  };
  const largue = (x, y, z, vx, vy) => {
    for (let k = 0; k < 5; k++)
      jette({
        x: x + h(2.5),
        y: y + h(2.5),
        z: z - 1,
        vx: vx * 0.75 + h(4),
        vy: vy * 0.75 + h(4),
        vz: -2 + h(2),
        taille: 2.2,
        grossit: 4.5,
        vie: 3.4,
        opacite: 0.5,
        couleur: 0xe8f3f8,
        poids: 7,
        frein: 0.8,
      });
  };

  function maj(dt) {
    if (!actifs) return;
    const F = J.monde.F;
    let vivants = 0;
    for (let i = 0; i < N; i++) {
      const o = etat[i];
      if (o.vie <= 0) {
        info[i * 2 + 1] = 0;
        continue;
      }
      o.age += dt;
      if (o.age >= o.vie) {
        o.vie = 0;
        info[i * 2 + 1] = 0;
        continue;
      }
      vivants++;
      const f = Math.exp(-(o.frein || 0) * dt),
        t = o.age / o.vie;
      o.vx *= f;
      o.vy *= f;
      o.vz = (o.vz - (o.poids || 0) * dt) * f;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.z += o.vz * dt;
      pos[i * 3] = o.x - F.x;
      pos[i * 3 + 1] = o.z;
      pos[i * 3 + 2] = -(o.y - F.y);
      info[i * 2] = o.taille + (o.grossit || 0) * o.age;
      info[i * 2 + 1] = (o.opacite ?? 0.5) * Math.min(1, t * 8) * (1 - t);
    }
    P.visible = vivants > 0;
    actifs = vivants;
    g.attributes.position.needsUpdate = g.attributes.info.needsUpdate = true;
    m.uniforms.echelle.value = J.renderer.domElement.height * 0.8;
    m.uniforms.jour.value = J.parc ? 1 - 0.8 * J.parc.nuit : 1;
  }

  // ── ombre de l'avion : silhouette douce posée au sol dans la direction du soleil, au-delà de la portée des vraies ombres ──
  const silhouette = helico => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const k = c.getContext('2d');
    k.filter = 'blur(3px)';
    k.fillStyle = '#000';
    k.beginPath();
    if (helico) {
      k.arc(74, 64, 38, 0, 7);
      k.globalAlpha = 0.35;
      k.fill();
      k.globalAlpha = 1;
      k.beginPath();
      k.ellipse(78, 64, 22, 9, 0, 0, 7);
      k.fillRect(14, 61, 56, 6);
    } else {
      k.ellipse(64, 64, 46, 6, 0, 0, 7);
      k.fill();
      k.fillRect(66, 6, 15, 116);
      k.fillRect(18, 42, 9, 44);
    }
    k.fill();
    const t = new THREE.CanvasTexture(c);
    t.userData.partage = true;
    return t;
  };
  const mOmbre = new THREE.MeshBasicMaterial({
      color: 0x0c1420,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    }),
    ombre = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mOmbre),
    tex = {};
  ombre.visible = false;
  ombre.renderOrder = 2;
  ombre.name = 'ombre avion';
  J.scene.add(ombre);
  const nor = new THREE.Vector3(),
    haut = new THREE.Vector3(0, 1, 0),
    q1 = new THREE.Quaternion(),
    q2 = new THREE.Quaternion();
  function ombreAvion(S, fiche) {
    const vol = S.mode === 'avion' && S.hauteurSol > 1.5 && (S.hauteurSol > 45 || !J.qualite.ombres),
      d = J.dirSoleil;
    ombre.visible = false;
    if (!vol || S.hauteurSol > 1100 || (J.parc && J.parc.nuit > 0.5) || !d || d.y < 0.12) return;
    const recul = Math.min(6, 1 / d.y),
      M = J.monde,
      x = S.x - d.x * recul * S.hauteurSol,
      y = S.y + d.z * recul * S.hauteurSol,
      z = M.hauteurEn(x, y),
      e = fiche.vol.envergure,
      type = fiche.vol.type;
    mOmbre.map = tex[type] ||= silhouette(type === 'helico');
    const p = 5;
    nor.set(M.solEn(x - p, y) - M.solEn(x + p, y), 2 * p, M.solEn(x, y + p) - M.solEn(x, y - p)).normalize();
    q1.setFromUnitVectors(haut, nor);
    q2.setFromAxisAngle(haut, S.cap);
    ombre.quaternion.copy(q1).multiply(q2);
    M.versScene(x, y, z + 0.25, ombre.position);
    const flou = 1 + S.hauteurSol / 500;
    ombre.scale.setScalar(e * 1.1 * flou);
    mOmbre.opacity = (0.42 * Math.max(0.12, 1 - S.hauteurSol / 1100)) / flou;
    ombre.visible = true;
  }
  return { jette, poussiere, eclabousse, largue, maj, ombreAvion, traces: creeTraces(J) };
}

// Traces de pneus : un ruban de rectangles réutilisés en boucle, posé juste au-dessus de la chaussée. Un seul appel de dessin.
const NT = 260;
function creeTraces(J) {
  const pos = new Float32Array(NT * 12),
    coul = new Float32Array(NT * 16),
    index = [],
    lieu = new Float64Array(NT * 12),
    force = new Float32Array(NT * 2),
    dernier = new Map();
  for (let i = 0; i < NT; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(coul, 4).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(index);
  const m = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
    o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  o.visible = false;
  o.renderOrder = 2;
  o.name = 'traces de pneus';
  J.scene.add(o);
  let suivant = 0,
    origine = '',
    use = 0;
  const place = i => {
    const F = J.monde.F;
    for (let k = 0; k < 4; k++) {
      const b = i * 12 + k * 3;
      pos[b] = lieu[b] - F.x;
      pos[b + 1] = lieu[b + 1];
      pos[b + 2] = -(lieu[b + 2] - F.y);
    }
  };
  /** Prolonge la trace d'une roue. cle : numéro de la roue ; f : noirceur 0..1 ; 0 = la roue ne marque plus. */
  function marque(cle, x, y, z, f, largeur = 0.17) {
    const a = dernier.get(cle);
    if (f <= 0) return void dernier.delete(cle);
    if (!a) return void dernier.set(cle, { x, y, z, f, nx: 0, ny: 0 });
    const dx = x - a.x,
      dy = y - a.y,
      d = Math.hypot(dx, dy);
    if (d < 0.35) return;
    if (d < 4) {
      const nx = (-dy / d) * largeur * 0.5,
        ny = (dx / d) * largeur * 0.5,
        ax = a.nx || nx,
        ay = a.ny || ny,
        i = suivant,
        b = i * 12;
      suivant = (suivant + 1) % NT;
      lieu.set([a.x + ax, a.z, a.y + ay, a.x - ax, a.z, a.y - ay, x + nx, z, y + ny, x - nx, z, y - ny], b);
      force[i * 2] = a.f;
      force[i * 2 + 1] = f;
      place(i);
      use = NT;
      dernier.set(cle, { x, y, z, f, nx, ny });
    } else dernier.set(cle, { x, y, z, f, nx: 0, ny: 0 });
  }
  let t = 0;
  function maj(dt) {
    if (!use) return;
    const F = J.monde.F,
      k = F.x + '/' + F.y;
    if (k !== origine) {
      origine = k;
      for (let i = 0; i < NT; i++) place(i);
    }
    t += dt;
    if (t < 0.1) return void (g.attributes.position.needsUpdate = true);
    let reste = 0;
    for (let i = 0; i < NT * 2; i++) {
      force[i] = Math.max(0, force[i] - t * 0.035); // efface en une demi-minute
      reste = Math.max(reste, force[i]);
      const b = i * 8;
      coul[b + 3] = coul[b + 7] = force[i] * 0.62;
      coul[b] = coul[b + 1] = coul[b + 2] = coul[b + 4] = coul[b + 5] = coul[b + 6] = 0.012;
    }
    t = 0;
    o.visible = reste > 0;
    if (!reste) use = 0;
    g.attributes.color.needsUpdate = g.attributes.position.needsUpdate = true;
  }
  return { marque, maj };
}
