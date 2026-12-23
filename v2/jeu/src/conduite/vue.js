// Ce que l'enfant voit vraiment : sert à faire naître et disparaître voitures et piétons hors de sa vue, et à ne dessiner que le visible.
import * as THREE from 'three';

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
    /** Un véhicule de hauteur `haut` se trouve-t-il entre l'oeil et la voiture du joueur, ou sur l'oeil lui-même ? (un camion arrêté juste derrière nous) */
    gene(v, haut) {
      if (!oeil.vrai || S.mode === 'avion' || v.z === undefined) return false;
      const dx = S.x - oeil.x,
        dy = S.y - oeil.y,
        L = Math.hypot(dx, dy);
      if (L > 30 || Math.hypot(v.x - oeil.x, v.y - oeil.y) > L + v.long) return false;
      const c = Math.cos(v.cap),
        s = Math.sin(v.cap),
        fin = Math.max(0, L - 2.6), // l'arrière de la voiture du joueur
        n = Math.ceil(fin / 0.7);
      for (let i = 0; i <= n; i++) {
        const u = (i / Math.max(1, n)) * (fin / Math.max(0.1, L)),
          x = oeil.x + dx * u - v.x,
          y = oeil.y + dy * u - v.y,
          z = oeil.z + ((S.z ?? 0) + 0.7 - oeil.z) * u;
        if (Math.abs(x * c + y * s) < v.long / 2 + 0.5 && Math.abs(y * c - x * s) < v.larg / 2 + 0.35 && z < v.z + haut + 0.35 && z > v.z - 0.5) return true;
      }
      return false;
    },
    /** Distance à l'oeil, en mètres. */
    distance: (x, y) => (oeil.vrai ? Math.hypot(x - oeil.x, y - oeil.y) : Math.hypot(x - S.x, y - S.y)),
  };
}
