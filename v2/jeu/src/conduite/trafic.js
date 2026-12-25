// Domaine Conduite automatique : les autres. Voitures, bus et camions qui roulent sur les vraies routes autour du joueur, piétons, trains.
// J.trafic = { vehicules, devant(fil, s, portee), cede() (mètres avant l'arrêt pour laisser passer, ou Infinity),
//              feu(x, y, cap, t) → 'vert'|'orange'|'rouge', ecarte(x, y, r), touche(x, y, cap), proche(x, y, r) }
import { lit, voie, projetteFil, capMoyen, DS } from './fil.js';
import { creeNaissances, GENRES } from './naissances.js';
import { creeVue } from './vue.js';
import { creeStationnement } from './stationne.js';
import { creeTraversees } from './traversees.js';
import { creeAffichage } from './trafic_affichage.js';
import { creePietons } from './pietons.js';
import { creeTrains } from './trains.js';
import { creePriorites } from './priorites.js';

const borne = (v, a, b) => (v < a ? a : v > b ? b : v);

export function init(J) {
  const V = [],
    T = (J.trafic = { vehicules: V, actif: true, ...feux() }),
    r0 = {},
    hasard = Math.random;
  const vue = creeVue(J);
  let affichage = null,
    pietons = null,
    trains = null,
    naissances = null,
    gares = null,
    traversees = null,
    R = null,
    prochain = 0,
    premier = true;
  J.reseau.charge?.then(() => {
    if (!J.reseau.pret) return;
    R = J.reseau.R;
    naissances = creeNaissances(J, V, vue, hasard);
    gares = creeStationnement(J, R, V, hasard);
    traversees = creeTraversees(J, R, V, hasard);
    affichage = creeAffichage(J, GENRES, 48, vue);
    pietons = creePietons(J, hasard, vue, traversees);
    trains = creeTrains(J, R);
    T.pietons = pietons;
    T.trains = trains;
    T.traversees = traversees;
  });

  // ── qui est devant ? Sert au trafic et au pilote automatique du joueur ──
  // `dep` : écart latéral de celui qui regarde par rapport au fil
  // `presse` : en accéléré, ceux qui roulent dans le même sens se rangent d'eux-mêmes ; on ne freine que pour celui qui n'a pas eu le temps
  function gene(F, s, moi, long, loin, x, y, cap, dep = 0, presse = false) {
    let ecart = Infinity,
      v = 0,
      qui = null,
      serre = 0;
    const S = J.joueur,
      demi = (moi ? moi.larg : 1.8) / 2,
      cc = Math.cos(cap),
      sc = Math.sin(cap),
      voit = (o, ox, oy, oc, ov, ol, ow) => {
        const dx = ox - x,
          dy = oy - y;
        if (dx * dx + dy * dy > (loin + ol) ** 2 || dx * cc + dy * sc < -2) return;
        const r = projetteFil(F, ox, oy, s + loin / 2, loin / 2 + 6);
        if (r.s < s) return;
        r.lateral -= dep;
        const c = Math.cos(oc - F.cap[Math.min(F.n - 1, Math.max(0, Math.round(r.s / DS)))]),
          lim = c > 0.7 ? demi + ow / 2 + (o.place?.immobile ? 0.05 : 0.25) : c < -0.7 ? 0.7 : (ol / 2) * Math.sqrt(1 - c * c) + demi + 0.2;
        // croisement serré : chacun se décale un peu à droite
        if (c < -0.7 && r.lateral > -0.3 && r.s - s < (ov + 8) * 2.5) serre = Math.max(serre, demi + ow / 2 + 0.35 - r.lateral);
        if (Math.abs(r.lateral) > lim || (presse && c > 0.2 && r.s - s > 12 + S.v * 0.55)) return;
        const e = r.s - s - long / 2 - (Math.abs(c) > 0.7 ? ol / 2 : 1.2),
          travers = ov * Math.sqrt(1 - c * c);
        if (travers > 1.5 && Math.abs(c) < 0.7 && (2 * lim) / travers + 0.5 < e / Math.max(3, moi ? moi.v : S.v)) return; // il sera passé avant nous
        if (e < ecart) {
          ecart = e;
          v = ov * Math.max(0, c);
          qui = o;
        }
      };
    for (const o of V) if (o !== moi) voit(o, o.x, o.y, o.cap, o.v, o.long, o.larg);
    if (moi && S.mode === 'voiture') voit(S, S.x, S.y, S.cap, S.v, 4.4, 1.8);
    if (pietons) for (const p of pietons.liste) if (p.dehors && !p.trav) voit(p, p.x, p.y, p.cap, 0, 0.8, 0.9);
    serre = borne(serre * 0.6, 0, 1);
    return qui || serre ? { ecart, v, vehicule: qui, serre } : null;
  }
  T.devant = (F, s, loin, presse) => {
    const S = J.joueur;
    return gene(F, s, null, 4.4, Math.min(loin, 140), S.x, S.y, S.cap, J.auto.voiture?.P?.dep || 0, presse);
  };

  // Priorités aux croisements : distance où le joueur doit s'arrêter pour laisser passer, sinon Infinity
  const priorites = creePriorites(J, V);
  T.cede = () => priorites.joueur.arretA;
  T.passage = (F, s, v) => (traversees ? traversees.arret(F, s, v, 2.2) : Infinity);
  T.ecarte = (x, y, r = 25) => {
    for (const o of V) if (Math.hypot(o.x - x, o.y - y) < r) o.range = 9;
  };
  /** Le joueur est retenu depuis un moment derrière o : o se range à droite et le laisse passer, comme un tracteur poli. */
  T.laissePasser = o => {
    if (!(o.range > 0) && Math.cos(o.cap - J.joueur.cap) > 0.5) o.range = 8;
  };
  /** o barre la route du joueur : il s'écarte franchement ; s'il n'y arrive pas, on l'oublie plutôt que de le traverser. */
  T.pousse = (o, assez) => {
    if (assez) V.splice(V.indexOf(o), 1);
    else o.pousse = 1.5;
  };
  T.proche = (x, y, r = 30) => V.filter(o => Math.hypot(o.x - x, o.y - y) < r);
  // Deux rectangles { x, y, cap, long, larg } se touchent-ils ? On essaie les axes de chacun.
  function mord(p, o) {
    const dx = o.x - p.x,
      dy = o.y - p.y;
    if (Math.abs(dx) + Math.abs(dy) > 16) return false;
    const co = Math.abs(Math.cos(o.cap - p.cap)),
      so = Math.abs(Math.sin(o.cap - p.cap)),
      separe = (axe, a, b) =>
        Math.abs(dx * Math.cos(axe) + dy * Math.sin(axe)) > (a.long + b.long * co + b.larg * so) / 2 ||
        Math.abs(-dx * Math.sin(axe) + dy * Math.cos(axe)) > (a.larg + b.larg * co + b.long * so) / 2;
    return !separe(p.cap, p, o) && !separe(o.cap, o, p);
  }
  // Un véhicule touche-t-il un rectangle (long, larg) posé en x, y ?
  T.touche = (x, y, cap, long = 4.2, larg = 1.75) =>
    V.find(o => !(o.z !== undefined && Math.abs(o.z - J.joueur.z) > 3) && mord({ x, y, cap, long, larg }, o)) || null;
  /** Dans un instant, o toucherait-il la voiture du joueur en avançant ? Alors il s'arrête, même s'il se croit coincé. */
  const bas = { x: 0, y: 0, cap: 0, long: 0, larg: 0 };
  function butte(o) {
    const S = J.joueur;
    if (S.mode !== 'voiture' || o.v > 18 || Math.abs(o.x - S.x) + Math.abs(o.y - S.y) > 24 + o.v) return false;
    const d = 0.45 + Math.max(o.v * 0.6, (o.v * o.v) / 13); // jamais moins que la distance de freinage
    Object.assign(bas, { x: o.x + Math.cos(o.cap) * d, y: o.y + Math.sin(o.cap) * d, cap: o.cap, long: o.long, larg: o.larg });
    if (Math.hypot(bas.x - S.x, bas.y - S.y) > Math.hypot(o.x - S.x, o.y - S.y)) return false; // il s'éloigne déjà
    return Math.abs((o.z ?? S.z) - S.z) < 3 && mord({ x: S.x, y: S.y, cap: S.cap, long: 4.2, larg: 1.75 }, bas);
  }

  // ── un véhicule, à chaque image : il décide de son accélération, puis avance le long de son fil ──
  function accelere(o, dt, t) {
    const S = J.joueur,
      F = o.F,
      acc = o.genre.acc,
      vT = Math.max(1.5, Math.min(lit(F, o.s, r0).v, lit(F, o.s + o.v * 0.4, r0).v) * o.genre.v * o.rythme);
    const suit = (ecart, vd) => {
      const but = 2.2 + o.v * 1.3 + (o.v * (o.v - vd)) / (2 * Math.sqrt(acc * 2.5));
      return acc * (1 - (o.v / vT) ** 4 - (Math.max(1.8, but) / Math.max(0.3, ecart)) ** 2);
    };
    let a = o.v > vT ? Math.max(-3, (vT - o.v) * 1.5) : acc * (1 - (o.v / vT) ** 2);
    o.serre = 0;
    if (o.fige > 0) o.fige -= dt;
    if (butte(o)) return -7;
    if (o.fige > 0) return a;
    const g = gene(F, o.s, o, o.long, Math.max(16, o.v * 3.2 + 8), o.x, o.y, o.cap);
    if (g) o.serre = g.serre;
    if (g && g.vehicule) {
      a = Math.min(a, suit(g.ecart, g.v));
      o.bloque = o.v < 0.3 ? (o.bloque || 0) + dt : 0;
      if (o.bloque > 7 && g.vehicule !== S) {
        o.fige = 3;
        o.bloque = 0;
      }
    } else o.bloque = 0;
    if (o.arretA < 60) a = Math.min(a, suit(o.arretA, 0));
    if (o.place && o.place.stop < 60) a = Math.min(a, suit(o.place.stop, 0));
    const passage = traversees.arret(F, o.s, o.v, o.long / 2);
    if (passage < 60) a = Math.min(a, suit(passage, 0));
    const feu = feuDevant(o, t);
    return feu < 60 ? Math.min(a, suit(feu, 0)) : a;
  }
  function feuDevant(o, t) {
    for (const f of o.F.arrets) {
      const d = f.s - o.s;
      if (f.type !== 0 || d < 0) continue;
      if (d > 60) break;
      const cap = o.F.cap[Math.min(o.F.n - 1, Math.round(f.s / DS))];
      return T.feu(f.x, f.y, cap, t) !== 'vert' && d > (o.v * o.v) / 7 - 2 ? d : Infinity;
    }
    return Infinity;
  }
  // Décalage voulu par rapport à la voie : au bord pour laisser filer le joueur pressé (même sens, ou en face dans une rue étroite),
  // un peu à droite pour un croisement serré
  function decalage(o, arc) {
    const S = J.joueur,
      w = R.larg[arc >> 1] / 10,
      files = R.sens[arc >> 1] === 1 ? 1 : voie(R, arc).files;
    let range = o.range > 0;
    if (!range && J.auto.actif && J.auto.rapide) {
      const c = Math.cos(S.cap - o.cap),
        devant = (o.x - S.x) * Math.cos(S.cap) + (o.y - S.y) * Math.sin(S.cap);
      range = (c > 0.2 && devant > -12) || (c < -0.2 && w < 5.6 && devant > -4 && devant < 160);
    }
    if (range && files > 1) return o.gauche ? -voie(R, arc).file : 0; // deux files : il suffit de libérer celle de gauche
    return range ? -(w / 2 + 1.35 + (o.larg - 1.8) * 0.7 - borne(w / 4, 0.3, 4)) : (o.place?.bord || 0) - o.serre;
  }
  // Dernière sécurité : un véhicule dont la caisse mord sur la trajectoire du joueur s'en écarte de côté, franchement quand le joueur est en
  // accéléré, de quelques décimètres sinon. o.fuite est un déplacement (x, y) ajouté à sa place sur son propre fil.
  function esquive(o, dt, P) {
    if (o.pousse > 0) o.pousse -= dt;
    const f = o.fuite,
      vite = J.auto.rapide || o.pousse > 0 || !!(P && P.ignore > 0), // pressé, ou décidé à sortir d'un embouteillage
      m = P && P.fil && !(Math.abs(o.z - J.joueur.z) > 4) ? empiete(o, P, vite) : null,
      but = m ? [-Math.sin(m.cap) * m.ecart, Math.cos(m.cap) * m.ecart] : [0, 0],
      pas = (vite ? 6.5 : 1.4) * dt;
    for (const k of [0, 1]) f[k] += borne(but[k] - f[k], -pas, pas);
  }
  // De combien (en mètres, signé) o doit se pousser pour laisser passer le joueur, ou null
  function empiete(o, P, vite) {
    const S = J.joueur,
      loin = vite ? Math.max(40, S.v * 2.5) : Math.max(12, S.v * 1.6),
      x = o.x - o.fuite[0],
      y = o.y - o.fuite[1];
    if (Math.hypot(x - S.x, y - S.y) > loin + o.long) return null;
    const r = projetteFil(P.fil, x, y, P.s + loin / 2 - 4, loin / 2 + 4);
    r.lateral -= P.dep || 0;
    const c = Math.cos(o.cap - r.cap),
      demi = (Math.abs(c) * o.larg + Math.sqrt(1 - c * c) * o.long) / 2,
      manque = 0.9 + demi + (vite ? 0.4 : 0.15) - Math.abs(r.lateral),
      flanc = Math.abs(r.s - P.s) < o.long / 2 + 2.7,
      travers = o.v < 0.6 && c < 0.97; // arrêté de biais, le nez dans notre chemin (entrée de rond-point)
    // à vitesse normale, celui qui roule devant nous garde sa place ; celui qui se rabat à notre hauteur s'écarte et nous laisse filer
    if (manque <= 0 || r.d > demi + 3 || !(vite || flanc || travers || c < 0.7)) return null;
    if (flanc && c > 0) o.arretA = 0;
    const cote = Math.abs(r.lateral) > 0.4 ? Math.sign(r.lateral) : c > 0 ? -1 : 1;
    return { cap: r.cap, ecart: cote * Math.min(manque, vite ? 4 : flanc ? 1.6 : travers ? 1.2 : 0.6) };
  }
  /** Clignotant : le prochain carrefour où l'on tourne (la voiture qui se gare a déjà réglé le sien). */
  function clignote(o) {
    if (o.gare) return;
    o.cligno = o.range > 0 ? -1 : 0; // il se range à droite pour laisser passer
    if (o.cligno) return;
    for (const u of o.F.tournants) {
      const d = u.s - o.s;
      if (d < -6) continue;
      if (d < Math.max(28, o.v * 3)) o.cligno = u.sens;
      return;
    }
  }
  function avance(o, dt, t) {
    const F = o.F;
    clignote(o);
    o.place = gares.maj(o, dt);
    if (o.place?.immobile) {
      o.v = o.a = 0;
      o.age += dt;
      o.dep += borne(o.place.bord - o.dep, -0.8 * dt, 0.8 * dt); // finit de se ranger
      place(o);
      return;
    }
    // loin du joueur, une décision toutes les trois images suffit (le mouvement, lui, est calculé à chaque image)
    const loin = Math.hypot(o.x - J.joueur.x, o.y - J.joueur.y),
      tous = loin > 70 && !J.auto.rapide ? 3 : 1;
    if (o.voulu === undefined || o.passe % tous === 0) o.voulu = accelere(o, dt * tous, t);
    let a = o.voulu;
    if (o.range > 0) o.range -= dt;
    const bord = decalage(o, lit(F, o.s, r0).arc);
    if (!o.age && J.auto.rapide) o.dep = bord; // né pendant l'accéléré : déjà rangé
    const presse = bord < -1 && (!o.place || o.range > 0) && !(o.gauche && bord > -3.6);
    if (presse) a = Math.min(a, (6 - o.v) * 1.2);
    o.a += borne(a - o.a, (a < -6 ? -40 : -14) * dt, 5 * dt); // freinage d'urgence : tout de suite
    o.v = Math.max(0, o.v + o.a * dt);
    if (!o.v && o.a < 0) o.a = 0;
    const ds = o.v * dt,
      cote = presse ? Math.max(ds, 6 * dt) : ds, // le joueur pressé arrive : on se range vite, même presque à l'arrêt
      l = Math.max(5, o.v * 0.9);
    o.s += ds;
    o.pente = borne(o.pente + ((-2 / l) * o.pente - (o.dep - bord) / (l * l)) * cote, -0.45, 0.45);
    o.dep += o.pente * cote;
    if (o.choc) {
      o.choc *= Math.exp(-dt * 4);
      o.dep += o.choc * dt;
      if (Math.abs(o.choc) < 0.05) o.choc = 0;
    }
    place(o);
    o.cap = capMoyen(F, o.s - o.long * 0.3, o.s + o.long * 0.3) + Math.atan(o.pente);
    o.virage = lit(F, o.s + Math.max(3, o.v * 0.5), r0).k; // courbure à venir : roues braquées et clignotant
    o.age += dt;
    const pas = loin < 60 ? 1 : loin < 160 ? 2 : 4;
    if (++o.passe % pas === 0 || o.z === undefined) pose(o, pas > 1 ? dt * 2 : dt);
  }
  function place(o) {
    lit(o.F, o.s, r0);
    o.x = r0.x - Math.sin(r0.cap) * o.dep + o.fuite[0];
    o.y = r0.y + Math.cos(r0.cap) * o.dep + o.fuite[1];
  }
  // Hauteur et assiette : la route sous le milieu, l'avant et l'arrière
  function pose(o, dt) {
    const h = o.long * 0.35,
      dx = Math.cos(o.cap) * h,
      dy = Math.sin(o.cap) * h,
      z = J.monde.hauteurEn(o.x, o.y, o.z),
      av = J.monde.hauteurEn(o.x + dx, o.y + dy, z),
      ar = J.monde.hauteurEn(o.x - dx, o.y - dy, z);
    o.z = o.z === undefined ? z : o.z + (z - o.z) * Math.min(1, dt * 14);
    o.tangage += (borne(Math.atan2(av - ar, 2 * h), -0.3, 0.3) - o.tangage) * Math.min(1, dt * 8);
  }
  function choc() {
    const S = J.joueur;
    if (S.mode !== 'voiture') return;
    const o = T.touche(S.x, S.y, S.cap);
    if (!o) return;
    const lat = -(S.x - o.x) * -Math.sin(o.cap) - (S.y - o.y) * Math.cos(o.cap),
      f = Math.min(6, Math.abs(S.v - o.v * Math.cos(S.cap - o.cap)));
    o.choc = (lat >= 0 ? 1 : -1) * (1 + f * 0.5);
    o.v *= 0.6;
    o.range = Math.max(o.range || 0, 3);
    if (f > 1.5 && !(o.dernierChoc > performance.now())) {
      o.dernierChoc = performance.now() + 1500;
      J.bus.emet('choc', { force: Math.min(1, f / 10), vehicule: o.genre.id });
    }
  }

  /** Faut-il l'oublier ? Trop loin, sur un bloc parti, ou en trop : seulement si cela ne se voit pas. */
  function oublie(o, but) {
    const S = J.joueur,
      d = Math.hypot(o.x - S.x, o.y - S.y),
      devant = (o.x - S.x) * Math.cos(S.cap) + (o.y - S.y) * Math.sin(S.cap),
      b = J.monde.blocEn(o.x, o.y);
    if (!b || !b.pret || d > naissances.portee + 60 + S.v * 2.6) return true;
    const trop = (devant < 0 && d > 150) || d > naissances.rayon() + 60 || (V.length > but && d > 60),
      auBout = o.F.longueur - o.s < 45;
    if (!trop && !auBout) return false; // le cas de presque tous : inutile de chercher si on le voit
    const vu = d < naissances.portee && vue.visible(o.x, o.y, o.z);
    if (!vu && trop) return true;
    return auBout && !naissances.prolonge(o) && (!vu || o.F.longueur - o.s < 3);
  }

  T.maj = (dt, t) => {
    if (!R || !T.actif) return;
    vue.cadre();
    naissances.regarde(t);
    const S = J.joueur,
      but = naissances.nombre(),
      P = J.auto.actif && J.auto.voiture && S.mode === 'voiture' ? J.auto.voiture.P : null;
    priorites.maj(dt, t, P && P.fil, P && P.s);
    for (let i = V.length - 1; i >= 0; i--) {
      const o = V[i];
      if (oublie(o, but)) {
        V.splice(i, 1);
        continue;
      }
      if (P || o.fuite[0] || o.fuite[1]) esquive(o, dt, P);
      avance(o, dt, t);
    }
    if (premier) {
      // tout le monde d'un coup à l'arrivée quelque part ; si le paysage n'est pas encore là, on repasse un peu plus tard au lieu d'insister à chaque image
      if (t > prochain) {
        for (let k = 0, rates = 0; V.length < but && k < but * 2 && rates < 25; k++) rates = naissances.nait(true) ? 0 : rates + 1;
        premier = !V.length && but > 0;
        prochain = t + 200;
      }
    } else if (t > prochain && V.length < but && !(J.travail > 3)) {
      prochain = t + (S.v > 40 ? 50 : 90);
      naissances.nait(false);
    }
    choc();
    if (pietons) pietons.maj(dt, t);
    if (trains) trains.maj(dt, t);
    if (affichage) affichage.maj(V, dt);
  };
  const repart = () => {
    V.length = 0;
    premier = true;
    prochain = 0;
  };
  J.bus.ecoute('teleport', () => {
    repart();
    if (pietons) pietons.vide();
  });
  // le choix du menu se voit en fermant le menu : sans cela, « Aucune » laissait rouler toutes les voitures à moins de soixante mètres
  J.bus.ecoute('option', ({ cle }) => cle === 'trafic' && repart());
}

