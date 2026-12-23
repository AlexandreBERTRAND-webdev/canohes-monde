// Promenade sans destination : la voiture enchaîne de belles routes (mer, vignes, montagne, villages), sans impasse ni demi-tour.
// On choisit une étape à 4 à 28 km, on y va par les départementales plutôt que par l'autoroute, puis on en choisit une autre.
const BELLES = {
  mer: [
    'Collioure',
    'Port-Vendres',
    'Banyuls-sur-Mer',
    'Cerbère',
    'Argelès-sur-Mer',
    'Canet-en-Roussillon',
    'Sainte-Marie-la-Mer',
    'Le Barcarès',
    'Saint-Cyprien',
  ],
  vignes: [
    'Maury',
    'Tautavel',
    'Vingrau',
    'Estagel',
    'Latour-de-France',
    'Bélesta',
    'Montner',
    'Cassagnes',
    'Trouillas',
    'Fourques',
    'Passa',
    'Tresserre',
    'Banyuls-dels-Aspres',
    'Rivesaltes',
    'Salses-le-Château',
    'Opoul-Périllos',
    'Caramany',
    'Rasiguères',
  ],
  montagne: [
    'Vernet-les-Bains',
    'Villefranche-de-Conflent',
    'Mont-Louis',
    'Font-Romeu-Odeillo-Via',
    'Les Angles',
    'Matemale',
    'Formiguères',
    'Puyvalador',
    'Saillagouse',
    'Llo',
    'Bourg-Madame',
    'Olette',
    'Prats-de-Mollo-la-Preste',
    'Arles-sur-Tech',
    'Amélie-les-Bains-Palalda',
    'Sournia',
    'Mosset',
    'Fillols',
    'Taurinya',
    'Sahorre',
  ],
  village: [
    'Castelnou',
    'Eus',
    'Céret',
    'Sorède',
    'Laroque-des-Albères',
    'Thuir',
    'Ille-sur-Têt',
    'Vinça',
    'Prades',
    'Oms',
    'Llauro',
    'Bouleternère',
    'Saint-Paul-de-Fenouillet',
    'Caudiès-de-Fenouillèdes',
    'Elne',
    'Corneilla-de-Conflent',
    'Saint-Laurent-de-Cerdans',
    'Maureillas-las-Illas',
  ],
};

export function creePromenade(reseau) {
  const { R, villes } = reseau,
    etapes = [];
  let dernierGenre = '';
  for (const [genre, noms] of Object.entries(BELLES))
    for (const n of noms) {
      const v = villes.find(q => q[0].toLowerCase() === n.toLowerCase());
      if (v) etapes.push({ nom: v[0], x: v[1], y: v[2], genre, vu: 0 });
    }

  // noyau du réseau : ce qui reste quand on enlève les impasses, en partant des bouts
  const noyau = (() => {
    const d = Uint8Array.from(R.degre),
      mort = new Uint8Array(R.ne),
      pile = [];
    for (let n = 0; n < R.nn; n++) if (d[n] === 1) pile.push(n);
    while (pile.length) {
      const n = pile.pop();
      for (let k = R.S0[n]; k < R.S0[n + 1]; k++) {
        const e = R.S[k] >> 1;
        if (mort[e]) continue;
        mort[e] = 1;
        const m = R.A[e] === n ? R.B[e] : R.A[e];
        if (--d[m] === 1) pile.push(m);
      }
    }
    return mort;
  })();
  // agrément d'une route : multiplicateur du coût, 1 = la plus agréable
  const poids = new Float32Array(R.ne);
  for (let e = 0; e < R.ne; e++) {
    const imp = R.imp[e],
      nat = R.nat[e],
      urb = R.drap[e] & 1,
      large = R.larg[e] / 10;
    let w = imp <= 2 ? 1.7 : imp === 3 ? 1.05 : imp === 4 ? 1 : 1.5;
    if (nat === 1 || nat === 2) w = 2.6;
    if (nat === 3) w = 2;
    if (nat === 5) w = 40;
    if (urb) w *= 1.25;
    if (large < 4.4 && nat !== 4) w *= 1.35;
    if (noyau[e] || R.drap[e] & 20) w = 60;
    poids[e] = Math.max(1, w);
  }
  const base = poids.slice(),
    recents = [];
  function souvient(arcs) {
    for (const a of arcs) {
      poids[a >> 1] = base[a >> 1] * 3.5;
      recents.push(a >> 1);
    }
    while (recents.length > 9000) {
      const e = recents.shift();
      if (!recents.includes(e)) poids[e] = base[e];
    }
  }

  // Étape suivante depuis une position (x, y, cap) : ni trop près, ni trop loin, pas derrière soi, et un paysage différent
  function choisit(x, y, cap, hasard) {
    let best = null,
      note = -Infinity;
    for (const q of etapes) {
      const d = Math.hypot(q.x - x, q.y - y);
      if (d < 3500 || d > 30000) continue;
      const devant = Math.cos(Math.atan2(q.y - y, q.x - x) - cap);
      const n = devant * 1.4 - Math.abs(d - 11000) / 9000 + (q.genre !== dernierGenre ? 1.2 : 0) - q.vu * 2.5 + hasard() * 1.6;
      if (n > note) {
        note = n;
        best = q;
      }
    }
    if (best) {
      best.vu++;
      dernierGenre = best.genre;
    }
    return best;
  }
  const but = q =>
    reseau.plusProche(q.x, q.y, { boucle: true, rayon: 4000, filtre: e => !noyau[e] && R.imp[e] <= 4 && R.nat[e] === 0 && R.L[e] > 15 });
  // Itinéraire vers la prochaine belle étape. depart : { x, y, cap, arc?, s? }
  function suite(depart, hasard = Math.random) {
    for (let essai = 0; essai < 6; essai++) {
      const q = choisit(depart.x, depart.y, depart.cap, hasard);
      if (!q) break;
      const b = but(q);
      if (!b) continue;
      const it = reseau.itineraire(depart, { ...b, nom: q.nom }, { poids, demiTour: 400 });
      if (it && it.longueur > 1500) {
        souvient(it.arcs);
        return { ...it, etape: q };
      }
    }
    return auHasard(depart, hasard);
  }
  // Aucune belle étape joignable (petite vallée, version d'essai) : un tour dans les environs, au plus loin d'abord
  function auHasard(depart, hasard) {
    for (let essai = 0; essai < 24; essai++) {
      const d = essai < 12 ? 1500 + hasard() * 4500 : 400 + hasard() * 1500,
        a = hasard() * 2 * Math.PI,
        b = reseau.plusProche(depart.x + Math.cos(a) * d, depart.y + Math.sin(a) * d, { rayon: 900, filtre: e => !noyau[e] && R.nat[e] !== 5 && R.L[e] > 15 }),
        it = b && reseau.itineraire(depart, { ...b, nom: 'les environs' }, { poids, demiTour: 400 });
      if (it && it.longueur > (essai < 12 ? 800 : 250)) {
        souvient(it.arcs);
        return { ...it, etape: { nom: 'les environs', x: b.x, y: b.y, genre: '', vu: 0 } };
      }
    }
    return null;
  }
  return { suite, etapes, noyau };
}
