// Banc d'essai du pilote automatique : conduit un trajet complet le plus vite possible et mesure tout ce qui compte.
// Sert dans Node (v2/essais/test_autopilote.mjs) et dans le jeu, sur les vrais blocs, avec ?essai=1 : __J.auto.banc(numero).
import { voie, lit, DS } from './fil.js';
import { majCameraRapide } from './camera_rapide.js';
import { majVent } from './vent.js';
import { allureDe, NOMS } from './allures.js';

const AXES = ['A9', 'N116', 'D914', 'D900', 'D612', 'D66', 'D117', 'D83'];
const ecart = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const COINS = [
  [2, 0.85],
  [2, -0.85],
  [-2, 0.85],
  [-2, -0.85],
];

/** hote : { avance(dt) → promesse, un pas de tout le jeu ; heure() en ms ; patiente(ms) ; detail(texte) } */
export async function mesureTrajet(J, hote, { nom, dep, arr, allure = 'tortue', ips = 20, minutes }) {
  const S = J.joueur,
    R = J.reseau.R,
    dt = 1 / ips;
  if (!(await prepare(J, hote, dep))) return { nom, arrive: false, raison: 'départ hors des blocs' };
  let arrive = false;
  const oter = J.bus.ecoute('arrivee', () => (arrive = true));
  if (!J.auto.lance({ destination: { nom, x: arr.x, y: arr.y }, allure })) {
    oter?.();
    return { nom, arrive: false, raison: 'pas de route' };
  }
  const M = releve(J, hote, dt, nom),
    limite = (minutes || (allure === 'tortue' ? 200 : Math.max(45, M.resultat.km))) * 60; // une longue route de montagne ne tient pas en 45 min
  let duree = 0; // temps du jeu, en secondes ; l'horloge de la page compterait aussi le temps de calcul
  while (!arrive && duree < limite && J.auto.actif) {
    await hote.avance(dt);
    duree += dt;
    if (J.auto.actif) M.note();
  }
  oter?.();
  const r = M.resultat;
  r.arrive = arrive;
  r.min = duree / 60;
  r.fin = Math.hypot(S.x - arr.x, S.y - arr.y);
  for (const a of r.arcs) if (!R.ouvert[a]) r.sensInterdit++;
  for (let i = 1; i < r.arcs.length; i++) if (r.arcs[i] === (r.arcs[i - 1] ^ 1)) r.demi++;
  delete r.arcs;
  if (!arrive) r.raison = J.auto.actif ? 'temps dépassé' : 'pilote arrêté';
  return r;
}

// Pose la voiture sur la route la plus proche et attend les blocs
async function prepare(J, hote, dep) {
  const S = J.joueur,
    R = J.reseau.R;
  J.auto.arrete({ net: true });
  J.monde.vise = null;
  const p = J.reseau.plusProche(dep.x, dep.y, { boucle: true });
  if (!p) return false; // aucune route ouverte dans le coin : ce bloc manque
  if (J.teleporte) await J.teleporte(p.x, p.y, dep.cap ?? p.cap);
  else J.bus.emet('teleport', { x: p.x, y: p.y });
  Object.assign(S, { x: p.x, y: p.y, z: undefined, v: 0, cap: dep.cap ?? p.cap + (p.sens < 0 ? Math.PI : 0) });
  await hote.patiente(4000);
  S.z = J.monde.hauteurEn(S.x, S.y);
  if (!Number.isFinite(S.z)) S.z = R.Z[R.A[p.e]];
  return true;
}

