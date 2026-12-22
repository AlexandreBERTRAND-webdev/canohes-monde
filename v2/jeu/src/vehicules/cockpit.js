// Habitacle vu de l'intérieur : tableau de bord, compteurs vivants, volant qui tourne, montants, pavillon, rétroviseur ; planche de bord et manche pour l'avion et l'hélicoptère.
// Construit au premier passage à la vue intérieure, accroché à la caisse. Tout est à plus de 0,45 m de l'oeil (plan proche de la caméra : 0,4 m).
import * as THREE from 'three';
import { Piece } from './forge.js';

const borne = (v, a, b) => (v < a ? a : v > b ? b : v);

/** oeil : [x, y, z] dans le repère de la caisse (z positif à droite). Renvoie { groupe, maj(kmh, regime, volant, altitude) }. */
export function creeCockpit(J, f, oeil) {
  const mat = J.modeles.matieres.commune,
    G = new THREE.Group(),
    [x, y, z] = oeil,
    vol = f.mode === 'avion',
    aiguilles = [];
  G.name = 'habitacle';
  const ajoute = (P, dans = G) => {
    for (const m of P.lots.keys()) {
      const o = new THREE.Mesh(P.geometrie(m), mat(m));
      o.name = m;
      o.receiveShadow = false;
      o.castShadow = false;
      dans.add(o);
    }
  };
  const cadranDe = (texte, haut) => {
    const t = texture(texte);
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, color: haut ? 0xffffff : 0xdddddd });
  };
  // cadran rond face au conducteur, avec aiguille ; valeur 0..1 sur 270 degrés
  function cadran(cx, cy, cz, r, texte, val) {
    const g = new THREE.Group();
    g.position.set(cx, cy, cz);
    g.rotation.z = -0.22;
    const d = new THREE.Mesh(new THREE.CircleGeometry(r, 28).rotateY(-Math.PI / 2), cadranDe(texte, true));
    g.add(d);
    const a = new THREE.Mesh(
      new THREE.BoxGeometry(0.003, r * 0.82, r * 0.07).translate(0, r * 0.33, 0),
      new THREE.MeshBasicMaterial({ color: 0xff5a2a }),
    );
    a.position.x = -0.006;
    g.add(a);
    G.add(g);
    aiguilles.push({ a, val });
  }

  const roue = new THREE.Group(),
    inclinee = new THREE.Group();
  if (!vol) voiture();
  else planche();

  function voiture() {
    const L = Math.min(2.3, f.larg - 0.22),
      g = 1 + borne((f.haut - 1.5) * 0.18, 0, 0.35),
      P = new Piece(),
      haut = y - 0.27 * g,
      xb = x + 0.62 * g;
    // dessus de planche, casquette des compteurs, console, garnitures de porte
    P.boite('interieur', 0.62 * g, 0.16, L, [xb + 0.24 * g, haut - 0.1, 0], [0, 0, -0.05], 0.07, 4);
    P.boite('noir', 0.3, 0.3, L * 0.99, [xb + 0.06, haut - 0.3, 0], [0, 0, 0.12], 0.05, 3);
    P.boite('interieur', 0.2, 0.1, 0.42, [xb + 0.02, haut + 0.01, z], [0, 0, -0.12], 0.045, 4);
    P.boite('noir', 0.05, 0.17, 0.3, [xb - 0.09, haut - 0.12, z + (z < 0 ? 0.42 : -0.42)], [0, 0, 0.2], 0.015, 2);
    P.boite('acier', 0.03, 0.012, 0.26, [xb - 0.12, haut - 0.23, z + (z < 0 ? 0.42 : -0.42)], [0, 0, 0], 0.005, 1);
    for (const s of [-1, 1]) P.boite('interieur', 1.5, 0.1, 0.09, [x + 0.28, y - 0.36 * g, (s * L) / 2], [0, 0, 0], 0.035, 3);
    // montants de pare-brise, traverse haute, pare-soleil, rétroviseur
    const xh = x + 0.5 * g,
      yh = y + 0.34 * g;
    for (const s of [-1, 1])
      P.tube(
        'interieur',
        [
          [xb + 0.52 * g, haut - 0.04, s * (L / 2 + 0.03)],
          [x + 0.84 * g, y + 0.07, s * (L / 2 - 0.02)],
          [xh, yh, s * (L / 2 - 0.1)],
        ],
        0.036,
        8,
        10,
      );
    P.boite('interieur', 0.24, 0.06, L - 0.14, [xh + 0.02, yh + 0.03, 0], [0, 0, 0.12], 0.028, 3);
    P.boite('noir', 0.035, 0.065, 0.23, [xh + 0.12, yh - 0.1, 0], [0, 0, 0.1], 0.02, 3);
    P.boite('chrome', 0.006, 0.05, 0.21, [xh + 0.099, yh - 0.101, 0], [0, 0, 0.1], 0, 1);
    ajoute(P);
    const vmax = Math.ceil((f.vmax || 200) / 20) * 20,
      dc = 0.1;
    cadran(xb - 0.07, haut - 0.045, z - dc, 0.066, 'v' + vmax, q => q.kmh / vmax);
    cadran(xb - 0.07, haut - 0.045, z + dc, 0.066, 'tours', q => q.regime);
    // volant : axe incliné vers le conducteur
    const V = new Piece(),
      r = 0.185 * (f.haut > 2.2 ? 1.25 : 1);
    V.pose('noirmat', new THREE.TorusGeometry(r, 0.0155, 10, 36), [0, 0, 0], [0, Math.PI / 2, 0]);
    V.boite('noir', 0.035, 0.085, 0.12, [0.012, 0, 0], [0, 0, 0], 0.017, 3);
    for (const a of [0, 1.92, -1.92])
      V.boite('noirmat', 0.016, r * 0.78, 0.03, [0.008, -Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55], [-a, 0, 0], 0.008, 2);
    V.boite('rouge', 0.006, 0.016, 0.016, [-0.008, 0.012, 0], [0, 0, 0], 0, 1);
    V.boite('jaune', 0.006, 0.016, 0.016, [-0.008, -0.012, 0], [0, 0, 0], 0, 1);
    ajoute(V, roue);
    inclinee.position.set(xb - 0.17 * g, haut - 0.14, z);
    inclinee.rotation.z = -0.42;
    inclinee.add(roue);
    G.add(inclinee);
  }

  function planche() {
    const helico = f.vol.type === 'helico',
      canadair = f.id === 'canadair',
      L = f.id === 'canadair' ? 2.0 : helico ? 1.0 : 1.12,
      P = new Piece(),
      xb = x + 0.78,
      haut = y - 0.27;
    P.boite('interieur', 0.42, 0.07, L, [xb + 0.16, haut, 0], [0, 0, -0.06], 0.033, 3);
    P.boite('noir', 0.12, 0.34, L * 0.98, [xb + 0.02, haut - 0.2, 0], [0, 0, 0.16], 0.03, 3);
    for (const s of [-1, 1])
      P.tube(
        helico ? 'noir' : 'blanc',
        [
          [xb + 0.5, haut - 0.02, s * L * 0.52],
          [xb + 0.12, y + 0.22, s * L * 0.5],
          [x - 0.1, y + 0.42, s * L * 0.4],
        ],
        0.022,
        8,
        10,
      );
    P.boite('blanc', 0.12, 0.05, L * 0.8, [x + 0.42, y + 0.36, 0], [0, 0, 0.2], 0.022, 2);
    if (f.id === 'canadair') P.boite('blanc', 0.04, 0.75, 0.05, [xb + 0.34, y + 0.06, 0], [0, 0, 0.35], 0.02, 2);
    // capot moteur devant le pare-brise, dessiné ici : le vrai fuselage est caché en vue cockpit
    if (!helico) {
      const e = canadair ? [3.1, 0.62, 1.15] : [1.7, 0.36, 0.5],
        demi = (rangs, t0, t1) => new THREE.SphereGeometry(1, 24, rangs, Math.PI / 2, Math.PI, t0, t1), // moitié avant seulement
        c = [xb + 0.34, haut - e[1] + 0.005, 0];
      P.pose(canadair ? 'jaune' : 'blanc', demi(16, 0, Math.PI * 0.6), c, [0, 0, 0], e);
      if (!canadair) P.boite('rouge', e[0] * 0.92, 0.004, 0.16, [c[0] + e[0] * 0.44, c[1] + e[1] * 0.93, 0], [0, 0, -0.16], 0.002, 1);
    }
    ajoute(P);
    const vmax = Math.ceil((f.vmax || 200) / 20) * 20,
      dc = 0.1;
    cadran(xb - 0.07, haut - 0.045, z - dc, 0.066, 'v' + vmax, q => q.kmh / vmax);
    cadran(xb - 0.07, haut - 0.045, z + dc, 0.066, 'tours', q => q.regime);
    // volant : axe incliné vers le conducteur
    const V = new Piece(),
      r = 0.185 * (f.haut > 2.2 ? 1.25 : 1);
    V.pose('noirmat', new THREE.TorusGeometry(r, 0.0155, 10, 36), [0, 0, 0], [0, Math.PI / 2, 0]);
    V.boite('noir', 0.035, 0.085, 0.12, [0.012, 0, 0], [0, 0, 0], 0.017, 3);
    for (const a of [0, 1.92, -1.92])
      V.boite('noirmat', 0.016, r * 0.78, 0.03, [0.008, -Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55], [-a, 0, 0], 0.008, 2);
    V.boite('rouge', 0.006, 0.016, 0.016, [-0.008, 0.012, 0], [0, 0, 0], 0, 1);
    V.boite('jaune', 0.006, 0.016, 0.016, [-0.008, -0.012, 0], [0, 0, 0], 0, 1);
    ajoute(V, roue);
    inclinee.position.set(xb - 0.17 * g, haut - 0.14, z);
    inclinee.rotation.z = -0.42;
    inclinee.add(roue);
    G.add(inclinee);
  }

  function planche() {
    const helico = f.vol.type === 'helico',
      canadair = f.id === 'canadair',
      L = f.id === 'canadair' ? 2.0 : helico ? 1.0 : 1.12,
      P = new Piece(),
      xb = x + 0.78,
      haut = y - 0.27;
    P.boite('interieur', 0.42, 0.07, L, [xb + 0.16, haut, 0], [0, 0, -0.06], 0.033, 3);
    P.boite('noir', 0.12, 0.34, L * 0.98, [xb + 0.02, haut - 0.2, 0], [0, 0, 0.16], 0.03, 3);
    for (const s of [-1, 1])
      P.tube(
        helico ? 'noir' : 'blanc',
        [
          [xb + 0.5, haut - 0.02, s * L * 0.52],
          [xb + 0.12, y + 0.22, s * L * 0.5],
          [x - 0.1, y + 0.42, s * L * 0.4],
        ],
        0.022,
        8,
        10,
      );
    P.boite('blanc', 0.12, 0.05, L * 0.8, [x + 0.42, y + 0.36, 0], [0, 0, 0.2], 0.022, 2);
    if (f.id === 'canadair') P.boite('blanc', 0.04, 0.75, 0.05, [xb + 0.34, y + 0.06, 0], [0, 0, 0.35], 0.02, 2);
    // capot moteur devant le pare-brise, dessiné ici : le vrai fuselage est caché en vue cockpit
    if (!helico) {
      const e = canadair ? [2.6, 0.55, 1.1] : [1.45, 0.42, 0.52];
      P.pose(canadair ? 'jaune' : 'blanc', new THREE.SphereGeometry(1, 28, 16), [xb + 0.45, haut - e[1] - 0.06, 0], [0, 0, 0], e);
      if (!canadair)
        P.pose(
          'rouge',
          new THREE.SphereGeometry(1, 28, 6, 0, 6.29, 0, 0.2),
          [xb + 0.45, haut - e[1] - 0.045, 0],
          [0, 0, 0],
          [e[0] * 3.4, e[1], e[2] * 0.7],
        );
    }
    ajoute(P);
    const vm = Math.ceil((f.vol.vmax * 3.6) / 100) * 100,
      r = 0.062,
      cy = haut - 0.125;
    cadran(xb - 0.075, cy, -0.24, r, 'v' + vm, q => q.kmh / vm);
    cadran(xb - 0.075, cy, -0.085, r, 'horizon', q => 0.5 + q.volant * 0.2);
    cadran(xb - 0.075, cy, 0.07, r, 'altitude', q => (q.altitude % 1000) / 1000 / 0.75);
    cadran(xb - 0.075, cy, 0.225, r, 'tours', q => q.regime);
    const V = new Piece();
    if (helico) {
      V.cylindre('noir', 0.013, 0.016, 0.42, [0, -0.2, 0], [0, 0, 0], 10);
      V.boite('noirmat', 0.035, 0.11, 0.035, [0, 0.03, 0], [0, 0, -0.15], 0.016, 3);
      inclinee.position.set(x + 0.52, y - 0.5, 0);
    } else {
      V.tube(
        'noirmat',
        [
          [0, 0.09, -0.15],
          [0, -0.02, -0.14],
          [0, -0.035, 0],
          [0, -0.02, 0.14],
          [0, 0.09, 0.15],
        ],
        0.015,
        8,
        18,
      );
      V.boite('noir', 0.03, 0.06, 0.08, [0.01, -0.03, 0], [0, 0, 0], 0.014, 2);
      inclinee.position.set(xb - 0.13, y - 0.44, 0);
    }
    ajoute(V, roue);
    inclinee.add(roue);
    G.add(inclinee);
  }

  function texture(nom) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const k = c.getContext('2d');
    k.fillStyle = '#0b0d11';
    k.beginPath();
    k.arc(128, 128, 127, 0, 7);
    k.fill();
    k.strokeStyle = '#8b929b';
    k.lineWidth = 7;
    k.beginPath();
    k.arc(128, 128, 122, 0, 7);
    k.stroke();
    k.fillStyle = k.strokeStyle = '#f2f5f8';
    k.textAlign = 'center';
    k.textBaseline = 'middle';
    k.font = '700 27px Arial, sans-serif';
    if (nom === 'horizon') {
      k.save();
      k.beginPath();
      k.arc(128, 128, 116, 0, 7);
      k.clip();
      k.fillStyle = '#4f9bd9';
      k.fillRect(0, 0, 256, 128);
      k.fillStyle = '#8a5f37';
      k.fillRect(0, 128, 256, 128);
      k.fillStyle = '#fff';
      k.fillRect(0, 125, 256, 6);
      k.restore();
    } else {
      const max = nom[0] === 'v' ? +nom.slice(1) : nom === 'altitude' ? 7.5 : 6,
        pas = nom[0] === 'v' ? (max > 260 ? 100 : max > 120 ? 40 : 20) : nom === 'altitude' ? 1.5 : 1;
      for (let i = 0; i * pas <= max; i++) {
        const a = -2.356 + ((i * pas) / max) * 4.712 - Math.PI / 2,
          co = Math.cos(a),
          si = Math.sin(a);
        k.lineWidth = 6;
        k.beginPath();
        k.moveTo(128 + 112 * co, 128 + 112 * si);
        k.lineTo(128 + 94 * co, 128 + 94 * si);
        k.stroke();
        k.fillText(nom === 'altitude' ? Math.round(i * 2) : i * pas, 128 + 72 * co, 128 + 72 * si);
      }
      k.fillStyle = '#9fb4c6';
      k.font = '600 21px Arial, sans-serif';
      k.fillText(nom[0] === 'v' ? 'km/h' : nom === 'altitude' ? 'x100 m' : 'x1000', 128, 186);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  let v0 = 0;
  const q = { kmh: 0, regime: 0, volant: 0, altitude: 0 };
  function maj(dt, kmh, regime, volant, altitude) {
    q.kmh += (kmh - q.kmh) * Math.min(1, dt * 8);
    q.regime += (regime - q.regime) * Math.min(1, dt * 8);
    q.altitude = altitude;
    q.volant = volant;
    v0 += (volant - v0) * Math.min(1, dt * 14);
    if (vol && f.vol.type === 'helico') {
      roue.rotation.x = -v0 * 0.12;
    } else roue.rotation.x = -v0;
    for (const { a, val } of aiguilles) a.rotation.x = -2.356 + borne(val(q), 0, 1) * 4.712;
  }
  return { groupe: G, maj };
}
