// La caméra haute de la Fusée ne traverse pas les ponts : node v2/essais/test_camera_rapide.mjs
// Route droite et plate, un passage souterrain au bout de 2 km, sans blocs ni rendu : tant que la voiture est dessous, la caméra doit être redescendue sous le plafond (4,4 m).
import * as THREE from '../jeu/node_modules/three/build/three.module.js';
import { DS } from '../jeu/src/conduite/fil.js';
import { majCameraRapide } from '../jeu/src/conduite/camera_rapide.js';

const n = Math.floor(4000 / DS),
  vide = () => new Float64Array(n),
  fil = { n, longueur: 4000, x: vide().map((_, i) => i * DS), y: vide(), z: vide(), cap: vide(), k: vide(), v: vide(), arcs: [0], rang: new Uint8Array(n) };
let rates = 0,
  essais = 0;
for (const long of [8, 12, 26, 60])
  for (const v of [15, 25, 45, 70, 95])
    for (const ips of [60, 20]) {
      const dessous = x => x >= 2000 && x <= 2000 + long,
        S = { x: 0, y: 0, z: 0, cap: 0, mode: 'voiture', v },
        P = { fil, s: 0, v, mixte: 1 },
        J = {
          joueur: S,
          auto: { actif: true, voiture: { P } },
          vue: { nom: 'poursuite' },
          camera: new THREE.PerspectiveCamera(),
          renderer: { domElement: { addEventListener() {} } },
          monde: {
            routeEn: (x, y, z, marge, veut) => (dessous(x) && veut({ niv: -1 }) ? {} : null),
            solEn: x => (dessous(x) ? 6 : 0),
            hauteurEn: (x, y, z) => (dessous(x) && z > 4 ? 6 : 0),
            versScene: (x, y, z, o) => o.set(x, z, -y),
          },
        };
      let pire = 0;
      for (let s = 0; s < 2600; s += v / ips) {
        S.x = P.s = s;
        J.camera.position.set(s - 8, 2.6, 0); // là où la laisse la vue de poursuite
        majCameraRapide(J, 1 / ips);
        if (dessous(s)) pire = Math.max(pire, J.camera.position.y);
      }
      essais++;
      if (pire > 4.2) {
        rates++;
        console.log(`RATÉ  passage de ${long} m à ${Math.round(v * 3.6)} km/h, ${ips} images par seconde : caméra à ${pire.toFixed(1)} m`);
      }
    }
console.log(rates ? `${rates} ratés sur ${essais}` : `Tout est bon : ${essais} passages, caméra toujours sous le plafond.`);
process.exit(rates ? 1 : 0);
