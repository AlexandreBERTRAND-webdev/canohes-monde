// Étapes parlées d'un itinéraire : « Au rond-point, prends la 2e sortie, direction Thuir ».
// Une étape : { type, icone, texte, s (distance depuis le départ, en m), x, y, sortie?, direction?, route? }
const PI2 = 2 * Math.PI,
  ecart = (a, b) => {
    let d = (b - a) % PI2;
    if (d > Math.PI) d -= PI2;
    else if (d < -Math.PI) d += PI2;
    return d;
  };
const RANG = ['', 'première', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième', 'septième', 'huitième'];

// Villes traversées ou frôlées par l'itinéraire, dans l'ordre : [{ nom, s, grande }]
function villesDuTrajet(R, it) {
  const res = [],
    P = it.points;
  let s = 0;
  const T = [];
  for (let i = 0; i < P.length; i++) {
    if (i) s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    if (!T.length || s - T[T.length - 1][2] > 120) T.push([P[i][0], P[i][1], s]);
  }
  for (const [nom, x, y, grande] of R.villes) {
    let best = 1100,
      u = 0;
    for (const [a, b, c] of T) {
      const d = Math.hypot(a - x, b - y);
      if (d < best) {
        best = d;
        u = c;
      }
    }
    if (best < 1100) res.push({ nom, s: u, grande });
  }
  return res.sort((a, b) => a.s - b.s);
}

export function etapes(R, it, destination) {
  const { arcs } = it,
    res = [],
    n = arcs.length,
    V = villesDuTrajet(R, it),
    fin = it.longueur;
  const S = new Float64Array(n + 1);
  for (let k = 0; k < n; k++) {
    const e = arcs[k] >> 1,
      av = !(arcs[k] & 1),
      l = R.L[e];
    S[k + 1] = S[k] + Math.max(0, l - (k === 0 ? (av ? it.s0 : l - it.s0) : 0) - (k === n - 1 ? (av ? l - it.s1 : it.s1) : 0));
  }
  const noeud = k => (arcs[k] & 1 ? R.A[arcs[k] >> 1] : R.B[arcs[k] >> 1]),
    nat = k => R.nat[arcs[k] >> 1],
    num = k => R.nums[R.num[arcs[k] >> 1]],
    nom = k => R.noms[R.nom[arcs[k] >> 1]];
  // comme sur les vrais panneaux : la grande ville suivante sur un grand axe, le prochain village sur une petite route
  const court = nom => nom.replace('-Odeillo-Via', '').replace('-Palalda', '').replace('-la-Preste', '');
  const vers = (s, k = n - 1) => {
    const devant = V.filter(q => q.s > s + 900 && q.s < s + 45000),
      g = devant.find(q => q.grande),
      p = devant[0],
      v = p && ((R.imp[arcs[k] >> 1] >= 4 && p.s < s + 9000) || !g) ? p : g;
    return v ? court(v.nom) : fin - s < 25000 && destination ? destination : '';
  };
  const met = (k, type, texte, plus = {}) => {
    const s = S[k],
      d = plus.direction ?? vers(s, k),
      N = noeud(k - 1);
    if (d) texte += ', direction ' + d;
    res.push({ type, icone: type, texte, s, x: R.X[N], y: R.Y[N], direction: d, ...plus });
  };
  const surRoute = k => (num(k) ? ' sur la ' + num(k).replace(/^A/, 'A') : nom(k) ? ', ' + nom(k) : '');
  // sorties possibles d'un noeud, hors arc d'où l'on vient
  const sorties = (N, sauf) => {
    const t = [];
    for (let q = R.S0[N]; q < R.S0[N + 1]; q++) {
      const a = R.S[q];
      if (R.ouvert[a] && a !== (sauf ^ 1)) t.push(a);
    }
    return t;
  };

  for (let k = 1; k < n; k++) {
    if (nat(k) === 4 && nat(k - 1) !== 4) {
      // entrée de rond-point : on compte les sorties
      let j = k,
        compte = 0;
      while (j < n && nat(j) === 4) {
        if (sorties(noeud(j), arcs[j]).some(a => R.nat[a >> 1] !== 4)) compte++;
        j++;
      }
      if (j >= n) continue;
      const r = Math.max(1, compte),
        tourne = ecart(R.capF[arcs[k - 1]], R.capD[arcs[j]]);
      met(k, 'rondpoint', `Au rond-point, prends la ${RANG[r] || r + 'e'} sortie`, {
        sortie: r,
        angle: tourne,
        route: num(j),
        direction: vers(S[j], j),
      });
      k = j;
      continue;
    }
    if (arcs[k] === (arcs[k - 1] ^ 1)) {
      met(k, 'demitour', 'Fais demi-tour', { direction: '' });
      continue;
    }
    const auto = nat(k) === 2,
      avant = nat(k - 1) === 2;
    if (auto && !avant && !res.some(q => q.type === 'autoroute' && S[k] - q.s < 800)) {
      met(k, 'autoroute', `Prends l’autoroute${num(k) ? ' ' + num(k) : ''}`, {
        route: num(k),
        direction: R.dirs[R.dir[arcs[k] >> 1]].split(';')[0] || vers(S[k], k),
      });
      continue;
    }
    if (!auto && avant && nat(k) === 3) {
      met(k, 'sortie', 'Prends la sortie', { direction: R.dirs[R.dir[arcs[k] >> 1]].split(';')[0] || vers(S[k], k) });
      continue;
    }
    const autres = sorties(noeud(k - 1), arcs[k - 1]).filter(a => a !== arcs[k] && R.nat[a >> 1] !== 5);
    if (!autres.length) continue;
    const c = R.capF[arcs[k - 1]],
      d = ecart(c, R.capD[arcs[k]]),
      m = Math.abs(d),
      droit = Math.min(...autres.map(a => Math.abs(ecart(c, R.capD[a]))));
    if (m < 0.6 && (droit > 0.35 || m < 0.25)) continue; // on continue tout droit
    if (m < 0.6 && m < droit) continue;
    if (num(k) && num(k) === num(k - 1) && m < 0.9 && droit > m) continue;
    met(k, d > 0 ? 'gauche' : 'droite', `${m < 0.7 ? 'Reste' : 'Tourne'} à ${d > 0 ? 'gauche' : 'droite'}${surRoute(k)}`, { route: num(k) });
  }
  const p = it.points[it.points.length - 1];
  res.push({
    type: 'arrivee',
    icone: 'arrivee',
    texte: destination ? `Tu es arrivé : ${destination} !` : 'Tu es arrivé !',
    s: fin,
    x: p[0],
    y: p[1],
    direction: '',
  });
  return res;
}
