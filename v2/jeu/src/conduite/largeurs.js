// Largeur vraie des chaussées. Le réseau (reseau.bin) ne connaît que la BD TOPO ; les blocs, eux, ont mesuré la place entre les murs avec le cadastre et
// resserré les autoroutes autour de leur séparateur. À l'arrivée de chaque bloc, le réseau prend ces mesures : trafic, piétons et pilote roulent
// alors dans les voies telles qu'elles sont dessinées.

/** Reporte sur les arêtes du réseau la largeur des routes d'un bloc. */
export function mesure(N, b) {
  const R = N.R;
  for (const r of b.meta?.routes || []) {
    if (!(r.l > 0) || !r.a) continue;
    const e = arete(N, r, b);
    if (e >= 0) R.larg[e] = Math.min(255, Math.round(r.l * 10));
  }
}
/** Rues en escalier : fermées aux voitures dans les deux sens, donc au pilote, au trafic et aux voitures garées. Renvoie vrai si une rue vient de fermer. */
export function fermeEscaliers(N, b) {
  const R = N.R;
  let ferme = false;
  for (const r of b.meta?.escaliers || []) {
    const e = r.a ? arete(N, r, b) : -1;
    if (e < 0 || !(R.ouvert[2 * e] || R.ouvert[2 * e + 1])) continue;
    R.ouvert[2 * e] = R.ouvert[2 * e + 1] = 0;
    R.drap[e] |= 20; // impasse et rue très raide : ni naissance de voiture, ni promenade
    R.cout[e] = 1e9;
    ferme = true;
  }
  return ferme;
}
/** L'arête qui relie les deux mêmes noeuds ; entre deux noeuds d'un rond-point il y en a deux, le milieu les départage. */
function arete(N, r, b) {
  const R = N.R,
    n = N.noeuds.trouve(r.a),
    m = N.noeuds.trouve(r.b);
  if (n === undefined || m === undefined) return -1;
  const k = Math.floor(r.p.length / 6) * 3,
    x = r.p[k] + b.x0,
    y = r.p[k + 1] + b.y0;
  let mieux = -1,
    d = 3;
  for (let i = R.S0[n]; i < R.S0[n + 1]; i++) {
    const e = R.S[i] >> 1;
    if (N.dernier(R.S[i]) !== m) continue;
    const p = N.projette(e, x, y);
    if (p && p.d < d) ((d = p.d), (mieux = e));
  }
  return mieux;
}
export function init(J) {
  const prend = b => {
    mesure(J.reseau, b);
    if (fermeEscaliers(J.reseau, b)) J.bus.emet('ruefermee', b); // le pilote refait son chemin s'il passait par là
  };
  J.monde.surBloc(b => void (J.reseau.pret && prend(b)));
  J.bus.ecoute('reseau', () => {
    for (const b of J.monde.blocs.values()) prend(b); // blocs arrivés avant la carte des routes
  });
}
