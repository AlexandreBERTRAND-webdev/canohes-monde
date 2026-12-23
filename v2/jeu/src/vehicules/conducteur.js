// Conducteur : traduit les boutons de l'enfant en commandes de la voiture, avec l'aide à la conduite, la marche arrière automatique et le dégagement.
// Sans rendu : utilisé par voiture.js et par les essais Node.
import { creeGuide } from './guide.js';
const borne = (v, a, b) => (v < a ? a : v > b ? b : v);

export function creeConducteur(monde, voiture) {
  const guide = creeGuide(monde),
    cmd = { gaz: 0, frein: 0, dir: 0, main: 0, vmax: 90, recule: false };
  const etat = { poids: 0, mains: 0, suit: false, braque: 0, propose: false, cligno: 0, aide: null, degage: 0, coince: false, tarrete: 0, vAide: 99, sensDegage: 0 };

  // Un mur tout proche dans la trajectoire : on lève le pied avant de le toucher.
  function murDevant(e, F) {
    const v = Math.abs(e.v),
      portee = Math.min(34, 1.5 + v * 0.9);
    let cap = e.cap,
      x = e.x + Math.cos(cap) * F.av,
      y = e.y + Math.sin(cap) * F.av;
    const k = v > 1 ? e.r / v : 0;
    for (let s = 1; s <= portee; s++) {
      cap += k;
      x += Math.cos(cap);
      y += Math.sin(cap);
      if (voiture.obst(x, y)) return s;
    }
    return 0;
  }

  // Le volant est à l'enfant, partout et toujours : dès qu'il y touche, l'aide ne tourne plus rien (consigne d'alex du 23/12/2026).
  // Mains lâchées : si la voiture est bien dans l'axe de sa route, elle se met à la suivre, et continue tant qu'il ne retouche pas au volant.
  function direction(dt, e, u, aide) {
    if (Math.abs(u) >= 0.06) {
      etat.poids = 0;
      etat.suit = false;
      etat.mains = 0.4;
      return u;
    }
    etat.mains = Math.max(0, (etat.mains || 0) - dt);
    const dehors = aide ? Math.abs(aide.lat - decalageAxe(aide)) - aide.l / 2 : 9,
      ecart = aide ? Math.abs(aide.ecart) : 9;
    etat.suit = etat.suit ? dehors < 2.5 && ecart < 1.4 : !etat.mains && e.surRoute && dehors < 0 && ecart < 0.4;
    etat.poids = etat.suit ? Math.min(1, etat.poids + dt * 2.6) : 0;
    return etat.suit ? borne(aide.courbure / voiture.courbureMax(), -1, 1) * etat.poids : u;
  }
  function decalageAxe(a) {
    const L = a.ligne,
      i = Math.min(L.n - 2, Math.floor(a.i)),
      dx = L.X[i + 1] - L.X[i],
      dy = L.Y[i + 1] - L.Y[i],
      d = Math.hypot(dx, dy) || 1;
    return ((L.CX[i] - L.X[i]) * -dy + (L.CY[i] - L.Y[i]) * dx) / d;
  }

  // Coincé contre un mur : petite marche arrière toute seule, en braquant pour repartir vers la route.
  function degagement(dt, e, entrees) {
    if (etat.degage > 0) {
      etat.degage -= dt;
      cmd.gaz = 0;
      cmd.frein = 0.75;
      cmd.recule = true;
      cmd.dir = etat.sensDegage;
      cmd.main = 0;
      if (etat.degage <= 0) {
        e.bloque = Math.max(0, e.bloque - 0.5);
        etat.coule = 0.7;
      }
      return true;
    }
    if (etat.coule > 0) {
      etat.coule -= dt;
      cmd.dir = -etat.sensDegage * 0.8;
      return true;
    }
    if (e.bloque > 1.1 && entrees.gaz > 0.3 && e.contact > 0.2 && !etat.epuise) {
      const q = guide.trouve(e.x, e.y, e.z, e.cap),
        vers = q ? Math.atan2(q.q.y - e.y, q.q.x - e.x) - e.cap : 0,
        s = Math.sin(vers);
      etat.sensDegage = Math.abs(s) > 0.15 && q.q.d > 1.5 ? -Math.sign(s) : -(e.dir ? Math.sign(e.dir) : 1);
      etat.degage = 1.35;
      // tant que la voiture pivote d'une manoeuvre à l'autre, elle finira par passer : on ne compte que les essais sans progrès
      if (etat.capEssai === undefined || !etat.essais || Math.abs(Math.sin((e.cap - etat.capEssai) / 2)) > 0.09) {
        etat.essais = 1;
        etat.capEssai = e.cap;
      } else etat.essais++;
      etat.tours = (etat.tours || 0) + 1;
      if (etat.essais > 3 || etat.tours > 9) etat.epuise = true;
      return true;
    }
    return false;
  }

  // De quel côté faire demi-tour (+1 gauche, -1 droite) : le plus plat et le plus dégagé.
  function coteLibre(e) {
    const note = cote => {
      let n = 0;
      for (const [av, lat] of [
        [3, 3],
        [5, 5],
        [2, 7],
        [6, 2],
      ]) {
        const x = e.x + Math.cos(e.cap) * av - Math.sin(e.cap) * lat * cote,
          y = e.y + Math.sin(e.cap) * av + Math.cos(e.cap) * lat * cote;
        n += voiture.obst(x, y) ? 3 : Math.min(3, Math.abs(monde.solEn(x, y) - e.z));
      }
      return n;
    };
    return note(-1) < note(1) - 0.3 ? -1 : 1;
  }

  // Impasse fermée par un mur : manoeuvre de demi-tour toute seule (avance en braquant, recule en contre-braquant, jusqu'à repartir dans l'autre sens).
  function demiTour(dt, e, F, aide, entrees) {
    const d = etat.demi;
    if (!d) {
      if (aide && aide.bout < 7 && e.v < 1.6 && e.contact > 0.2 && entrees.gaz > 0.3 && !etat.epuise) {
        etat.attente = (etat.attente || 0) + dt;
        if (etat.attente > 0.5)
          etat.demi = { vers: e.cap + Math.PI, cote: coteLibre(e), phase: 1, t: 0, tout: 0, x: e.x, y: e.y, z: e.z, vu: 0, cap: e.cap };
      } else etat.attente = 0;
      return false;
    }
    d.t += dt;
    d.tout += dt;
    const reste = Math.atan2(Math.sin(d.vers - e.cap), Math.cos(d.vers - e.cap)),
      c = Math.cos(e.cap),
      s = Math.sin(e.cap),
      nez = d.phase > 0 ? F.long / 2 + 1.1 : -F.long / 2 - 1.1;
    // coincée en travers de l'impasse ou partie dans le talus : on n'insiste pas, elle sera reposée un peu avant, dans l'autre sens
    let perdue = d.tout > 14 || Math.hypot(e.x - d.x, e.y - d.y) > 14 || Math.abs(e.z - d.z) > 2.5;
    if (d.tout - d.vu > 3.5) {
      perdue ||= Math.abs(e.cap - d.cap) < 0.4;
      d.vu = d.tout;
      d.cap = e.cap;
    }
    if (perdue) {
      etat.demi = null;
      etat.epuise = true;
      etat.capSecours = d.vers;
      return false;
    }
    if (Math.abs(reste) < 0.45 || entrees.gaz < 0.3 || entrees.frein > 0.3) {
      etat.demi = null;
      guide.oublie();
      return false;
    }
    const nx = e.x + c * nez - d.x,
      ny = e.y + s * nez - d.y,
      loin = Math.hypot(nx, ny) > 7.5 && (nx * c + ny * s) * d.phase > 0, // on s'éloigne encore du bout de la route
      mur = voiture.obst(e.x + c * nez, e.y + s * nez);
    if (d.t > 0.6 && (mur || loin || e.contact > 0.4 || d.t > 3.2)) {
      d.phase = -d.phase;
      d.t = 0;
    }
    cmd.main = 0;
    cmd.dir = d.phase * d.cote;
    cmd.recule = d.phase < 0;
    cmd.gaz = d.phase > 0 ? 0.5 : 0;
    cmd.frein = d.phase < 0 ? 1 : 0;
    etat.vAide = 3.4;
    e.bloque = 0;
    return true;
  }

  // Dans un champ derrière un mur ou une haie : il bute, recule, rebute. Au bout de 4 s de lutte en tout, le bouton de retour se signale ; lui seul décide.
  function galere(dt, e, entrees) {
    if (e.surRoute || entrees.gaz <= 0.3) etat.lutte = 0;
    else if (e.contact > 0.4 || Math.abs(e.v) < 1.2) etat.lutte = (etat.lutte || 0) + dt;
    else etat.lutte = Math.max(0, (etat.lutte || 0) - dt * 0.2);
    return etat.lutte > 4;
  }

  // À chaque image. entrees : J.entrees ; opt : { vmax, aide, gazAuto } ; auto : le pilote automatique écrit les commandes, on ne corrige rien.
  function maj(dt, entrees, opt, auto) {
    const e = voiture.etat,
      F = voiture.fiche;
    cmd.vmax = opt.vmax || 90;
    cmd.gaz = borne(entrees.gaz, 0, 1);
    cmd.frein = borne(entrees.frein, 0, 1);
    cmd.dir = borne(entrees.dir, -1, 1);
    cmd.main = entrees.main || 0;
    // marche arrière : frein maintenu un instant après l'arrêt
    etat.tarrete = Math.abs(e.v) < 0.35 ? etat.tarrete + dt : 0;
    if (cmd.frein > 0.3 && (etat.tarrete > (opt.gazAuto ? 0.7 : 0.28) || e.v < -0.3)) cmd.recule = true;
    else if (cmd.frein <= 0.3) cmd.recule = false;
    if (cmd.recule && cmd.frein <= 0.3) cmd.recule = false;
    let a = null;
    etat.vAide = 99;
    etat.aide = null;
    const actif = opt.aide !== false && !auto && e.v > -0.3 && !cmd.recule && !e.enLair;
    const envie = Math.abs(cmd.dir) > 0.4 ? Math.sign(cmd.dir) : 0;
    if (actif && !etat.demi) {
      a = guide.maj(dt, e, envie);
      etat.aide = a;
    } else guide.oublie();
    if (!auto) cmd.dir = direction(dt, e, cmd.dir, actif ? a : null);
    if (actif) {
      // Sur sa route : on ralentit avant un virage. Il tourne fort à grande vitesse : on lève le pied, pour que la voiture tourne vraiment. Hors de la route : rien.
      const tenu = Math.abs(entrees.dir) >= 0.06;
      if (a && (e.surRoute || etat.suit)) etat.vAide = tenu ? a.vVirage : Math.max(a.v, Math.min(a.vVirage, 4)); // au bout d'une route, on continue doucement dans l'herbe
      etat.braque = Math.abs(entrees.dir) > 0.6 ? (etat.braque || 0) + dt : 0;
      if (etat.braque > 0.3 && e.v > 11) etat.vAide = Math.min(etat.vAide, Math.max(11, e.v - 1.2));
      if (++etat.n % 4 === 0) {
        const s = murDevant(e, F);
        etat.mur = s ? Math.sqrt(4 + 2 * 5 * Math.max(0, s - 2.5)) : 99;
      }
      etat.vAide = Math.min(etat.vAide, etat.mur || 99);
    }
    if (auto || opt.aide === false) etat.demi = null;
    else if (demiTour(dt, e, F, a, entrees)) return cmd;
    if (!auto && !degagement(dt, e, entrees)) {
      if (entrees.gaz <= 0.3 || e.v > 3) {
        etat.essais = 0;
        etat.tours = 0;
        etat.epuise = false;
      }
    }
    etat.propose = !auto && galere(dt, e, entrees);
    etat.coince = e.bloque > 3 || !!etat.epuise;
    // clignotant : virage annoncé par le guide, ou volant bien tourné à petite vitesse
    const c = a && a.tourne ? a.tourne : Math.abs(entrees.dir) > 0.5 && Math.abs(e.v) < 12 && Math.abs(e.v) > 0.5 ? Math.sign(entrees.dir) : 0;
    etat.clignoT = c && !a?.anneau ? 0.9 : Math.max(0, (etat.clignoT || 0) - dt);
    if (c && !a?.anneau) etat.cligno = c;
    else if (!etat.clignoT) etat.cligno = 0;
    return cmd;
  }
  // Après une remise sur la route : on repart de zéro.
  function oublie() {
    guide.oublie();
    Object.assign(etat, {
      poids: 0,
      mains: 0,
      suit: false,
      braque: 0,
      propose: false,
      degage: 0,
      coule: 0,
      essais: 0,
      tours: 0,
      epuise: false,
      lutte: 0,
      coince: false,
      demi: null,
      capSecours: null,
      attente: 0,
      cligno: 0,
      clignoT: 0,
    });
  }
  /** D'où repartir après un blocage : la place de la voiture, tournée vers la sortie si c'était une impasse. */
  const repere = () => {
    const { x, y, z, cap } = voiture.etat;
    return { x, y, z, cap: etat.capSecours ?? cap };
  };
  etat.n = 0;
  return { maj, oublie, repere, etat, cmd, guide, aide: () => ({ v: etat.vAide }) };
}
