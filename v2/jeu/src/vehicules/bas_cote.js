// Ce que le générateur a dessiné au bord des routes (trottoirs, dalles, accotements) : le relief passe un peu dessous, la voiture du joueur doit rouler dessus.
// Un parking (decor_parkings.py) rejoint la chaussée en pente douce, jusqu'à 12 cm au-dessus du relief : même règle.
// À la construction d'un bloc on garde les triangles à peu près plats de la couche « trottoir », rangés par cases de 10 m. Sans rendu, partagé par le jeu et les essais.
const PAS = 10,
  MURET = 9, // style des murets et des talus maçonnés (routes_maille.py) : on n'y roule pas
  BORDURE = 0,
  PARKING = 192; // premier style des parkings dans la couche « chaussee »

// Le générateur pose le mobilier et les clôtures sur le relief, qui passe 27 cm environ sous le trottoir dessiné : sans ces deux règles, les gens assis avaient les pieds dans le béton.
/** Altitude du sol dessiné sous un objet posé en (x, y, z) : celle du trottoir s'il passe au-dessus du relief, z sinon. */
export const surTrottoir = (monde, x, y, z) => {
  const h = monde.basCote?.(x, y, z);
  return h > z ? h : z;
};
const HAUSSE = 0.4;
/** De combien monte une clôture ou un portail dont le trottoir voisin passe e mètres au-dessus de son pied. Jamais plus de 40 cm : au pied d'une rue plus haute, sa hauteur compte déjà ce que le mur retient
 *  (decor_soutenement.py). La hausse s'éteint entre 80 cm et un mètre, là où basCote ne voit plus rien : pas de marche d'un morceau à l'autre. */
export const hausse = e => (e > 0 ? Math.min(e, HAUSSE) * Math.min(1, Math.max(0, (1 - e) / 0.2)) : 0);

export function creeBasCote(monde) {
  const index = new WeakMap(); // bloc → { deb, liste, T }
  function* range(b) {
    const T = [],
      N = Math.ceil(monde.C / PAS),
      cases = [];
    let vus = 0;
    for (const m of b.groupe.children) {
      const chaussee = m.name === 'chaussee';
      if (m.name !== 'trottoir' && !chaussee) continue;
      const P = m.geometry.attributes.position?.array,
        S = m.geometry.attributes.sty?.array,
        { position: o, scale: e } = m;
      if (!P || !S) continue;
      for (let k = 0; k + 2 < S.length; k += 3) {
        if (++vus % 4000 === 0) yield;
        if (chaussee ? S[k] < PARKING : S[k] === MURET || S[k] === BORDURE) continue;
        const t = [];
        for (let i = k * 3; i < k * 3 + 9; i += 3) t.push(o.x + (P[i] / 65535) * e.x, -o.z - (P[i + 2] / 65535) * e.z, o.y + (P[i + 1] / 65535) * e.y); // x, y dans le bloc, altitude
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = t,
          nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax),
          nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay),
          ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
        if (Math.abs(nz) < 1e-4 || Math.abs(nz) < 0.7 * Math.hypot(nx, ny, nz)) continue;
        const n = T.length / 9,
          borne = v => Math.max(0, Math.min(N - 1, Math.floor(v / PAS)));
        T.push(...t);
        for (let i = borne(Math.min(ax, bx, cx)); i <= borne(Math.max(ax, bx, cx)); i++) for (let j = borne(Math.min(ay, by, cy)); j <= borne(Math.max(ay, by, cy)); j++) (cases[i * N + j] ||= []).push(n);
      }
    }
    if (!T.length) return;
    const deb = new Uint32Array(N * N + 1);
    for (let c = 0; c < N * N; c++) deb[c + 1] = deb[c] + (cases[c]?.length || 0);
    const liste = new Uint32Array(deb[N * N]);
    for (let c = 0; c < N * N; c++) if (cases[c]) liste.set(cases[c], deb[c]);
    index.set(b, { N, deb, liste, T: Float32Array.from(T) });
  }
  monde.surBloc?.(range);

  /** Hauteur dessinée en (x, y), la plus proche de z ; undefined s'il n'y a rien à moins d'un mètre. */
  return function basCote(x, y, z) {
    const b = monde.blocEn(x, y),
      I = b && index.get(b);
    if (!I) return undefined;
    const px = x - b.x0,
      py = y - b.y0,
      c = Math.floor(px / PAS) * I.N + Math.floor(py / PAS),
      T = I.T;
    let mieux,
      ecart = 1;
    for (let q = I.deb[c]; q < I.deb[c + 1]; q++) {
      const t = I.liste[q] * 9,
        ax = T[t],
        ay = T[t + 1],
        ux = T[t + 3] - ax,
        uy = T[t + 4] - ay,
        vx = T[t + 6] - ax,
        vy = T[t + 7] - ay,
        d = ux * vy - uy * vx,
        u = ((px - ax) * vy - (py - ay) * vx) / d,
        v = ((py - ay) * ux - (px - ax) * uy) / d;
      if (u < -0.001 || v < -0.001 || u + v > 1.001) continue;
      const h = T[t + 2] + u * (T[t + 5] - T[t + 2]) + v * (T[t + 8] - T[t + 2]);
      if (Math.abs(h - z) < ecart) {
        ecart = Math.abs(h - z);
        mieux = h;
      }
    }
    return mieux;
  };
}
