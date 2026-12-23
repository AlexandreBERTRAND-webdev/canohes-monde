// Conducteur : traduit les boutons de l'enfant en commandes de la voiture, avec l'aide à la conduite, la marche arrière automatique et le dégagement.
// Sans rendu : utilisé par voiture.js et par les essais Node.
import { creeGuide } from './guide.js';
const borne = (v, a, b) => (v < a ? a : v > b ? b : v);

export function creeConducteur(monde, voiture) {
  const guide = creeGuide(monde),
    cmd = { gaz: 0, frein: 0, dir: 0, main: 0, vmax: 90, recule: false };
  const etat = { poids: 0, insiste: 0, libre: 0, cligno: 0, aide: null, degage: 0, coince: false, tarrete: 0, vAide: 99, sensDegage: 0 };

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

  // Mélange de la direction de l'enfant et de celle du guide.
  function direction(dt, e, u, aide) {
    if (!aide) {
      etat.poids = Math.max(0, etat.poids - dt * 4);
      etat.insiste = 0;
      etat.libre = Math.max(0, etat.libre - dt);
      return retour(dt, e, u);
    }
    const kmax = voiture.courbureMax(),
      dg = borne(aide.courbure / kmax, -1, 1),
      v = Math.max(4, e.v),
      l = aide.l / 2;
    // où sera la voiture dans 0,8 s si on obéit à l'enfant ?
    const T = 0.8,
      lat = aide.lat + v * Math.sin(aide.ecart) * T + 0.5 * (u * kmax - courbeLigne(aide)) * v * v * T * T;
    const dec = decalageAxe(aide),
      bordG = l - 0.95 + dec,
      bordD = -(l - 0.95) + dec; // bords de la chaussée vus depuis la ligne de voie
    const sort = lat > bordG ? lat - bordG : lat < bordD ? bordD - lat : 0;
    const dehors = Math.abs(aide.lat - dec) > l + 0.4; // déjà dans l'herbe : on y revient doucement
    let w;
    if (Math.abs(u) < 0.06) {
      w = 1;
      etat.insiste = 0;
      etat.sensInsiste = 0;
    } else {
      const contre = (u - dg) * u > 0; // l'enfant tourne plus que la route ne le demande
      w = borne(0.12 + sort * 0.9, 0, 0.95);
      if (!contre) w = Math.max(w, 0.65);
      if (aide.voulu) w = Math.max(w, 0.85);
      if (dehors) w = Math.max(w, contre ? 0.92 : 0.8);
      if (Math.sign(u) !== etat.sensInsiste) {
        etat.sensInsiste = Math.sign(u);
        etat.insiste = 0;
      }
      if (contre && sort > 0.2 && !aide.voulu) etat.insiste += dt;
    }
    if (etat.insiste > 3.8) etat.libre = 0.8; // il insiste vraiment : il veut quitter la route ou faire demi-tour
    if (etat.libre > 0) {
      etat.libre -= dt;
      w = Math.abs(u) > 0.06 ? 0 : Math.abs(aide.ecart) > 1.1 ? 0.3 : w;
    }
    etat.poids += borne(w - etat.poids, -dt * 5, dt * (Math.abs(u) < 0.06 ? (dehors ? 6 : 2.6) : 7)); // dehors, on reprend la route dès qu'il lâche
    return u * (1 - etat.poids) + dg * etat.poids;
  }
  // Loin de toute route : on revient doucement vers la plus proche quand l'enfant lâche la direction.
  function retour(dt, e, u) {
    if (etat.vRetour === 0) return u;
    etat.cherche = (etat.cherche || 0) - dt;
    if (etat.cherche <= 0) {
      etat.cherche = 0.5;
      etat.but = null;
      for (let r = 6; r <= 120 && !etat.but; r += 9)
        for (let k = 0; k < 12; k++) {
          const x = e.x + r * Math.cos(k * 0.5236),
            y = e.y + r * Math.sin(k * 0.5236),
            q = monde.routeEn(x, y, undefined, 9, w => w.n < 5 && w.niv === 0);
          if (q) {
            etat.but = q;
            break;
          }
        }
    }
    if (!etat.but || e.v < 1) return u;
    const b = etat.but,
      c = b.cap + (Math.cos(b.cap - e.cap) < 0 ? Math.PI : 0),
      x = b.x + Math.cos(c) * 7,
      y = b.y + Math.sin(c) * 7,
      d = Math.atan2(y - e.y, x - e.x) - e.cap; // on vise un peu plus loin sur la route
    const vers = borne(Math.atan2(Math.sin(d), Math.cos(d)) * 1.6, -1, 1);
    return Math.abs(u) < 0.06 ? vers : u * 0.35 + vers * 0.65;
  }
  const courbeLigne = a => a.ligne.K[Math.min(a.ligne.n - 1, Math.floor(a.i) + 2)] || 0;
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

  // Impasse : manoeuvre de demi-tour toute seule (avance en braquant, recule en contre-braquant, jusqu'à repartir dans l'autre sens).
  function demiTour(dt, e, F, aide, entrees) {
    const d = etat.demi;
    if (!d) {
      if (aide && aide.bout < 7 && e.v < 1.6 && entrees.gaz > 0.3 && !etat.epuise) {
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

  // Dans un champ derrière un mur ou une haie : il bute, recule, rebute. Au bout de 4 s de lutte en tout, on le repose sur la route.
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
    etat.vRetour = actif && !e.surRoute ? 1 : 0;
    if (!auto) cmd.dir = direction(dt, e, cmd.dir, actif ? a : null);
    if (actif) {
      if (etat.libre > 0) etat.vAide = Math.min(11, e.v + 1);
      else if (a) etat.vAide = a.v;
      else if (!e.surRoute) etat.vAide = 10;
      if (etat.insiste > 0.7) etat.vAide = Math.min(etat.vAide, Math.max(7.5, 22 - etat.insiste * 5));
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
    if (actif && galere(dt, e, entrees)) etat.epuise = true;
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
      insiste: 0,
      libre: 0,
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