function releve(J, hote, dt, nom) {
  const S = J.joueur,
    P = J.auto.voiture.P,
    R = J.reseau.R,
    tous = Math.max(1, Math.round(1 / dt / 15)); // les contrôles sur la chaussée se font 15 fois par seconde au plus
  const M = {
    ...{
      nom,
      km: P.fil.longueur / 1000,
      arcs: P.fil.arcs,
      m: 0,
      verif: 0,
      hors: 0,
      coin: 0,
      coinNet: 0,
      lat: 0,
      marche: 0,
      marcheSol: 0,
      sec: 0,
      contact: 0,
      arret: 0,
      t200: 0, // secondes au-dessus de 200 et de 300 km/h au compteur
      t300: 0,
      vPointe: 0,
    },
    axes: {}, // par grand axe : secondes, mètres, secondes au-dessus de 200 et de 300
    perdu: {}, // secondes perdues sur la vitesse du fil, par raison
    ...{ aMax: 0, fMax: 0, latMax: 0, wMax: 0, wCam: 0, saut: 0, demi: 0, sensInterdit: 0, bouchon: 0 },
  };
  const ici = () => `${S.x | 0} ${S.y | 0}`;
  let im = 0,
    camera = S.cap,
    vu = null,
    z0 = null,
    sol0 = null,
    horsDepuis = null,
    sec = false,
    avant = { v: 0, cap: S.cap, x: S.x, y: S.y };

  function mouvement() {
    const a = (S.v - avant.v) / dt,
      ds = Math.hypot(S.x - avant.x, S.y - avant.y),
      w = Math.abs(ecart(avant.cap, S.cap)) / dt;
    M.m += ds;
    const kmh = Math.round(S.v * 3.6),
      plus200 = kmh >= 200 ? dt : 0,
      plus300 = kmh >= 300 ? dt : 0,
      f = P.fil,
      num = f && R.nums[R.num[f.arcs[f.rang[Math.min(f.n - 1, Math.floor(P.s / DS))]] >> 1]];
    M.t200 += plus200;
    M.t300 += plus300;
    M.vPointe = Math.max(M.vPointe, kmh);
    if (AXES.includes(num)) {
      const q = (M.axes[num] ||= [0, 0, 0, 0]);
      [dt, ds, plus200, plus300].forEach((v, i) => (q[i] += v));
    }
    if (ds > S.v * dt * 1.6 + 0.4) {
      M.saut++;
      M.ouSaut = `${ici()} de ${ds.toFixed(2)} m à ${P.s | 0} m du départ`;
    }
    if (im > 0.5 / dt) {
      M.aMax = Math.max(M.aMax, a);
      M.fMax = Math.min(M.fMax, a);
      M.wMax = Math.max(M.wMax, w);
    }
    if (a < -4.5 && !sec && !J.auto.rapide) {
      sec = true;
      M.sec++;
      hote.detail?.(`freinage sec en ${ici()} à ${(S.v * 3.6) | 0} km/h`);
    }
    if (a > -2) sec = false;
    if (w * S.v > M.latMax) {
      M.latMax = w * S.v;
      M.ouLat = `${ici()} à ${(S.v * 3.6) | 0} km/h`;
    }
    if (S.v < 0.3) M.arret += dt;
    if (P.voulue > 1 && S.v < P.voulue) M.perdu[P.retient || 'élan'] = (M.perdu[P.retient || 'élan'] || 0) + dt * (1 - S.v / P.voulue);
    // caméra lissée comme dans le jeu
    const g = J.auto.regard,
      c0 = camera;
    if (g) camera += ecart(camera, g.cap) * Math.min(1, dt * 3.5);
    if (im > 1.5 / dt && Math.abs(camera - c0) / dt > M.wCam) {
      M.wCam = Math.abs(camera - c0) / dt;
      M.ouCam = `${ici()} à ${(S.v * 3.6) | 0} km/h`;
    }
    avant = { v: S.v, cap: S.cap, x: S.x, y: S.y };
  }
  // Au ras du bord d'un bloc, le jeu ne connaît que les routes du bloc où tombe le point : on n'y mesure rien
  const auBord = v => ((v % 2000) + 2000) % 2000;
  function chaussee(duree) {
    const bx = auBord(S.x),
      by = auBord(S.y);
    if (!J.monde.blocEn(S.x, S.y) || Math.min(bx, by) < 4 || Math.max(bx, by) > 1996) {
      z0 = sol0 = undefined;
      return;
    }
    const sol = P.sol ?? S.z,
      connu = P.sol != null && P.s > 5; // les blocs du départ sont encore en train d'arriver
    M.verif += duree * S.v;
    if (!J.monde.routeEn(S.x, S.y, sol, 0, r => r.n < 6)) {
      M.hors += duree;
      if (horsDepuis === null) horsDepuis = { s: P.s, ou: ici() };
    } else {
      if (horsDepuis) hote.detail?.(`hors chaussée en ${horsDepuis.ou} sur ${(P.s - horsDepuis.s).toFixed(0)} m, à ${horsDepuis.s | 0} m du départ`);
      horsDepuis = null;
      const c = Math.cos(S.cap),
        s = Math.sin(S.cap);
      const dehors = marge => COINS.some(([u, l]) => !J.monde.routeEn(S.x + c * u - s * l, S.y + s * u + c * l, sol, marge));
      if (dehors(0)) {
        M.coin += duree;
        if (dehors(0.35)) M.coinNet += duree; // assez pour que cela se voie
      }
    }
    const seuil = Math.max(0.35, S.v * duree * 0.35); // marche : ce que voit l'enfant (caisse) et ce que fait le sol des blocs
    if (z0 != null && Math.abs(S.z - z0) > seuil) M.marche++;
    if (sol0 != null && Math.abs(sol - sol0) > seuil) {
      M.marcheSol++;
      hote.detail?.(`marche du sol de ${(sol - sol0).toFixed(2)} m en ${ici()}`);
    }
    z0 = connu ? S.z : null;
    sol0 = connu ? sol : null;
  }
  // Écart entre la voiture et le milieu de sa voie, loin des carrefours
  function placement() {
    const f = P.fil,
      k = f.arcs[f.rang[Math.min(f.n - 1, Math.floor(P.s / DS))]],
      e = k >> 1,
      q = J.reseau.projette(e, S.x, S.y);
    if (!q || q.s < 25 || q.s > R.L[e] - 25 || f.longueur - P.s < 40 || P.s < 40) return;
    const d = Math.abs((k & 1 ? q.lateral : -q.lateral) - voie(R, k).dec);
    if (d > M.lat) {
      M.lat = d;
      M.pire = ici();
    }
  }
  function trafic(duree) {
    const T = J.trafic;
    if (!T || !T.touche) return;
    for (const o of T.vehicules)
      if (o.v < 0.3 && (o.immobile = (o.immobile || 0) + duree) > 25) M.bouchon += duree;
      else if (o.v >= 0.3) o.immobile = 0;
    const o = T.touche(S.x, S.y, S.cap);
    if (!o) return;
    M.contact += duree;
    if (o === vu) return;
    vu = o;
    const l = lit(P.fil, P.s, {}).arc >> 1;
    hote.detail?.(
      `contact ${o.genre.id} en ${ici()}, ${(S.v * 3.6) | 0} et ${(o.v * 3.6) | 0} km/h, écart de cap ${(ecart(S.cap, o.cap) * 57.3) | 0}, ` +
        `chaussée ${R.larg[l] / 10} m, nature ${R.nat[l]}, ignore ${P.ignore.toFixed(1)}, figé ${o.fige.toFixed(1)}`,
    );
  }
  return {
    resultat: M,
    note() {
      mouvement();
      if (im++ % tous) return;
      const duree = dt * tous;
      chaussee(duree);
      placement();
      trafic(duree);
    },
  };
}