// ── feux tricolores : un cycle commun par carrefour, calculé et non stocké, pour que l'affichage et les conducteurs voient la même chose ──
function feux() {
  const axes = new Map(),
    VERT = 11,
    ORANGE = 2.5,
    ROUGE = 1.5,
    CYCLE = 2 * (VERT + ORANGE + ROUGE);
  return {
    feu(x, y, cap, t = performance.now()) {
      const i = Math.floor(x / 45),
        j = Math.floor(y / 45);
      let k = null;
      for (let a = -1; a <= 1 && !k; a++)
        for (let b = -1; b <= 1; b++) {
          const c = axes.get((i + a) * 1e6 + j + b);
          if (c && Math.hypot(c.x - x, c.y - y) < 45) {
            k = c;
            break;
          }
        }
      if (!k) {
        k = { x, y, cap };
        axes.set(i * 1e6 + j, k);
      }
      const dec = Math.abs(Math.sin(k.x * 0.013 + k.y * 0.017)) * CYCLE,
        u = (t / 1000 + dec) % CYCLE,
        moitie = Math.abs(Math.cos(cap - k.cap)) > 0.7 ? u : (u + CYCLE / 2) % CYCLE;
      return moitie < VERT ? 'vert' : moitie < VERT + ORANGE ? 'orange' : 'rouge';
    },
  };
}
export const maj = (J, dt, t) => J.trafic?.maj?.(dt, t + (J.decalage || 0));
