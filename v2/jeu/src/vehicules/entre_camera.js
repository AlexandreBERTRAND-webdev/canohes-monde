// Ce qui se trouve entre la caméra et la voiture du joueur, ou sur la caméra elle-même, n'est pas dessiné : camion arrêté derrière, camionnette garée au bord.
// Partagé par le trafic et les voitures garées. Sans rendu.

/** Hauteur des véhicules, en mètres ; 1,55 pour les autres. */
export const HAUTEUR = { camionnette: 2.4, bus: 3.2, camion: 3.6, pompiers: 3.3, tracteur: 2.8, moto: 1.7 };

/** Le véhicule v { x, y, z, cap, long, larg } de hauteur `haut` coupe-t-il la ligne qui va de l'oeil à l'arrière de la voiture S ? */
export function entreCamera(oeil, S, v, haut) {
  if (S.mode === 'avion' || v.z === undefined) return false;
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
}
