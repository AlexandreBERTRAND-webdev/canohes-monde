// Peut-on décoller d'ici ? Sinon, d'où l'avion part-il en l'air ? Sans rendu, partagé par le jeu et les essais.
const FERME = { 4: 1, 5: 1, 6: 1 }; // verger et forêts : les arbres bordent la route

/** Vrai s'il y a devant (x, y, cap) une bande dégagée : 25 m sur 300 m pour un avion, 14 m sur 20 m pour un hélicoptère. */
export function couloirLibre(monde, x, y, cap, type = 'avion') {
  const helico = type === 'helico',
    demi = helico ? 7 : 12.5,
    long = helico ? 20 : 300,
    c = Math.cos(cap),
    s = Math.sin(cap);
  let avant = monde.solEn(x, y);
  for (let d = helico ? -8 : 0; d <= long; d += 5) {
    const px = x + c * d,
      py = y + s * d;
    if (!monde.blocEn(px, py)) return false; // on ne sait pas ce qu'il y a là-bas
    const z = monde.solEn(px, py);
    if (!helico && Math.abs(z - avant) > 0.6) return false; // plus de 12 % : talus ou virage dans la pente
    avant = z;
    for (let b = -demi; b <= demi + 0.01; b += demi / 5) {
      const qx = px - s * b,
        qy = py + c * b;
      if (monde.obstacleEn(qx, qy) || FERME[monde.natureEn(qx, qy)]) return false;
      if (monde.solEn(qx, qy) > z + 2.5) return false; // l'aile toucherait le talus
    }
  }
  return true;
}

/** Position de départ en vol : 80 m au-dessus des toits et du relief proche, à la vitesse de croisière, vers le côté le plus dégagé. */
export function enVol(monde, x, y, cap, loin) {
  const sol = (px, py) => {
    const b = monde.blocEn(px, py),
      l = b ? undefined : loin?.(px, py),
      z = b ? monde.solEn(px, py) : (l ?? monde.solEn(px, py));
    return Math.max(0, z) + (b && monde.obstacleEn(px, py) ? 16 : 0);
  };
  let toits = sol(x, y);
  for (let r = 15; r <= 240; r += 25) for (let k = 0; k < 12; k++) toits = Math.max(toits, sol(x + r * Math.cos(k * 0.5236), y + r * Math.sin(k * 0.5236)));
  const z = toits + 80;
  let mieux = cap,
    note = Infinity;
  for (const a of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
    let gene = 0;
    for (let d = 150; d <= 3000; d += 150) gene = Math.max(gene, sol(x + d * Math.cos(cap + a), y + d * Math.sin(cap + a)) + 60 - z - d * 0.09); // ce qui dépasse d'une montée tranquille
    const n = Math.max(0, gene) + Math.abs(a) * 12;
    if (n < note) {
      note = n;
      mieux = cap + a;
    }
  }
  return { x, y, cap: mieux, z };
}
