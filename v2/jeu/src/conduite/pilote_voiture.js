// Pilote automatique de la voiture : suit le fil (voir fil.js), règle la vitesse, s'arrête aux feux et derrière les autres, se gare à l'arrivée.
// Il pose directement J.joueur (x, y, z, cap, v) ; voiture.js ne fait que poser et animer le modèle quand
// J.auto.actif est vrai. Sans rendu : utilisable dans Node.
import { construitFil, raccorde, lit, projetteFil, capMoyen, corrigeVoie, DS } from './fil.js';
import { creePromenade } from './promenade.js';
import { LIEVRE, FUSEE } from './allures.js';

const NORMAL = { acc: 2.2, coup: 3.2, secousse: 6, anticipe: 0.35 };
const borne = (v, a, b) => (v < a ? a : v > b ? b : v),
  douce = u => u * u * (3 - 2 * u),
  tour = a => {
    a %= 2 * Math.PI;
    return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a;
  };

export function creePiloteVoiture(J) {
  let promenade = null; // créée à la première balade
  const P = {
    fil: null,
    s: 0,
    v: 0,
    a: 0,
    dep: 0,
    pente: 0,
    mixte: 0, // 0 Tortue, 1 Lièvre ou Fusée
    fusee: 0, // 0 Lièvre, 1 Fusée
    pret: 0,
    bloque: 0,
    ignore: 0,
    attente: 0,
    feuPasse: -1,
    etapes: [],
    nEtape: 0,
    promene: false,
    rend: false,
    destination: null,
    cause: '',
  };
  const q = {},
    devant = {},
    S = J.joueur,
    reseau = () => J.reseau;
  const reglages = () => ({
    rapide: true,
    vmaxFusee: J.qualite && J.qualite.tactile ? 115 : FUSEE.vmax, // en m/s ; au-delà, le monde n'arrive plus à temps
  });

  // ── départ ──
  function fabrique(it, gare) {
    const R = reseau().R,
      o = { s0: it.s0, s1: it.s1, gare, ...reglages() };
    return construitFil(R, it.arcs, o);
  }
  function lance({ destination, demiTour } = {}) {
    const N = reseau();
    if (!N || !N.pret) return false;
    let pose = { x: S.x, y: S.y, z: S.z, cap: S.cap };
    const pres = N.plusProche(S.x, S.y, { rayon: 45, cap: S.cap, z: S.z });
    if (!pres && !N.plusProche(S.x, S.y, { rayon: 25000, boucle: true })) return false;
    if (!pres) {
      const r = N.plusProche(S.x, S.y, { rayon: 25000, boucle: true, cap: S.cap }),
        c = r.cap + (r.sens < 0 ? Math.PI : 0);
      if (J.teleporte) J.teleporte(r.x, r.y, c);
      S.x = r.x;
      S.y = r.y;
      S.cap = c;
      S.v = 0;
      pose = { x: r.x, y: r.y, cap: c };
    }
    let it;
    if (destination) it = N.itineraire(pose, destination, { demiTour: demiTour ?? (S.v > 3 ? 90 : 45) });
    else {
      if (!promenade) promenade = creePromenade(N);
      it = promenade.suite(pose, P.hasard);
    }
    if (!it) return false;
    let F = fabrique(it, !!destination);
    if (!F) return false;
    const r = projetteFil(F, S.x, S.y, 0, 30),
      e = tour(S.cap - F.cap[0]);
    P.dep = r.lateral;
    P.pente = Math.tan(borne(e, -0.75, 0.75));
    P.s = Math.max(0, r.s);
    if (Math.abs(e) > 0.75 || Math.abs(r.lateral) > 4.5) {
      F = raccorde(reseau().R, F, pose, { s0: it.s0, s1: it.s1, gare: !!destination, obstacle: J.monde && J.monde.obstacleEn, ...reglages() });
      P.dep = 0;
      P.pente = 0;
      P.s = 0;
    }
    Object.assign(P, {
      fil: F,
      sol: null, // hauteur du sol sous la voiture, sans adoucissement
      cible: 0,
      v: Math.max(0, S.v || 0),
      a: 0,
      pret: 0,
      bloque: 0,
      ignore: 0,
      attente: 0,
      feuPasse: -1,
      etapes: decale(it.etapes, 0),
      nEtape: 0,
      promene: !destination,
      rend: false,
      destination: destination || (it.etape && { nom: it.etape.nom, x: it.etape.x, y: it.etape.y }),
      itineraire: it,
    });
    P.mixte = J.auto.rapide && P.v > 30 ? 1 : 0;
    P.fusee = J.auto.allure === 'fusee' && P.v > 60 ? 1 : 0;
    return true;
  }
  // Un bloc vient de montrer que des rues sont en escalier (largeurs.js) : si le trajet passait par là, on en cherche un autre.
  J.bus?.ecoute?.('ruefermee', () => {
    const F = P.fil;
    if (!J.auto?.actif || S.mode === 'avion' || !F) return;
    const O = reseau().R.ouvert,
      i = F.rang[Math.min(F.n - 1, Math.floor(P.s / DS))] + 1;
    if (F.arcs.slice(i).some(a => !O[a] && !O[a ^ 1])) lance({ destination: P.promene ? undefined : P.destination });
  });
  const decale = (E, s) => E.map(e => ({ ...e, s: e.s + s, dit: false }));

  // Promenade : prolonge le trajet avant d'arriver au bout, sans s'arrêter
  function prolonge() {
    const N = reseau(),
      R = N.R,
      F = P.fil,
      fin = F.arcs[F.arcs.length - 1],
      p = N.R.D ? N.projette(fin >> 1, F.x[F.n - 1], F.y[F.n - 1]) : null,
      cap = F.cap[F.n - 1];
    const it = promenade.suite({ x: p.x, y: p.y, cap, arc: fin }, P.hasard);
    if (!it) return false;
    const k = Math.max(0, F.rang[Math.min(F.n - 1, Math.floor(P.s / DS))] - 2),
      arcs = F.arcs.slice(k).concat(it.arcs.slice(1)),
      a = F.arcs[k],
      s0 = k === 0 ? F.s0 : a & 1 ? R.L[a >> 1] : 0;
    const G = construitFil(R, arcs, { s0, s1: it.s1, gare: false, ...reglages() });
    if (!G) return false;
    lit(F, P.s, q);
    const x = q.x - Math.sin(q.cap) * P.dep,
      y = q.y + Math.cos(q.cap) * P.dep;
    let best = { d: 1e9 };
    for (let s = 0; s < Math.min(G.longueur, 3000); s += 50) {
      const r = projetteFil(G, x, y, s, 40);
      if (r.d < best.d) best = r;
    }
    if (best.d > 6) return false;
    const reste = F.longueur - P.s;
    P.etapes = P.etapes
      .filter(e => e.s > P.s && e.type !== 'arrivee')
      .map(e => ({ ...e, s: e.s - P.s + best.s }))
      .concat(decale(it.etapes, best.s + reste));
    P.nEtape = 0;
    P.fil = G;
    P.s = best.s;
    P.dep = best.lateral;
    P.pret = 0;
    P.destination = { nom: it.etape.nom, x: it.etape.x, y: it.etape.y };
    P.itineraire = it;
    P.feuPasse = -1;
    return true;
  }

  // ── contraintes devant : monde pas encore chargé, feux, autres véhicules ──
  /** Le bloc est là. En allure rapide, un bloc dont les données sont lues mais dont le détail se construit encore suffit : son bloc léger est à l'écran. */
  const prete = (x, y) => {
    const M = J.monde;
    if (M.pret(x, y)) return true;
    return P.mixte > 0.5 && !!M.legers && !!M.blocEn(x, y) && !!M.legers.get(M.cle(x, y))?.pret;
  };
  function distancePrete() {
    // jusqu'où les blocs sont là, en m depuis le début du fil
    const F = P.fil,
      loin = P.s + Math.max(250, P.v * 16);
    if (P.pret < P.s) P.pret = P.s;
    let n = 0;
    while (P.pret < loin && P.pret < F.longueur && n++ < 60) {
      const i = Math.min(F.n - 1, Math.round(P.pret / DS));
      if (!prete(F.x[i], F.y[i])) return P.pret;
      P.pret += 25;
    }
    return Infinity;
  }
  function feuDevant(t) {
    if (P.mixte > 0.3 || !J.trafic || !J.trafic.feu) return Infinity;
    for (const f of P.fil.arrets) {
      if (f.type !== 0 || f.s < P.s - 1 || f.s === P.feuPasse) continue;
      if (f.s - P.s > 90) break;
      const d = f.s - P.s,
        etat = J.trafic.feu(f.x, f.y, P.fil.cap[Math.round(f.s / DS)], t);
      if (etat === 'vert' || d < (P.v * P.v) / (2 * 3.2) - 2) continue;
      if (P.attente > 9) {
        P.feuPasse = f.s;
        continue;
      }
      return d;
    }
    return Infinity;
  }
  // Freinage doux derrière un véhicule ou un point d'arrêt : modèle « conducteur intelligent »
  const suitIDM = (v, vT, ecart, vDevant, c) => {
    const but = 2.2 + v * 1.25 + (v * (v - vDevant)) / (2 * Math.sqrt(c.acc * c.frein * 0.7));
    return c.acc * (1 - (v / Math.max(0.5, vT)) ** 4 - (Math.max(1.5, but) / Math.max(0.4, ecart)) ** 2);
  };

  // Dernier garde-fou, à petite allure : si la voiture allait toucher quelqu'un au prochain mètre, elle s'arrête et l'autre s'écarte.
  function retientContact(F, dt) {
    if (P.v > 12 || !J.trafic?.touche) return Infinity;
    const d = 0.55 + P.v * 0.6,
      p = lit(F, P.s + d, devant),
      o = J.trafic.touche(p.x - Math.sin(p.cap) * P.dep, p.y + Math.cos(p.cap) * P.dep, p.cap);
    if (!o) {
      P.colle = 0;
      return Infinity;
    }
    P.retient = 'véhicule';
    P.colle = (P.colle || 0) + dt;
    J.trafic.pousse(o, P.colle > 3.5);
    return -Math.max(3.5, Math.min(7, (P.v * P.v) / d));
  }
  function vitesse(dt, t) {
    const F = P.fil,
      rapide = J.auto.rapide && !P.rend;
    // changement d'allure en deux secondes : sensible, jamais brusque
    P.mixte = borne(P.mixte + (rapide ? dt / 1.8 : -dt / (P.rend ? 0.7 : 1.8)), 0, 1);
    P.fusee = borne(P.fusee + (rapide && J.auto.allure === 'fusee' ? dt / 2 : -dt / 2), 0, 1);
    const m = douce(P.mixte),
      f = douce(P.fusee),
      entre = k => NORMAL[k] + (LIEVRE[k] + (FUSEE[k] - LIEVRE[k]) * f - NORMAL[k]) * m,
      c = { acc: entre('acc'), frein: entre('coup'), secousse: entre('secousse') };
    if (P.v > 45 && c.frein < 15) c.frein = 15;
    if (P.rend) Object.assign(c, { frein: 10, secousse: 40 }); // le joueur attend : on ralentit franchement, sans à-coup
    lit(F, P.s, q);
    const v0 = q.v,
      r0 = q.vr,
      f0 = q.vf;
    lit(F, P.s + P.v * NORMAL.anticipe, q);
    q.v = Math.min(q.v, v0);
    q.vr = Math.min(q.vr, r0);
    q.vf = Math.min(q.vf, f0);
    q.vr += (q.vf - q.vr) * f;
    const vmax = Math.max(30, (J.options && J.options.vmax) || 130) / 3.6;
    let vT = Math.min(q.v, vmax);
    if (m > 0) vT += (Math.max(q.vr, vT) - vT) * m;
    P.cause = '';
    P.voulue = vT; // vitesse du fil, avant tout ce qui la réduit ; P.retient dit quoi (mesures du banc)
    P.retient = '';
    const lim = distancePrete();
    if (lim !== Infinity) {
      const v = Math.sqrt(2 * (m > 0.5 ? 7 : 1.8) * Math.max(0, lim - P.s - 30));
      if (v < vT) {
        vT = v;
        P.cause = P.retient = 'chargement';
      }
    }
    let a = borne((vT - P.v) * 2.4, -c.frein, c.acc / (1 + P.v / (m > 0.5 ? 120 : 30)));
    const feu = feuDevant(t);
    if (feu < 90) {
      P.retient = 'feu';
      a = Math.min(a, Math.max(-4.5, suitIDM(P.v, vT, feu, 0, c)));
      P.cause = P.v < 0.4 ? 'feu' : P.cause;
      P.attente = P.v < 0.4 ? P.attente + dt : P.attente;
    } else P.attente = 0;
    if (J.trafic && J.trafic.cede && P.ignore <= 0 && (m < 0.3 || P.v < 14)) {
      // en accéléré, on ne laisse passer qu'à petite allure (rond-point déjà occupé)
      const d = J.trafic.cede();
      if (d < 80) a = Math.min(a, Math.max(-4, suitIDM(P.v, Math.max(vT, 1), d, 0, c)));
      if (d < 80) P.retient = 'priorité';
      if (d < 6 && P.v < 0.5) P.cause = 'trafic'; // « on laisse passer »
    }
    const passage = m < 0.3 && P.ignore <= 0 && J.trafic && J.trafic.passage ? J.trafic.passage(F, P.s, P.v) : Infinity;
    if (passage < 90) {
      P.retient = 'piéton';
      a = Math.min(a, Math.max(-4.5, suitIDM(P.v, vT, passage, 0, c)));
      if (P.v < 0.6) P.cause = 'pieton'; // quelqu'un traverse
    }
    let serre = 0;
    if (J.trafic && J.trafic.devant && P.ignore <= 0) {
      const d = J.trafic.devant(F, P.s, Math.max(40, P.v * 4), m > 0.3);
      serre = d ? d.serre * (1 - m) : 0;
      if (d && d.vehicule) {
        // on ne freine fort que si la distance l'exige vraiment
        const utile = Math.max(0, P.v - d.v) ** 2 / (2 * Math.max(1, d.ecart - 1.5)),
          f = Math.max(-7, -Math.max(3.5, utile * 1.3), suitIDM(P.v, Math.max(vT, 1), d.ecart, d.v, c));
        if (f < a) {
          a = f;
          P.retient = 'véhicule';
          if (P.v < 0.5) P.cause = 'trafic';
        }
        // retenu derrière plus lent que soi : 5 s à la campagne, 14 s en ville, et il nous laisse passer
        const ville = reseau().R.drap[q.arc >> 1] & 1;
        if (P.retient === 'véhicule' && P.v < vT * 0.8 && d.v < vT * 0.85) P.derriere = (P.derriere || 0) + dt;
        else P.derriere = Math.max(0, (P.derriere || 0) - dt * 2);
        if (P.derriere > (ville ? 14 : 5)) {
          J.trafic.laissePasser?.(d.vehicule);
          P.derriere = 0;
        }
      }
    }
    a = Math.min(a, retientContact(F, dt));
    // croisement serré : un peu plus à droite ; chaussée plus large ou plus étroite que prévu : au milieu de la voie dessinée
    P.cible += (corrigeVoie(reseau().R, F, P.s + P.v * 0.7) - serre - P.cible) * Math.min(1, dt * 3);
    if (Math.abs(P.cible) < 0.004) P.cible = 0;
    // jamais bloqué : au bout de 3,5 s immobile sans raison, on demande aux gêneurs de se ranger ; à 6,5 s on repart quoi qu'il arrive
    P.ignore -= dt;
    if (P.v < 0.3 && vT > 1 && P.cause !== 'feu' && P.cause !== 'pieton') {
      if (P.bloque < 3.5 && P.bloque + dt >= 3.5) J.trafic?.ecarte?.(S.x, S.y, 30);
      P.bloque += dt;
      if (P.bloque > 6.5) {
        P.ignore = 6;
        P.bloque = 0;
      }
    } else P.bloque = 0;
    P.a += borne(a - P.a, -c.secousse * dt * (a < -3 ? 3 : 1), c.secousse * dt);
    P.v = Math.max(0, P.v + P.a * dt);
    if (P.v === 0 && P.a < 0) P.a = 0;
  }

  // ── à chaque image. Renvoie 'arrive', 'rendu' ou '' ──
  function maj(dt, t) {
    const F = P.fil;
    if (!F) return 'rendu';
    if (P.promene && !P.rend && F.longueur - P.s < Math.max(1500, P.v * 22) && !(P.echec > t)) {
      if (!prolonge()) P.echec = t + 4000;
      return maj2(dt, t);
    }
    return maj2(dt, t);
  }
  function maj2(dt, t) {
    const F = P.fil;
    vitesse(dt, t);
    const ds = P.v * dt;
    P.s = Math.min(F.longueur, P.s + ds);
    // retour en douceur sur la voie (écart latéral amorti selon la distance parcourue)
    if (P.dep || P.pente || P.cible) {
      const n = Math.max(1, Math.ceil(ds / 0.5)),
        h = ds / n,
        l = Math.max(4.5, P.v * 0.8);
      for (let i = 0; i < n; i++) {
        P.pente += ((-2 / l) * P.pente - (P.dep - P.cible) / (l * l)) * h;
        P.pente = borne(P.pente, -0.7, 0.7);
        P.dep += P.pente * h;
      }
      if (!P.cible && Math.abs(P.dep) < 0.005 && Math.abs(P.pente) < 0.002) P.dep = P.pente = 0;
    }
    lit(F, P.s, q);
    const h = Math.max(1, P.v * 0.13),
      cap = capMoyen(F, P.s - h, P.s + h) + Math.atan(P.pente); // cap moyen sur un quart de seconde : ni tremblement ni saccade
    S.x = q.x - Math.sin(q.cap) * P.dep;
    S.y = q.y + Math.cos(q.cap) * P.dep;
    {
      const e = tour(cap - S.cap),
        m = 2.4 * dt;
      S.cap += borne(e, -m, m);
    }
    S.v = P.v;
    S.dir = borne(Math.atan(q.k * 2.7) / 0.55, -1, 1);
    if (J.monde.hauteurEn) S.z = hauteurDouce(S, dt);
    S.courbure = q.k; // utile au roulis de la caisse et à la caméra
    if (P.rend && P.v <= P.vRend) return 'rendu';
    return F.longueur - P.s < 0.6 || (F.longueur - P.s < 4 && P.v < 0.15 && !P.promene) ? (P.promene ? 'rendu' : 'arrive') : '';
  }

  // Hauteur de la chaussée sans à-coup : aux raccords (entrée d'un pont, bord d'un bloc) le sol saute parfois de plusieurs décimètres.
  // La caisse suit alors une rampe ; au-delà de trois mètres c'est un autre niveau ou un téléport, on s'y pose directement.
  function hauteurDouce(S, dt) {
    const sol = J.monde.hauteurEn(S.x, S.y, P.sol ?? S.z),
      ecart = sol - S.z,
      m = (1.2 + 0.28 * P.v) * dt;
    P.sol = sol;
    return Math.abs(ecart) > 3 ? sol : S.z + borne(ecart, -m, m);
  }

  // Rendre la main : tout de suite à vitesse normale, après un ralentissement en douceur si l'on allait vite
  function rend() {
    const F = P.fil;
    if (!F) return true;
    lit(F, P.s, q);
    P.vRend = Math.max(q.v, 8) * 1.15;
    if (P.v <= P.vRend) return true;
    P.rend = true;
    return false;
  }

  // Points à charger d'avance le long de l'itinéraire : vingt-cinq secondes de route, plus loin encore en Fusée (un bloc de 2 km toutes les quinze secondes)
  function vise() {
    const F = P.fil,
      r = [];
    if (!F) return r;
    const v = Math.max(P.v, 12),
      fusee = J.auto.allure === 'fusee',
      bout = fusee && !(J.qualite && J.qualite.tactile) ? 4800 : 3600; // sur tablette, plus loin coûterait trop de mémoire
    for (const u of fusee ? [3, 7, 12, 18, 25, 34] : [3, 7, 12, 18, 25]) {
      const s = P.s + Math.min(bout, Math.max(u * v, u * (fusee ? 45 : 22)));
      if (s > F.longueur) {
        r.push([F.x[F.n - 1], F.y[F.n - 1]]);
        break;
      }
      const i = Math.round(s / DS);
      r.push([F.x[Math.min(F.n - 1, i)], F.y[Math.min(F.n - 1, i)]]);
      if (s >= P.s + bout) break;
    }
    return r;
  }

  // Direction du regard : un point devant sur la route, lissé, pour une caméra qui ne tremble pas
  function regard() {
    const F = P.fil,
      d = borne(P.v * 1.1, 6, 140),
      r = lit(F, P.s + d, {});
    return { x: r.x, y: r.y, cap: capMoyen(F, P.s - d * 0.1, P.s + d), rapide: P.mixte };
  }

  const restant = () => (P.fil ? Math.max(0, P.fil.longueur - P.s) : 0);
  function duree() {
    const F = P.fil;
    if (!F) return 0;
    if (!F.tps) {
      F.tps = cumule(F.v);
      F.tpsR = cumule(F.vr || F.v);
      F.tpsF = cumule(F.vf || F.v);
    }
    const i = Math.min(F.n - 1, Math.floor(P.s / DS)),
      T = { tortue: F.tps, lievre: F.tpsR, fusee: F.tpsF }[J.auto.allure] || F.tps;
    return T[F.n - 1] - T[i];
  }
  const cumule = v => {
    const T = new Float32Array(v.length);
    for (let i = 1; i < v.length; i++) T[i] = T[i - 1] + DS / Math.max(0.8, (v[i] + v[i - 1]) / 2);
    return T;
  };
  // Prochaine consigne à dire : rend l'étape quand il est temps de l'annoncer
  function annonce() {
    while (P.nEtape < P.etapes.length && P.etapes[P.nEtape].s < P.s - 5) P.nEtape++;
    const e = P.etapes[P.nEtape];
    if (!e || e.dit || e.type === 'arrivee' || e.s - P.s > Math.max(70, P.v * 6)) return null;
    e.dit = true;
    return e;
  }
  return {
    P,
    lance,
    maj,
    rend,
    vise,
    regard,
    restant,
    duree,
    annonce,
    prochaine: () => P.etapes[P.nEtape] || null,
    limite: () => (P.fil ? reseau().R.lim[lit(P.fil, P.s, q).arc >> 1] : 0),
  };
}
