// Route sans trou ni marche : les tronçons ne se raccordent pas toujours à la même hauteur, et la voiture tombait dans le défaut.
// On lit le profil de la chaussée devant et derrière, on en retire les creux et les bosses de moins de six mètres, et on rend l'écart à ajouter sous les roues.
// Sans rendu, partagé par le jeu et les essais.
const ARRIERE = 8,
  AVANT = 10,
  N = ARRIERE + AVANT + 1, // un point par mètre
  DEMI = 3, // médiane sur 7 m
  PAS_LECTURE = 0.5; // mètres parcourus entre deux lectures
const borne = (v, a, b) => (v < a ? a : v > b ? b : v);

export function creeSolLisse(monde) {
  const brut = new Float64Array(N),
    net = new Float64Array(N),
    tri = [];
  let sLu = -1e9,
    valable = false,
    origine = 0;

  // Hauteur de la chaussée en un point, ou undefined hors de la route.
  const chaussee = (x, y, z) => (monde.routeEn(x, y, z, 0.2, r => r.n < 6) ? monde.hauteurEn(x, y, z) : undefined);

  function lit(e) {
    valable = false;
    origine = e.distance;
    let k = e.v > 1 ? borne(e.r / e.v, -0.12, 0.12) : 0;
    const ici = chaussee(e.x, e.y, e.z);
    if (ici === undefined) return;
    brut[ARRIERE] = ici;
    for (const sens of [1, -1]) {
      let x = e.x,
        y = e.y,
        cap = e.cap,
        z = ici;
      const n = sens > 0 ? AVANT : ARRIERE;
      let dedans = true;
      for (let i = 1; i <= n; i++) {
        cap += k * sens;
        x += Math.cos(cap) * sens;
        y += Math.sin(cap) * sens;
        const h = dedans ? chaussee(x, y, z) : undefined;
        if (h === undefined) dedans = false; // au-delà du bord, on prolonge la dernière hauteur connue
        else z = h;
        brut[ARRIERE + i * sens] = z;
      }
    }
    lisse();
    valable = true;
  }
  // Médiane (retire creux et bosses étroits, garde les pentes), puis moyenne courte (arrondit la marche qui reste).
  function lisse() {
    const med = i => {
      tri.length = 0;
      for (let j = i - DEMI; j <= i + DEMI; j++) tri.push(brut[borne(j, 0, N - 1)]);
      tri.sort((a, b) => a - b);
      return tri[DEMI];
    };
    for (let i = 0; i < N; i++) net[i] = med(i);
    for (let tour = 0; tour < 3; tour++) {
      let av = net[0];
      for (let i = 1; i < N - 1; i++) {
        const v = net[i];
        net[i] = (av + 2 * v + net[i + 1]) / 4;
        av = v;
      }
    }
  }
  const entre = (T, s) => {
    const u = borne(s + ARRIERE, 0, N - 1.001),
      i = Math.floor(u);
    return T[i] + (T[i + 1] - T[i]) * (u - i);
  };

  /** Prépare le profil autour de la voiture (relu tous les 50 cm parcourus). */
  function prepare(e, force) {
    if (!e.surRoute && !force) {
      valable = false;
      sLu = -1e9;
      return;
    }
    if (!force && e.distance - sLu < PAS_LECTURE) return;
    sLu = e.distance;
    lit(e);
  }
  /** Hauteur corrigée sous un essieu situé à `a` mètres devant le centre ; h : hauteur lue sous la roue. */
  function corrige(e, a, h) {
    if (!valable) return h;
    const s = a + (e.distance - origine) * (e.v < 0 ? -1 : 1),
      z = entre(net, s);
    // roue sur la chaussée (hauteur proche du profil lu) : on suit le profil lissé ; roue sur le bas-côté : on garde le vrai sol
    const ecart = h - entre(brut, s);
    if (Math.abs(ecart) < 0.45) return z + borne(ecart, -0.06, 0.06);
    return ecart < 0 ? Math.max(h, z - 0.4) : h; // route en remblai : tant que la voiture est sur la chaussée, une roue au bord ne tombe pas dans le vide
  }
  return { prepare, corrige };
}
