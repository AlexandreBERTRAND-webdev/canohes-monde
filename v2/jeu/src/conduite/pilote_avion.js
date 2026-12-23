// Pilote automatique de l'avion : vers une destination, ou grand tour du département. Suit le relief avec une marge, vire en douceur, monte assez tôt.
// Il pose directement J.joueur (x, y, z, cap, v, roulis, tangage) ; avion.js ne fait que poser et animer le modèle quand J.auto.actif est vrai.
const TOUR = [
  // grand tour, dans l'ordre : la mer, les Albères, le Canigou, la Cerdagne, le Fenouillèdes, les Corbières
  ['Canet-en-Roussillon', 703900, 6177800],
  ['Argelès-sur-Mer', 706200, 6162500],
  ['Collioure', 707300, 6158300],
  ['le cap Béar', 711600, 6156600],
  ['Banyuls-sur-Mer', 711200, 6153300],
  ['le col du Perthus', 690300, 6151000],
  ['Céret', 681300, 6153600],
  ['Amélie-les-Bains', 673000, 6153800],
  ['Prats-de-Mollo', 656800, 6144700],
  ['le Canigou', 657000, 6157500],
  ['Vernet-les-Bains', 652600, 6160900],
  ['Villefranche-de-Conflent', 648600, 6165900],
  ['le pont Gisclard', 630300, 6157300],
  ['Mont-Louis', 627000, 6157600],
  ['Font-Romeu', 620700, 6157000],
  ['Saillagouse', 621200, 6151300],
  ['Bourg-Madame', 612500, 6148800],
  ['le lac de Matemale', 624800, 6164800],
  ['Puyvalador', 627500, 6173500],
  ['Mosset', 648500, 6174500],
  ['Eus', 655700, 6171700],
  ['Sournia', 659800, 6181200],
  ['Saint-Paul-de-Fenouillet', 664200, 6190300],
  ['Maury', 671000, 6190600],
  ['Tautavel', 680500, 6190500],
  ['le château de Salses', 693400, 6193700],
  ['Le Barcarès', 703900, 6187700],
  ['Perpignan', 691300, 6177900],
  ['Castelnou', 675900, 6169000],
  ['Canohès', 686300, 6172800],
];
const V0 = 62, // m/s, en Tortue : 223 km/h ; Lièvre 420 km/h, Fusée 800 km/h
  PART = { tortue: 0, lievre: 0.4, fusee: 1 },
  borne = (v, a, b) => (v < a ? a : v > b ? b : v),
  tour = a => {
    a %= 2 * Math.PI;
    return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a;
  };

