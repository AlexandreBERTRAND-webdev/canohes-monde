// Quelques piétons sur les trottoirs des rues, autour du joueur. Ils marchent, traversent aux carrefours, s'arrêtent un instant,
// et s'écartent d'un pas vif si une voiture arrive : on ne peut pas les heurter.
import * as THREE from 'three';
import { construitFil, lit, projetteFil } from './fil.js';
import { creeLot } from './silhouettes.js';

const HAUTS = [0xa8322a, 0x2f6f8f, 0xd9a93a, 0x4f7a52, 0xd8d2c4, 0x66527f, 0xc26a4e, 0x2c3a4b, 0x8f9aa3, 0x1f2326, 0xb98aa0],
  BAS = [0x26344d, 0x3c3f44, 0x857658, 0x1c2428, 0x55636f, 0x4a3b30],
  JUPES = [0x7b2d3b, 0x2e4a62, 0x3f3a36, 0xb48a5a, 0x5d6b4a],
  CHEVEUX = [0x1a1310, 0x2e1f16, 0x4a2f1c, 0x7a5a34, 0x9a9894, 0x120e0c];
const BORDURE = 0.14; // hauteur d'un trottoir (H_TROTTOIR du domaine Routes)
const couleur = (L, hasard) => new THREE.Color(L[Math.floor(hasard() * L.length)]);

