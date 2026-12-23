// Ce que l'enfant voit vraiment : sert à faire naître et disparaître voitures et piétons hors de sa vue, et à ne dessiner que le visible.
import * as THREE from 'three';
import { entreCamera } from '../vehicules/entre_camera.js';

const tour = a => Math.atan2(Math.sin(a), Math.cos(a));

export function creeVue(J) {
  const S = J.joueur,
    loin = J.qualite.tactile ? 340 : 440, // au-delà, une voiture ne fait plus que quelques points à l'écran
    pyramide = new THREE.Frustum(),
    m = new THREE.Matrix4(),
    boule = new THREE.Sphere(new THREE.Vector3(), 1),
    oeil = { x: 0, y: 0, z: 0, vrai: false };

  /** À appeler une fois par image, avant tout le reste. La caméra est celle de l'image précédente : une marge suffit. */
  function cadre() {
    const c = J.camera;
    oeil.vrai = false;
    if (!c || !J.monde.deScene) return;
    [oeil.x, oeil.y, oeil.z] = J.monde.deScene(c.position);
    // pendant les essais sans image, la caméra reste loin derrière : on se fie alors au cap de la voiture
    if (Math.hypot(oeil.x - S.x, oeil.y - S.y) > 200) return;
    c.updateMatrixWorld();
    pyramide.setFromProjectionMatrix(m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    oeil.vrai = true;
  }
  /** Dans l'image, à `r` mètres près ? */
  function dans(x, y, z, r) {
    if (!oeil.vrai) return Math.hypot(x - S.x, y - S.y) < 60 || Math.abs(tour(Math.atan2(y - S.y, x - S.x) - S.cap)) < 1.0;
    J.monde.versScene(x, y, z ?? S.z ?? 0, boule.center);
    boule.radius = r;
    return pyramide.intersectsSphere(boule);
  }
  /** Des maisons entre l'oeil et ce point : au moins huit mètres pleins sur le trajet. */
  function masque(x, y) {
    if (S.mode === 'avion') return false;
    const dx = x - S.x,
      dy = y - S.y,
      n = Math.floor(Math.hypot(dx, dy) / 4);
    let plein = 0;
    for (let i = 2; i < n - 1; i++) if (J.monde.obstacleEn(S.x + (dx * i) / n, S.y + (dy * i) / n) && ++plein >= 3) return true;
    return false;
  }
  return {
    loin,
    cadre,
    dans,
    /** Vrai si une apparition ou une disparition à cet endroit se verrait. */
    visible(x, y, z, portee = loin) {
      const d = oeil.vrai ? Math.hypot(x - oeil.x, y - oeil.y) : Math.hypot(x - S.x, y - S.y);
      return d < portee && dans(x, y, z, 7) && !masque(x, y);
    },
    /** Ce véhicule cache-t-il la voiture du joueur à la caméra ? */
    gene: (v, haut) => oeil.vrai && entreCamera(oeil, S, v, haut),
    /** Distance à l'oeil, en mètres. */
    distance: (x, y) => (oeil.vrai ? Math.hypot(x - oeil.x, y - oeil.y) : Math.hypot(x - S.x, y - S.y)),
  };
}
