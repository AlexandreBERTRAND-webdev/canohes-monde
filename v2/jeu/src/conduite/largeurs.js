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
  J.monde.surBloc(b => void (J.reseau.pret && mesure(J.reseau, b)));
  J.bus.ecoute('reseau', () => {
    for (const b of J.monde.blocs.values()) mesure(J.reseau, b); // blocs arrivés avant la carte des routes
  });
}