export function creePietons(J, hasard, vue, traversees) {
  const q = J.qualite,
    places = [0, 8, 16, 28][q.niveau],
    L = [],
    N = J.reseau,
    R = N.R,
    S = J.joueur,
    r = {};
  let prochain = 0;
  const lots = places ? [creeLot(false, places, q.ombres), creeLot(true, places, q.ombres)] : [];
  for (const l of lots) J.scene.add(l.maille);

  // ── naissance : une rue de ville ou de village, sur un trottoir, pas sous les yeux du joueur ──
  const rue = e => R.drap[e] & 1 && R.lim[e] <= 50 && R.nat[e] === 0 && R.larg[e] >= 40 && R.imp[e] >= 3 && R.imp[e] <= 5 && R.L[e] > 25;
  function balade(p, sens, cote = hasard() < 0.5 ? 1 : -1) {
    let arc = 2 * p.e + sens,
      l = R.L[p.e];
    const arcs = [arc];
    while (l < 220 && arcs.length < 12) {
      const n = N.dernier(arc),
        t = [];
      for (let u = R.S0[n]; u < R.S0[n + 1]; u++) if (R.S[u] !== (arc ^ 1) && rue(R.S[u] >> 1)) t.push(R.S[u]);
      if (!t.length) break;
      arc = t[Math.floor(hasard() * t.length)];
      arcs.push(arc);
      l += R.L[arc >> 1];
    }
    const F = construitFil(R, arcs, {
      s0: sens ? R.L[p.e] : 0,
      s1: arc & 1 ? 0 : R.L[arc >> 1],
      gare: false,
      voie: (Q, c) => ({ dec: cote * (Q.larg[c >> 1] / 20 + 0.75), file: 1 }),
    });
    if (F) F.cote = cote;
    return F;
  }
  function personne() {
    const enfant = hasard() < 0.18,
      jupe = hasard() < 0.3;
    return {
      jupe,
      v: 1.0 + hasard() * 0.5,
      phase: hasard() * 6.28,
      ampleur: 1,
      peau: hasard() < 0.75 ? hasard() * 0.22 : 0.4 + hasard() * 0.6,
      carrure: 0.92 + hasard() * 0.24,
      taille: enfant ? 0.62 + hasard() * 0.16 : 0.93 + hasard() * 0.14,
      haut: couleur(HAUTS, hasard),
      bas: couleur(jupe ? JUPES : BAS, hasard),
      cheveux: couleur(CHEVEUX, hasard),
      pause: 0,
      repos: 8 + hasard() * 40,
      saut: 0,
      dep: 0,
      dehors: false,
      z: undefined,
    };
  }
  /** Hors de l'image, ou assez loin pour qu'on ne le voie pas surgir. */
  const discret = (x, y) => Math.hypot(x - S.x, y - S.y) > 22 && !vue.visible(x, y, S.z, 110);
  function attendAuPassage() {
    const p = traversees.trouve(35, 170);
    if (!p || !discret(p.x, p.y)) return false;
    const b = J.monde.blocEn(p.x, p.y);
    if (!b || !b.pret) return false;
    const o = { F: null, s: 0, x: p.x, y: p.y, cap: 0, ...personne() };
    traversees.poste(o, p);
    L.push(o);
    return true;
  }
  /** La traversée finie, il continue sur le trottoir d'en face. */
  function repart(o, T) {
    const sens = hasard() < 0.5 ? 0 : 1,
      gauche = T.nx * -Math.sin(T.cap) + T.ny * Math.cos(T.cap) > 0, // côté d'arrivée, vu dans le sens du tracé
      F = balade({ e: T.e }, sens, gauche === !sens ? -1 : 1);
    if (!F) return false;
    const q = projetteFil(F, o.x, o.y, sens ? R.L[T.e] - T.s : T.s, 30);
    if (q.d > 6 || q.s > F.longueur - 4) return false;
    Object.assign(o, { F, s: Math.max(0, q.s), dep: q.lateral });
    return true;
  }
  function nait() {
    if (L.filter(o => o.trav).length < 3 && hasard() < 0.4 && attendAuPassage()) return;
    for (let k = 0; k < 6; k++) {
      const a = hasard() * 6.283,
        d = 30 + hasard() * 110,
        p = N.plusProche(S.x + Math.cos(a) * d, S.y + Math.sin(a) * d, { rayon: 40, filtre: rue }),
        b = p && J.monde.blocEn(p.x, p.y);
      if (!b || !b.pret) continue;
      const sens = hasard() < 0.5 ? 0 : 1,
        F = balade(p, sens);
      if (!F || F.longueur < 20) continue;
      const s = Math.min(F.longueur - 5, sens ? R.L[p.e] - p.s : p.s),
        u = lit(F, s, {});
      if (!discret(u.x, u.y) || J.monde.obstacleEn(u.x, u.y)) continue;
      L.push({ F, s, x: u.x, y: u.y, cap: u.cap, ...personne() });
      return;
    }
  }

  /** Une voiture garée sur le trottoir, un poteau, un mur juste devant : il passe au ras de la chaussée, sans gêner les voitures (elles attendent qui marche dessus), et remonte derrière. */
  const ici = {};
  function gene(o) {
    for (const d of [-2, 0, 1.2, 2.4]) {
      lit(o.F, o.s + d, ici);
      if (J.monde.obstacleEn(ici.x, ici.y, o.z)) return true;
    }
    return false;
  }

  // ── un pas : marche, petite pause, ou bond de côté devant une voiture ──
  function menace(o) {
    if (S.mode !== 'voiture' || Math.abs(S.v) < 1.5) return 0;
    const dx = o.x - S.x,
      dy = o.y - S.y,
      av = dx * Math.cos(S.cap) + dy * Math.sin(S.cap),
      la = -dx * Math.sin(S.cap) + dy * Math.cos(S.cap);
    return av > -2 && av < 5 + Math.abs(S.v) * 0.7 && Math.abs(la) < 1.8 ? Math.sign(la) || 1 : 0;
  }
  function traverse(o, dt, t) {
    const T = o.trav,
      v = traversees.maj(o, dt, t, menace(o) !== 0);
    o.ampleur += (Math.min(1.35, v / 1.25) - o.ampleur) * Math.min(1, dt * 6);
    o.phase += ((v * 4.4) / o.taille) * dt;
    const z = J.monde.hauteurEn(o.x, o.y, o.z) + (o.dehors ? 0 : BORDURE);
    o.z = o.z === undefined ? z : o.z + (z - o.z) * Math.min(1, dt * 8);
    return o.trav || repart(o, T);
  }
  function marche(o, dt) {
    const cote = menace(o);
    lit(o.F, o.s, r);
    if (cote) {
      const nx = -Math.sin(S.cap) * cote,
        ny = Math.cos(S.cap) * cote;
      o.dep += Math.sign(-nx * Math.sin(r.cap) + ny * Math.cos(r.cap) || 1) * 4.5 * dt;
      o.saut = 1;
    } else {
      o.saut = Math.max(0, o.saut - dt * 1.5);
      if (gene(o)) o.dep += Math.max(-1.3 * dt, Math.min(1.3 * dt, 0.78 * o.F.cote - o.dep));
      else o.dep *= Math.exp(-dt * 0.8);
      o.repos -= dt;
      if (o.repos < 0 && !o.dehors) ((o.pause = 2 + hasard() * 5), (o.repos = 25 + hasard() * 40));
      o.pause = Math.max(0, o.pause - dt);
    }
    const v = cote ? 3.2 : o.pause ? 0 : o.v;
    if (!cote) o.s += v * dt;
    o.ampleur += (Math.min(1.35, v / 1.25) - o.ampleur) * Math.min(1, dt * 6);
    o.phase += ((v * 4.4) / o.taille) * dt;
    o.x = r.x - Math.sin(r.cap) * o.dep;
    o.y = r.y + Math.cos(r.cap) * o.dep;
    o.cap = r.cap;
    // sur la chaussée ou sur le trottoir ?
    const p = N.projette(r.arc >> 1, o.x, o.y);
    o.dehors = !!p && p.d < R.larg[r.arc >> 1] / 20 - 0.1;
    const z = pied(o);
    o.z = o.z === undefined ? z : o.z + (z - o.z) * Math.min(1, dt * 8);
  }

  // Hauteur sous les pieds. Le relief passe sous la voirie dessinée : à côté de la chaussée, on part du bord de la route,
  // ou du trottoir, de l'accotement ou du parking réellement dessiné là (vehicules/bas_cote.js).
  function pied(o) {
    const M = J.monde,
      z = M.hauteurEn(o.x, o.y, o.z);
    if (o.dehors) return z;
    const r = M.routeEn(o.x, o.y, o.z ?? z, 2.5, q => q.n < 5);
    if (!r || r.d < r.r.l / 2 || Math.abs(r.z - z) > 0.7) return z;
    return Math.max(z, M.basCote?.(o.x, o.y, r.z) ?? r.z);
  }

  const m = new THREE.Matrix4(),
    tourne = new THREE.Quaternion(),
    vertical = new THREE.Vector3(0, 1, 0),
    p = new THREE.Vector3(),
    ech = new THREE.Vector3();
  function dessine() {
    const n = [0, 0];
    for (const o of L) {
      if (!vue.dans(o.x, o.y, o.z, 4)) continue; // quelques milliers de triangles de près, version allégée au loin : seulement ceux qu'on voit (4 m de marge pour les ombres)
      const k = o.jupe ? 1 : 0;
      J.monde.versScene(o.x, o.y, o.z + Math.abs(Math.cos(o.phase)) * 0.025 * o.ampleur, p);
      m.compose(p, tourne.setFromAxisAngle(vertical, o.cap), ech.setScalar(o.taille));
      lots[k].pose(n[k]++, m, o);
    }
    lots.forEach((l, k) => l.fin(n[k]));
  }
  return {
    liste: L,
    vide() {
      for (const o of L) if (o.trav) traversees.fini(o.trav);
      L.length = 0;
    },
    maj(dt, t) {
      if (!places) return;
      const but = J.options.trafic === false || S.v > 45 || ((S.mode === 'avion' || S.mode === 'exploration') && S.hauteurSol > 120) ? 0 : places;
      for (let i = L.length - 1; i >= 0; i--) {
        const o = L[i];
        if (!but || (o.F && o.s > o.F.longueur - 2) || Math.hypot(o.x - S.x, o.y - S.y) > 190) {
          if (o.trav) traversees.fini(o.trav);
          L.splice(i, 1);
        } else if (o.trav) {
          if (!traverse(o, dt, t)) L.splice(i, 1);
        } else marche(o, dt);
      }
      if (t > prochain && L.length < but) {
        prochain = t + 160;
        nait();
      }
      dessine();
    },
  };
}