// ── comptes rendus ──
const vites = M =>
  `pointe à ${M.vPointe} km/h, ${f0((M.t200 / M.min / 60) * 100)} % du temps au-dessus de 200 et ${f0((M.t300 / M.min / 60) * 100)} % au-dessus de 300` +
  Object.entries(M.axes)
    .filter(q => q[1][1] > 1500)
    .map(([n, [t, m, a, b]]) => ` ; ${n} ${f1(m / 1000)} km à ${f0((m / t) * 3.6)} km/h, ${f0((a / t) * 100)} % et ${f0((b / t) * 100)} %`)
    .join('');
const f0 = v => v.toFixed(0),
  f1 = v => v.toFixed(1),
  f2 = v => v.toFixed(2);
export function ligne(M, detail) {
  if (M.km === undefined) return `${M.nom} : ${M.raison}`;
  const ou = t => (detail && t ? ` (${t})` : '');
  return [
    `${M.nom} : ${M.arrive ? 'arrivé' : 'ÉCHEC ' + M.raison}, ${f1(M.km)} km en ${f1(M.min)} min (${f0((M.m / M.min / 60) * 3.6)} km/h)`,
    vites(M),
    `écart à la voie ${f2(M.lat)} m${ou(M.pire)}`,
    `hors chaussée ${f1(M.hors)} s (un coin ${f1(M.coin)} s, dont ${f1(M.coinNet)} s de plus de 35 cm) sur ${f1(M.verif / 1000)} km vérifiés, marches ${M.marche} (sol ${M.marcheSol})`,
    `accélération ${f1(M.aMax)} / ${f1(M.fMax)}, freinages secs ${M.sec}, latérale ${f1(M.latMax)} m/s²${ou(M.ouLat)}`,
    `rotation ${f2(M.wMax)}, caméra ${f2(M.wCam)} rad/s${ou(M.ouCam)}`,
    `arrêts ${f0(M.arret)} s, sauts ${M.saut}${ou(M.ouSaut)}, demi-tours ${M.demi}, sens interdits ${M.sensInterdit}`,
    `contacts ${f1(M.contact)} s, trafic bloqué ${f0(M.bouchon)} s`,
    `temps perdu : ${Object.entries(M.perdu || {}).filter(q => q[1] >= 1).map(q => `${q[0]} ${f0(q[1])} s`).join(', ') || 'aucun'}`,
  ].join(', ');
}
export function bilan(titre, res) {
  const ok = res.filter(m => m.km !== undefined),
    max = k => Math.max(...ok.map(m => m[k] || 0)),
    som = k => ok.reduce((a, m) => a + (m[k] || 0), 0);
  return [
    `BILAN ${titre} : ${res.filter(m => m.arrive).length}/${res.length} arrivées`,
    `${f0(som('km'))} km en ${f0(som('min'))} min (${f0((som('km') / som('min')) * 60)} km/h)`,
    `pointe ${max('vPointe')} km/h, ${f0((som('t200') / som('min') / 60) * 100)} % du temps au-dessus de 200, ${f0((som('t300') / som('min') / 60) * 100)} % au-dessus de 300`,
    `écart maximal à la voie ${f2(max('lat'))} m`,
    `hors chaussée ${f1(som('hors'))} s (un coin dehors ${f1(som('coin'))} s, dont ${f1(som('coinNet'))} s de plus de 35 cm) sur ${f0(som('verif') / 1000)} km vérifiés`,
    `marches ${som('marche')} (sol ${som('marcheSol')}), freinages secs ${som('sec')}`,
    `accélération max ${f1(max('aMax'))}, freinage max ${f1(Math.min(...ok.map(m => m.fMax)))}, latérale max ${f1(max('latMax'))} m/s²`,
    `rotation max ${f2(max('wMax'))}, caméra ${f2(max('wCam'))} rad/s`,
    `sauts ${som('saut')}, arrêts ${f0(som('arret'))} s, demi-tours ${som('demi')}, sens interdits ${som('sensInterdit')}`,
    `contacts ${f1(som('contact'))} s, trafic bloqué ${f0(som('bouchon'))} s`,
  ].join(' ; ');
}

