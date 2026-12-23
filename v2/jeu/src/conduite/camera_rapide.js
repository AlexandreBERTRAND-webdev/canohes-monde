// Caméra des longs trajets accélérés : elle monte et recule avec la vitesse, comme un petit drone au-dessus de la route.
// Elle ne vise pas la voiture : elle vole au-dessus de la chaussée déjà parcourue et regarde la chaussée à venir. L'image ne tourne donc
// que lentement, même dans les lacets, et rien ne passe entre elle et la voiture. Appelée après vehicules/camera.js (depuis hud.js),
// elle fond sa pose dans la vue de poursuite et s'efface dès qu'on ralentit, qu'on change de vue ou qu'on regarde ailleurs au doigt.
import * as THREE from 'three';
import { lit } from './fil.js';

const E = { part: 0, haut: 0, fusee: 0, z: null, zVise: null, touche: -1e9, sous: 0 },
  pose = new THREE.Vector3(),
  vise = new THREE.Vector3(),
  sens = new THREE.Quaternion(),
  repere = new THREE.Matrix4(),
  HAUT = new THREE.Vector3(0, 1, 0),
  q = {};
const borne = (v, a, b) => (v < a ? a : v > b ? b : v),
  douce = u => u * u * (3 - 2 * u),
  vers = (dt, k) => 1 - Math.exp(-k * dt);

let ecoute = false;
/** Le joueur regarde ailleurs au doigt ou à la souris : on lui laisse la vue de poursuite quelques secondes. */
function surveille(J) {
  ecoute = true;
  for (const n of ['pointerdown', 'pointermove'])
    J.renderer.domElement.addEventListener(n, e => {
      if (n === 'pointerdown' || e.buttons) E.touche = performance.now();
    });
}

/** Point du fil à l'abscisse s, prolongé tout droit avant le départ. */
function point(F, s) {
  lit(F, s, q);
  if (s < 0) {
    q.x += Math.cos(q.cap) * s;
    q.y += Math.sin(q.cap) * s;
  }
  return q;
}

export function majCameraRapide(J, dt) {
  if (!ecoute) surveille(J);
  const S = J.joueur,
    A = J.auto,
    P = A.actif && A.voiture?.P,
    F = P && P.fil,
    M = J.monde;
  // sous terre maintenant, dans moins d'une seconde, ou encore là où elle vole : elle redescend derrière la voiture au lieu de traverser le talus ou le pont
  const couvert = u => {
    const c = point(F, P.s + u);
    return !!M.routeEn(c.x, c.y, S.z, 0.3, r => r.niv < 0);
  };
  const libre = performance.now() - E.touche > 2500,
    tunnel = S.z < M.solEn(S.x, S.y) - 2.2 || (F && (couvert(0) || couvert(P.v * 0.5) || couvert(P.v * 1.2) || couvert(-10)));
  // un passage de 12 m est franchi en un clin d'œil : une fois vu, elle reste basse le temps d'y arriver, sinon elle remonterait entre deux coups d'œil
  E.sous = tunnel ? 1 : E.sous - dt;
  const utile = F && S.mode === 'voiture' && J.vue?.nom === 'poursuite' && libre && E.sous <= 0;
  const but = utile ? douce(P.mixte) * douce(borne((P.v - 9) / 16, 0, 1)) : 0;
  E.part += borne(but - E.part, -dt / 0.8, dt / 1.6);
  if (E.part <= 0.001 || !F) {
    E.part = 0;
    E.z = E.zVise = null;
    E.haut = E.fusee = 0;
    return;
  }
  E.haut += (douce(borne((P.v - 10) / 75, 0, 1)) - E.haut) * vers(dt, 0.9);
  E.fusee += (douce(borne((P.v - 60) / 75, 0, 1)) - E.fusee) * vers(dt, 0.7);
  const recul = 11 + 21 * E.haut + 5 * E.fusee, // en Fusée, la voiture s'éloigne un peu : on sent qu'elle file
    dessus = 3.8 + 10.5 * E.haut + 3.5 * E.fusee,
    loin = 24 + borne(P.v * 0.8, 0, 95) + 30 * E.fusee;
  // au-dessus de la route parcourue
  let c = point(F, P.s - recul);
  const x = c.x,
    y = c.y,
    sol = Math.max(M.hauteurEn(x, y, S.z), S.z - 9);
  c = point(F, P.s + loin);
  const solVise = M.hauteurEn(c.x, c.y, S.z);
  if (E.z === null) {
    E.z = sol;
    E.zVise = solVise;
  }
  E.z += (sol - E.z) * vers(dt, 3.5);
  E.zVise += (borne(solVise, S.z - 25, S.z + 25) - E.zVise) * vers(dt, 2);
  M.versScene(x, y, Math.max(E.z, sol - dessus * 0.4) + dessus, pose);
  M.versScene(c.x, c.y, E.zVise + 1, vise);
  sens.setFromRotationMatrix(repere.lookAt(pose, vise, HAUT));
  const w = douce(E.part);
  J.camera.position.lerp(pose, w);
  J.camera.quaternion.slerp(sens, w);
}