export function creePiloteAvion(J) {
  const S = J.joueur,
    P = { but: null, visite: false, i: 0, v: 0, w: 0, vz: 0, zT: 0, mixte: 0, calcul: 0, orbite: false, parcouru: 0, dit: -1 };
  const sol = (x, y) => {
    const a = J.lointain && J.lointain.solEn ? J.lointain.solEn(x, y) : undefined,
      b = J.monde.blocEn && J.monde.blocEn(x, y) ? J.monde.solEn(x, y) : undefined;
    return Math.max(0, a ?? -1e9, b ?? -1e9) || (a === undefined && b === undefined ? Math.max(0, J.monde.solEn(x, y) || 0) : 0);
  };
  const marge = () => 150 + 60 * P.mixte;

  function lance({ destination } = {}) {
    P.visite = !destination;
    P.orbite = false;
    P.v = Math.max(0, S.v || 0);
    P.w = 0;
    P.vz = 0;
    P.calcul = 0;
    P.mixte = 0;
    P.dit = -1;
    if (destination) P.but = { nom: destination.nom, x: destination.x, y: destination.y };
    else {
      let best = 1e18;
      TOUR.forEach((q, i) => {
        const d = Math.hypot(q[1] - S.x, q[2] - S.y),
          devant = Math.cos(Math.atan2(q[2] - S.y, q[1] - S.x) - S.cap),
          n = d * (1.4 - 0.4 * devant) + (d < 1500 ? 1e6 : 0);
        if (n < best) {
          best = n;
          P.i = i;
        }
      });
      vers(P.i);
    }
    return true;
  }
  const vers = i => {
    P.i = i % TOUR.length;
    const q = TOUR[P.i];
    P.but = { nom: q[0], x: q[1], y: q[2] };
  };

  // Altitude à viser : enveloppe du relief devant (jusqu'à 18 km), en tenant compte de la pente de montée possible
  function altitude() {
    const pente = 0.12,
      m = marge();
    let z = -1e9,
      x = S.x,
      y = S.y,
      cap = S.cap,
      i = P.i,
      bx = P.but.x,
      by = P.but.y;
    for (let d = 0; d < 18000;) {
      const pas = d < 3000 ? 150 : 300,
        h = Math.max(sol(x, y), sol(x - Math.sin(cap) * 160, y + Math.cos(cap) * 160), sol(x + Math.sin(cap) * 160, y - Math.cos(cap) * 160));
      z = Math.max(z, h + m - pente * d);
      cap += borne(tour(Math.atan2(by - y, bx - x) - cap), -pas / 750, pas / 750);
      x += Math.cos(cap) * pas;
      y += Math.sin(cap) * pas;
      d += pas;
      if (Math.hypot(bx - x, by - y) < 900) {
        if (!P.visite) break;
        i = (i + 1) % TOUR.length;
        bx = TOUR[i][1];
        by = TOUR[i][2];
      }
    }
    return z;
  }

  function maj(dt, t) {
    // pas d'accéléré tant qu'on est bas, ou loin sous l'altitude voulue : on monte d'abord
    const bas = S.z - sol(S.x, S.y) < 90 || S.z < P.zT - 120,
      part = bas && P.mixte < 0.3 ? 0 : (PART[J.auto.allure] ?? 0);
    P.mixte += borne(part - P.mixte, -dt / 3, dt / 4);
    const m = P.mixte * P.mixte * (3 - 2 * P.mixte),
      vT = V0 * (1 + 2.6 * m);
    P.v += borne(vT - P.v, -22 * dt, (P.v < V0 ? 13 : 20) * dt);
    const dx = P.but.x - S.x,
      dy = P.but.y - S.y,
      d = Math.hypot(dx, dy);
    let evt = '';
    // cap à suivre : vers le but, ou en cercle autour de lui une fois arrivé
    const R0 = 650 + 500 * m;
    let capT = Math.atan2(dy, dx);
    if (P.orbite) capT += -Math.PI / 2 + borne((d - R0) / R0, -1, 1) * 1.1;
    if (!P.orbite && d < Math.max(900, P.v * 7)) {
      if (P.visite) vers(P.i + 1);
      else {
        P.orbite = true;
        evt = 'survol';
      }
    }
    const wmax = 0.085 + 0.035 * m,
      wT = borne(tour(capT - S.cap) * 0.5, -wmax, wmax);
    P.w += (wT * borne((S.z - sol(S.x, S.y) - 8) / 40, 0, 1) - P.w) * Math.min(1, dt / 1.3); // pas de virage au ras du sol
    if (t > P.calcul) {
      P.calcul = t + 300;
      P.zT = altitude();
    }
    const h0 = S.z - sol(S.x, S.y),
      roule = borne((P.v - 26) / 16, 0, 1); // décollage : on roule jusqu'à 95 km/h, puis on lève le nez
    let vzT = borne((P.zT - S.z) * 0.3, -P.v * 0.09, P.v * (h0 < 80 ? 0.26 : 0.17)) * roule;
    if (h0 < 45 && P.zT > S.z) vzT = Math.max(vzT, P.v * 0.2 * roule);
    P.vz += (vzT - P.vz) * Math.min(1, dt / (vzT > P.vz ? 0.8 : 1.1));
    S.cap += P.w * dt;
    S.x += Math.cos(S.cap) * P.v * dt;
    S.y += Math.sin(S.cap) * P.v * dt;
    S.z += P.vz * dt;
    const h = sol(S.x, S.y);
    if (S.z < h + 1.5) S.z = h + 1.5;
    S.v = P.v;
    S.hauteurSol = S.z - h;
    S.auSol = S.hauteurSol < 2;
    S.tangage = Math.atan2(P.vz, Math.max(20, P.v));
    S.roulis = borne(Math.atan((P.w * 75) / 9.81), -0.6, 0.6);
    S.dir = borne(P.w / wmax, -1, 1);
    P.parcouru += P.v * dt;
    return evt;
  }
  // « À gauche : le Canigou ! », une fois par étape du tour
  function annonce() {
    if (!P.visite || P.dit === P.i) return null;
    const dx = P.but.x - S.x,
      dy = P.but.y - S.y;
    if (Math.hypot(dx, dy) > Math.max(3200, P.v * 16)) return null;
    P.dit = P.i;
    const c = tour(Math.atan2(dy, dx) - S.cap);
    return { type: 'lieu', icone: 'lieu', texte: `${Math.abs(c) < 0.3 ? 'Devant toi' : c > 0 ? 'À gauche' : 'À droite'} : ${P.but.nom} !` };
  }
  const restant = () => (P.but ? Math.hypot(P.but.x - S.x, P.but.y - S.y) : 0);
  function vise() {
    const r = [],
      c = S.cap,
      v = Math.max(P.v, 40);
    for (const u of [6, 14, 24]) {
      const d = Math.min(5000, v * u);
      let a = c + borne(tour(Math.atan2(P.but.y - S.y, P.but.x - S.x) - c), -0.6, 0.6);
      r.push([S.x + Math.cos(a) * d, S.y + Math.sin(a) * d]);
    }
    return r;
  }
  const regard = () => ({ x: S.x + Math.cos(S.cap + P.w) * 100, y: S.y + Math.sin(S.cap + P.w) * 100, cap: S.cap + P.w * 1.2 });
  return { P, lance, maj, annonce, restant, vise, regard, duree: () => restant() / Math.max(20, P.v), rend: () => true };
}