// ── trajets : neuf imposés (les quatre derniers sur les grands axes), puis au hasard ──
export function trajetsNommes(R) {
  const V = Object.fromEntries(R.villes.map(v => [v[0], { x: v[1], y: v[2] }]));
  return [
    ['Canohès → plage de Canet', { x: 686576, y: 6172664 }, { x: 703600, y: 6177950 }],
    ['Perpignan → Font-Romeu', { x: 691280, y: 6177917 }, V['Font-Romeu-Odeillo-Via']],
    ['Collioure → Banyuls par la corniche', { x: 706936, y: 6158493 }, V['Banyuls-sur-Mer']],
    ['Prades → Vernet-les-Bains', V['Prades'], V['Vernet-les-Bains']],
    ['Canohès → Le Perthus', { x: 686576, y: 6172664 }, V['Le Perthus']],
    ['Perpignan → Argelès par la D914', { x: 692400, y: 6175000 }, V['Argelès-sur-Mer']],
    ['Perpignan → Le Boulou par la D900', { x: 690000, y: 6173500 }, V['Le Boulou']],
    ['Salses → Le Boulou par l’A9', V['Salses-le-Château'], V['Le Boulou']],
    ['Millas → Prades par la N116', V['Millas'], V['Prades']],
  ].map(([nom, dep, arr]) => ({ nom, dep, arr }));
}

