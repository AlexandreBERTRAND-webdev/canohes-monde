// Quelques piétons sur les trottoirs des rues, autour du joueur. Ils marchent, traversent aux carrefours et s'écartent d'un bond si une voiture arrive.
import * as THREE from 'three';
import { construitFil, lit, DS } from './fil.js';
import { matiere, pieton } from './formes.js';
const HAUTS = [0xc0392b, 0x2e86ab, 0xf2c14e, 0x5b8c5a, 0xe8e4da, 0x7d5ba6, 0xe07a5f, 0x34495e],
  BAS = [0x2b3a55, 0x4b4b4b, 0x8a7a5c, 0x1f2a30, 0x5d6d7e];

export function creePietons(J, hasard) {
  const q = J.qualite,
    places = [0, 8, 16, 26][q.niveau],
    L = [],
    N = J.reseau,
    R = N.R;
  let prochain = 0;
  const r = {},
    S = J.joueur;
  const { corps, jambe } = pieton(),
    oC = new THREE.InstancedMesh(corps, matiere(), Math.max(1, places)),
    oJ = new THREE.InstancedMesh(jambe, matiere(), Math.max(1, 2 * places));
  for (const [o, n] of [
    [oC, places],
    [oJ, 2 * places],
  ]) {
    o.frustumCulled = false;
    o.castShadow = q.ombres;
    o.count = 0;
    o.visible = false;
    o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3).fill(1), 3);
    J.scene.add(o);
  }
  const rue = e => R.drap[e] & 1 && R.lim[e] <= 50 && R.nat[e] === 0 && R.larg[e] >= 40 && R.imp[e] >= 3 && R.imp[e] <= 5 && R.L[e] > 25;
  function nait() {
    for (let k = 0; k < 6; k++) {
      const a = hasard() * 6.283,
        d = 30 + hasard() * 110,
        x = S.x + Math.cos(a) * d,
        y = S.y + Math.sin(a) * d,
        p = N.plusProche(x, y, { rayon: 40, filtre: rue });
      if (!p) continue;
      const b = J.monde.blocEn(p.x, p.y);
      if (!b || !b.pret) continue;
      const cote = hasard() < 0.5 ? 1 : -1,
        sens = hasard() < 0.5 ? 0 : 1;
      let arc = 2 * p.e + sens;
      const arcs = [arc];
      let l = R.L[p.e];
      while (l < 220 && arcs.length < 12) {
        const n = N.dernier(arc),
          t = [];
        for (let u = R.S0[n]; u < R.S0[n + 1]; u++) {
          const s = R.S[u];
          if (s !== (arc ^ 1) && rue(s >> 1)) t.push(s);
        }
        if (!t.length) break;
        arc = t[Math.floor(hasard() * t.length)];
        arcs.push(arc);
        l += R.L[arc >> 1];
      }
      const fin = arcs[arcs.length - 1],
        F = construitFil(R, arcs, {
          s0: sens ? R.L[p.e] : 0,
          s1: fin & 1 ? 0 : R.L[fin >> 1],
          gare: false,
          voie: (Q, c) => ({ dec: cote * (Q.larg[c >> 1] / 20 + 0.75), file: 1 }),
        });
      if (!F || F.longueur < 20) continue;
      const s = Math.min(F.longueur - 5, sens ? R.L[p.e] - p.s : p.s),
        u = lit(F, s, {});
      if (Math.hypot(u.x - S.x, u.y - S.y) < 22 || J.monde.obstacleEn(u.x, u.y)) continue;
      L.push({
        F,
        s,
        v: 1.0 + hasard() * 0.5,
        x: u.x,
        y: u.y,
        z: undefined,
        cap: u.cap,
        t: hasard() * 9,
        saut: 0,
        dep: 0,
        dehors: false,
        haut: HAUTS[Math.floor(hasard() * HAUTS.length)],
        bas: BAS[Math.floor(hasard() * BAS.length)],
        taille: 0.78 + hasard() * 0.3,
      });
      return;
    }
  }
  const m = new THREE.Matrix4(),
    mj = new THREE.Matrix4(),
    e = new THREE.Euler(0, 0, 0, 'YZX'),
    qt = new THREE.Quaternion(),
    p = new THREE.Vector3(),
    t3 = new THREE.Vector3(),
    c = new THREE.Color();
  return {
    liste: L,
    vide() {
      L.length = 0;
    },
    maj(dt, t) {
      if (!places) return;
      const but = J.options.trafic === false || S.v > 45 || (S.mode === 'avion' && S.hauteurSol > 120) ? 0 : places;
      for (let i = L.length - 1; i >= 0; i--) {
        const o = L[i],
          d = Math.hypot(o.x - S.x, o.y - S.y);
        if (d > 190 || o.s > o.F.longueur - 2 || !but) {
          L.splice(i, 1);
          continue;
        }
        const dx = o.x - S.x,
          dy = o.y - S.y,
          av = dx * Math.cos(S.cap) + dy * Math.sin(S.cap),
          la = -dx * Math.sin(S.cap) + dy * Math.cos(S.cap),
          danger = S.mode === 'voiture' && Math.abs(S.v) > 1.5 && av > -2 && av < 5 + Math.abs(S.v) * 0.7 && Math.abs(la) < 1.8;
        lit(o.F, o.s, r);
        if (danger) {
          o.saut = 1;
          const s = Math.sign(la) || 1,
            vers = -Math.sin(S.cap) * s * -Math.sin(r.cap) + Math.cos(S.cap) * s * Math.cos(r.cap);
          o.dep += Math.sign(vers || 1) * 4.5 * dt;
        } else {
          o.saut = Math.max(0, o.saut - dt * 1.5);
          o.dep *= Math.exp(-dt * 0.5);
          o.s += o.v * dt;
          o.t += dt;
        }
        o.x = r.x - Math.sin(r.cap) * o.dep;
        o.y = r.y + Math.cos(r.cap) * o.dep;
        o.cap = r.cap;
        const w = R.larg[r.arc >> 1] / 20,
          pr = N.projette(r.arc >> 1, o.x, o.y);
        o.dehors = pr && pr.d < w - 0.1;
        const z = J.monde.hauteurEn(o.x, o.y, o.z) + (o.dehors ? 0 : 0.1);
        o.z = o.z === undefined ? z : o.z + (z - o.z) * Math.min(1, dt * 8);
      }
      if (t > prochain && L.length < but) {
        prochain = t + 160;
        nait();
      }
      L.forEach((o, i) => {
        const pas = o.t * 5.4 * (o.v / 1.2),
          h = o.taille,
          bond = o.saut > 0.5 ? Math.sin((1 - o.saut) * 2 * Math.PI) * 0.3 : 0;
        J.monde.versScene(o.x, o.y, o.z + bond + Math.abs(Math.cos(pas)) * 0.03, p);
        e.set(0, o.cap, 0);
        qt.setFromEuler(e);
        t3.setScalar(h);
        m.compose(p, qt, t3);
        oC.setMatrixAt(i, m);
        oC.setColorAt(i, c.set(o.haut));
        for (const s of [0, 1]) {
          const a = Math.sin(pas + s * Math.PI) * 0.5;
          mj.makeRotationZ(a);
          mj.setPosition(0, 0.86, s ? 0.09 : -0.09);
          mj.premultiply(m);
          oJ.setMatrixAt(2 * i + s, mj);
          oJ.setColorAt(2 * i + s, c.set(o.bas));
        }
      });
      oC.count = L.length;
      oJ.count = 2 * L.length;
      oC.visible = oJ.visible = L.length > 0;
      if (L.length)
        for (const o of [oC, oJ]) {
          o.instanceMatrix.needsUpdate = true;
          o.instanceColor.needsUpdate = true;
        }
    },
  };
}