/** Trajet au hasard (toujours le même pour un numéro donné), de 2 à 14 km, dont toute la route est sur les blocs disponibles. */
function trajetHasard(J, numero) {
  const { R, itineraire } = J.reseau,
    dispo = (x, y) => J.monde.existe(J.monde.cle(x, y));
  let g = (numero * 7919 + 13) >>> 0;
  const hasard = () => {
    g = (Math.imul(g, 1664525) + 1013904223) >>> 0;
    return g / 4294967296;
  };
  const lieu = () => {
    for (let k = 0; k < 4000; k++) {
      const e = Math.floor(hasard() * R.ne),
        x = R.X[R.A[e]],
        y = R.Y[R.A[e]];
      if (R.nat[e] < 2 && !(R.drap[e] & 20) && R.L[e] > 20 && dispo(x, y)) return { x, y, commune: R.villes.reduce((a, v) => (Math.hypot(v[1] - x, v[2] - y) < Math.hypot(a[1] - x, a[2] - y) ? v : a))[0] };
    }
    return null;
  }; // prettier-ignore
  for (let k = 0; k < 400; k++) {
    const dep = lieu(),
      arr = lieu();
    if (!dep || !arr) return null;
    const d = Math.hypot(dep.x - arr.x, dep.y - arr.y);
    if (d < 1800 || d > 9000) continue;
    const it = itineraire(dep, arr, { sansEtapes: true });
    if (!it || it.longueur > 14000 || it.points.some(p => !dispo(p[0], p[1]))) continue;
    return { nom: `n° ${numero}, ${dep.commune} → ${arr.commune}`, dep, arr };
  }
  return null;
}

// ── dans le jeu, page ouverte avec ?essai=1 ──
export function outilsEssai(J, auto) {
  J.decalage ||= 0;
  const heure = () => performance.now() + J.decalage;
  function pas(dt) {
    J.decalage += dt * 1000;
    J.trafic?.maj?.(dt, heure());
    auto.maj(dt, heure());
  }
  // avance de n secondes d'un coup, sans dessiner
  auto.simule = n => {
    for (let k = 0; k < n * 20 && auto.actif && auto.attente !== 'chargement'; k++) pas(0.05);
    return [J.joueur.x, J.joueur.y];
  };
  const attend = ms => new Promise(r => setTimeout(r, ms));
  /** Le temps du jeu s'arrête pendant qu'un bloc se charge : on mesure la conduite, pas la connexion. */
  function hote() {
    let n = 0;
    return {
      heure,
      async patiente() {
        for (let k = 0; k < 400 && (k < 4 || J.monde.enAttente() > 0); k++) await attend(50);
      },
      async avance(dt) {
        J.monde.maj(dt, heure());
        pas(dt);
        if (++n % 200 === 0) await attend(0);
        for (let k = 0; k < 600 && auto.attente === 'chargement' && J.monde.enAttente() > 0; k++) await attend(20);
      },
      detail: t => auto.details.push(t),
    };
  }
  const ecrit = (titre, t, max = 1e9) => {
    for (let i = 0; i < Math.min(t.length, max); i += 280) console.warn(`${titre}${i ? ' suite' : ''} ${t.slice(i, i + 280)}`);
  };
  // Un trajet entier sur les blocs du site ; le compte rendu sort dans la console (repris par captures.mjs).
  // centaine = allure (1 Tortue, 2 Lièvre, 3 Fusée), reste = trajet : 0 à 8 nommés, à partir de 10 au hasard. 306 = D900 en Fusée.
  const trajet = numero => (numero % 100 < 10 ? trajetsNommes(J.reseau.R)[(numero % 100) % 9] : trajetHasard(J, numero % 100)),
    allureDuBanc = numero => allureDe(['tortue', 'tortue', 'lievre', 'fusee'][Math.floor(numero / 100)]);
  auto.banc = async numero => {
    await J.reseau.charge;
    const allure = allureDuBanc(numero),
      t = trajet(numero);
    if (!t) return console.warn(`banc ${numero} : pas de trajet possible sur ces blocs`);
    auto.details = [];
    J.pause = true;
    const M = await mesureTrajet(J, hote(), { ...t, allure }).finally(() => (J.pause = false));
    ecrit('banc', `${NOMS[allure]}, ${ligne(M, true)}`);
    ecrit('banc détails', auto.details.sort((a, b) => b.startsWith('contact') - a.startsWith('contact')).join(' ; '), 1120); // les contacts d'abord
    return M;
  };
  // Part sur un trajet du banc, avance de n secondes sans dessiner, puis laisse le jeu continuer à l'écran : __J.auto.part(306)(60)
  auto.part = numero => async secondes => {
    await J.reseau.charge;
    const t = trajet(numero),
      h = hote();
    auto.details = [];
    J.pause = true;
    await prepare(J, h, t.dep);
    auto.lance({ destination: { nom: t.nom.split('→').pop().trim(), ...t.arr }, allure: allureDuBanc(numero) });
    for (let k = 0; k < secondes * 20 && auto.actif; k++) await h.avance(0.05);
    J.modes?.poseVoiture?.({ x: J.joueur.x, y: J.joueur.y, z: J.joueur.z, cap: J.joueur.cap }); // la caisse n'a pas suivi la simulation : sur un pont, elle tomberait dessous
    for (let k = 0; k < 60; k++) {
      J.monde.maj(0.05, heure());
      majCameraRapide(J, 0.05); // la caméra haute et les traits de vent ont le temps de s'installer
      majVent(J, 0.05);
    }
    J.pause = false;
  };
  // Le monde arrive-t-il à temps ? Trajet du banc à la vraie vitesse, trente images par seconde au plus, sans dessin : __J.auto.tempsReel(304)(60).
  // Le retard est le temps perdu par rapport à un monde déjà chargé.
  auto.tempsReel = numero => async (secondes, avant = 45) => {
    await auto.part(numero)(avant);
    J.pause = true;
    const P = auto.voiture.P,
      F = P.fil,
      d0 = performance.now(),
      s0 = P.s,
      reste = auto.duree,
      T = { attente: 0, relais: 0, vMin: 1e9, vMax: 0, marge: 1e9 };
    let k = 0,
      calcul = 0,
      t = 0,
      avant0 = d0;
    for (; t < secondes && auto.actif && P.fil === F; k++) {
      const c0 = performance.now(),
        dt = Math.min(0.1, Math.max(0.001, (c0 - avant0) / 1000)); // le temps du jeu suit l'horloge : une construction lente fait perdre du terrain
      avant0 = c0;
      t += dt;
      J.monde.maj(dt, heure());
      calcul += performance.now() - c0;
      J.trafic?.maj?.(dt, heure());
      auto.maj(dt, heure());
      const i = Math.min(F.n - 1, Math.round(P.s / 1.5));
      if (auto.attente === 'chargement') T.attente += dt;
      if (!J.monde.pret(F.x[i], F.y[i])) T.relais += dt; // on roule sur un bloc dont le détail n'est pas fini
      T.vMin = Math.min(T.vMin, P.v);
      T.vMax = Math.max(T.vMax, P.v);
      await attend(Math.max(0, 33 - (performance.now() - c0)));
    }
    J.pause = false;
    const f = v => Math.round(v * 3.6);
    console.warn(
      `temps réel ${numero} : ${((P.s - s0) / 1000).toFixed(1)} km en ${t.toFixed(0)} s (${f((P.s - s0) / t)} km/h, de ${f(T.vMin)} à ${f(T.vMax)}), retard ${(t - (reste - auto.duree)).toFixed(1)} s, ` +
        `attente du monde ${T.attente.toFixed(1)} s, bloc sans son détail ${T.relais.toFixed(1)} s, construction ${(calcul / k).toFixed(1)} ms par image, temps vrai ${((performance.now() - d0) / 1000).toFixed(0)} s`,
    );
  };
  // Ce que dessine ce domaine à cet instant (trafic, piétons, trains, étoiles, missions), en triangles et en appels, hors ombres
  auto.poids = () => {
    const T = {};
    for (const o of J.scene.children) {
      const [, cle] = /^(trafic complet|trafic|piétons|feux du trafic|étoiles|mission|train)/i.exec(o.name) || [];
      if (!cle || !o.visible) continue;
      const t = (T[cle] ||= [0, 0]);
      o.traverseVisible(m => {
        if (!m.geometry || m.count === 0) return;
        const g = m.geometry,
          n = Math.min((g.index || g.attributes.position).count, g.drawRange.count);
        t[0] += (n / 3) * (m.isInstancedMesh ? m.count : 1);
        t[1] += Array.isArray(m.material) ? m.material.length : 1;
      });
    }
    console.warn('poids ' + Object.entries(T).map(([k, v]) => `${k} ${Math.round(v[0])} tri ${v[1]} appels`).join(' ; ')); // prettier-ignore
  };
  // Commence une mission, saute de but en but jusqu'à l'étape voulue, puis s'arrête 13 m avant l'objet : __J.auto.mission('chat')(2)
  auto.mission = id => async etape => {
    await J.missions.lance(id);
    for (let k = 0; k < 300; k++) {
      const m = J.missions.enCours();
      if (!m) return console.warn(`mission ${id} : finie avant l'étape ${etape}`);
      const p = J.reseau.plusProche(m.x, m.y, { rayon: 60 }),
        recul = m.etape >= etape ? 13 : 0;
      if (p && m.etape !== auto.mission.vue) await J.teleporte(p.x - Math.cos(p.cap) * recul, p.y - Math.sin(p.cap) * recul, p.cap);
      if (recul) return;
      auto.mission.vue = m.etape;
      await attend(500);
    }
    console.warn(`mission ${id} : bloquée avant l'étape ${etape}`);
  };
  const camera = place => {
    J.scene.onBeforeRender = (r, s, c) => {
      place(c);
      c.updateMatrixWorld();
    };
  };
  // regarde le joueur d'en haut, à h mètres, pour vérifier la place sur la chaussée
  auto.vueHaute = h =>
    camera(c => {
      const S = J.joueur;
      J.monde.versScene(S.x, S.y - h * 0.35, S.z + h, c.position);
      c.lookAt(J.monde.versScene(S.x, S.y, S.z));
    });
  // regarde le plus proche d'une liste (J.trafic.vehicules, J.trafic.pietons.liste), de trois quarts avant, à d mètres
  auto.vueSur = (liste, d = 5) => {
    const S = J.joueur,
      o = [...liste].sort((a, b) => Math.hypot(a.x - S.x, a.y - S.y) - Math.hypot(b.x - S.x, b.y - S.y))[0];
    if (!o) return console.warn('vueSur : personne à regarder');
    camera(c => {
      J.monde.versScene(o.x + Math.cos(o.cap + 0.6) * d, o.y + Math.sin(o.cap + 0.6) * d, o.z + 1.2 + d * 0.12, c.position);
      c.lookAt(J.monde.versScene(o.x, o.y, o.z + 0.8));
    });
  };
}
