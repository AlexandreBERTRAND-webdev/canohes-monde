// Conducteur : traduit les boutons de l'enfant en commandes de la voiture, avec l'aide à la conduite, la marche arrière automatique et le dégagement.
// Sans rendu : utilisé par voiture.js et par les essais Node.
import { creeGuide } from './guide.js';
const borne = (v, a, b) => (v < a ? a : v > b ? b : v);

const PIVOT = 1.9, // rad/s, quand la voiture tourne plus court que son braquage
  VTOURNE = 6; // m/s : quand il tourne lui-même, l'aide ne ralentit jamais plus que ça

export function creeConducteur(monde, voiture) {
  const guide = creeGuide(monde),
    cmd = { gaz: 0, frein: 0, dir: 0, main: 0, vmax: 90, recule: false, vif: false, elan: false, pivote: 0, serre: 0, leve: 0, rebrousse: false };
  const etat = { poids: 0, lache: 9, cote: 0, serie: false, dansAxe: false, place: 0, suit: false, braque: 0, propose: false, cligno: 0, aide: null, manoeuvre: null, repit: 0, epuise: false, coince: false, tarrete: 0, vAide: 99 };

  // Un mur dans la trajectoire : on lève le pied avant de le toucher, d'autant moins qu'on ne fera que le frôler. Rend la vitesse conseillée.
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
      if (voiture.obst(x, y)) return Math.sqrt(4 + 2 * 5 * Math.max(0, s - 2.5)) / Math.max(0.15, voiture.deFace(x, y, cap));
    }
    return 99;
  }

  // Le volant est à l'enfant, partout et toujours : dès qu'il y touche, l'aide ne tourne plus rien (consigne d'alex du 23/12/2026).
  // Mains lâchées : si la voiture est dans l'axe de sa route, elle se met à la suivre. Si son dernier coup de volant l'envoie ailleurs (l'autre trottoir, le champ),
  // elle y va : l'aide ne défait jamais ce qu'il vient de faire.
  function direction(dt, e, u, aide) {
    if (Math.abs(u) >= 0.06) {
      if (etat.lache) etat.serie = etat.lache < 1.2 && u * etat.cote > 0; // des petits coups du même côté : il est en train de tourner
      etat.poids = etat.lache = 0;
      etat.suit = false;
      etat.cote = Math.sign(u);
      return u;
    }
    etat.lache += dt;
    if (etat.lache > 3) etat.cote = 0; // son dernier coup de volant est loin
    const axe = aide ? aide.lat - decalageAxe(aide) : 0, // place dans la chaussée, depuis son milieu
      dehors = aide ? Math.abs(axe) - aide.l / 2 : 9,
      ecart = aide ? Math.abs(aide.ecart) : 9,
      revient = aide && aide.ecart * etat.cote < 0; // il redressait : on finit le geste
    etat.dansAxe = !!e.route && dehors < -0.4 && ecart < (revient ? 0.4 : 0.12);
    if (!etat.suit && etat.dansAxe && etat.lache > (etat.serie ? 1.2 : 0.3)) {
      etat.suit = true;
      etat.place = axe; // il a choisi sa place sur la route : on la garde, puis on revient sans hâte dans la file
    } else if (etat.suit) etat.suit = dehors < 2.5 && ecart < 1.4;
    etat.poids = etat.suit ? Math.min(1, etat.poids + dt * 2.6) : 0;
    if (!etat.suit) return u;
    if (etat.lache > 2.5) {
      const file = -decalageAxe(aide);
      etat.place += borne(file - etat.place, -0.8 * dt, 0.8 * dt);
    }
    const k = aide.courbure;
    if (Math.abs(k) > voiture.courbureMax() && e.v < 6) cmd.pivote = borne(e.v * borne(k, -0.6, 0.6), -PIVOT, PIVOT); // angle de rue plus serré que son braquage : elle tourne sur place, au pas
    return borne(k / voiture.courbureMax(), -1, 1) * etat.poids;
  }
  function decalageAxe(a) {
    const L = a.ligne,
      i = Math.min(L.n - 2, Math.floor(a.i)),
      dx = L.X[i + 1] - L.X[i],
      dy = L.Y[i + 1] - L.Y[i],
      d = Math.hypot(dx, dy) || 1;
    return ((L.CX[i] - L.X[i]) * -dy + (L.CY[i] - L.Y[i]) * dx) / d;
  }

  // ── nez dans un mur : petite marche arrière toute seule vers le côté libre, puis on repart ──
  /** Mètres libres devant la voiture dans la direction `cap`, sur sa largeur. */
  function libreVers(x, y, cap, portee) {
    for (let s = 1; s <= portee; s += 0.8) if (voiture.mord(x + Math.cos(cap) * s, y + Math.sin(cap) * s)) return s - 1;
    return portee;
  }
  /** La sortie la plus commode d'un côté (1 gauche, -1 droite) : peu tourner, et avoir de la place devant. */
  function sortie(e, cote) {
    let mieux = { note: -99, angle: 1.6 };
    for (let a = 0.3; a < 3.2; a += 0.26) {
      const d = libreVers(e.x, e.y, e.cap + cote * a, 12),
        note = d - a * 3 - (d < 3.5 ? 12 : 0); // cul-de-sac : seulement s'il n'y a rien d'autre
      if (note > mieux.note) mieux = { note, angle: a, d };
    }
    return mieux;
  }
  /** En repartant de ce côté, passe-t-on devant sans toucher ? */
  function virageLibre(e, F, cote, capVise) {
    const nez = F.long / 2 - F.larg / 2,
      pas = 0.12;
    let { x, y, cap } = e,
      v = 0;
    for (let t = 0; t < 2 && Math.cos(cap - capVise) < 0.985; t += pas) {
      v = Math.min(4, v + 3 * pas);
      cap += cote * PIVOT * pas;
      x += Math.cos(cap) * v * pas;
      y += Math.sin(cap) * v * pas;
      if (voiture.mord(x + Math.cos(cap) * nez, y + Math.sin(cap) * nez)) return false;
    }
    return true;
  }
  function choisitSortie(e, dir) {
    const G = sortie(e, 1),
      D = sortie(e, -1),
      M = etat.manoeuvre;
    if (Math.abs(dir) > 0.3) (dir > 0 ? G : D).note += 5; // il braque : c'est lui qui montre le côté
    if (M && M.essais > 1) (M.cote > 0 ? G : D).note += M.essais % 3 ? 4 : -8; // une manoeuvre se finit du même côté ; au bout de trois, on essaie l'autre
    const cote = G.note >= D.note ? 1 : -1;
    return { cote, capVise: e.cap + cote * (cote > 0 ? G : D).angle };
  }
  function degagement(dt, e, F, entrees) {
    const dir = entrees.dir;
    let m = etat.manoeuvre;
    etat.repit = Math.max(0, (etat.repit || 0) - dt);
    if (m && !m.phase && (Math.hypot(e.x - m.x, e.y - m.y) > 6 || (m.libre += dt) > 4)) m = etat.manoeuvre = null; // reparti pour de bon
    if (m && m.phase) {
      const contre = m.phase > -2 && Math.abs(dir) > 0.5 && dir * m.cote < 0 && Math.abs(dir - m.dir0) > 0.5; // il braque franchement de l'autre côté
      if (entrees.gaz <= 0.3 || entrees.frein > 0.3 || contre) {
        m.phase = 0;
        etat.repit = 0.35;
        return false;
      }
      m.t += dt;
      if (m.phase === -2) {
        // elle ressort par où elle est venue, jusqu'à pouvoir tourner vers une vraie sortie
        const recul = Math.hypot(e.x - m.xR, e.y - m.yR);
        if (recul > 1.5 && ++m.vu % 6 === 0) {
          Object.assign(m, choisitSortie(e, 0));
          if (virageLibre(e, F, m.cote, m.capVise) && libreVers(e.x, e.y, m.capVise, 8) >= 8) m.t = 99;
        }
        if (m.t > 5 || recul > 12 || !voiture.fil.length) Object.assign(m, choisitSortie(e, 0), { phase: 1, t: 0 });
        else {
          cmd.rebrousse = cmd.recule = true;
          cmd.gaz = cmd.dir = cmd.main = 0;
          cmd.frein = 1;
          return true;
        }
      }
      const reste = Math.cos(e.cap - m.capVise);
      if (m.phase < 0) {
        const mur = m.t > 0.3 && Math.abs(e.v) < 0.25; // on touche aussi derrière
        if (mur || m.t > 1.3 || (m.t > 0.35 && ++m.vu % 3 === 0 && virageLibre(e, F, m.cote, m.capVise))) {
          m.phase = 1;
          m.t = 0;
        }
      } else if (Math.abs(dir) >= 0.06 && dir * m.cote < 0 && (m.essais < 2 || Math.abs(dir - m.dir0) > 0.5)) m.phase = 0; // il tourne de l'autre côté : à lui ; mais au deuxième essai, s'il n'a pas changé de geste, on finit de le sortir de là
      else if ((reste > 0.97 && !(F.toutTerrain && m.essais > 1 && Math.hypot(e.x - m.xE, e.y - m.yE) < 3)) || m.t > 1.9) m.phase = 0; // vélo, tracteur, deuxième essai : trois mètres d'abord, sinon ils retournent dans le même recoin
      else if (m.t > 0.8 && e.v < 0.3 && e.contact > 0.6) m.phase = 0; // elle n'a pas la place de tourner ici
      if (m.phase) {
        cmd.recule = m.phase < 0;
        cmd.gaz = m.phase < 0 ? 0 : cmd.gaz;
        cmd.frein = m.phase < 0 ? 1 : 0;
        cmd.vif = m.phase < 0;
        cmd.elan = true;
        cmd.dir = m.cote * m.phase;
        cmd.pivote = m.cote * PIVOT;
        cmd.main = 0;
        e.bloque = 0;
        return true;
      }
    }
    if (entrees.gaz <= 0.3 || etat.repit > 0 || !e.touche || e.enLair || etat.epuise) return false;
    if (e.bloque < (e.face > 0.8 ? 0.15 : 0.45)) return false;
    m = etat.manoeuvre ||= { x: e.x, y: e.y, essais: 0, cote: 0 };
    m.essais++;
    if (m.essais > 1 && Math.hypot(e.x - m.xE, e.y - m.yE) < 0.8 && voiture.fil.length > 4) {
      // l'essai d'avant ne l'a pas fait bouger : elle est prise entre deux murs
      Object.assign(m, { phase: -2, t: 0, vu: 0, libre: 0, dir0: dir, xR: e.x, yR: e.y });
      return degagement(0, e, F, entrees);
    }
    m.xE = e.x;
    m.yE = e.y;
    if (m.essais > 7) {
      etat.epuise = true;
      return false;
    }
    Object.assign(m, choisitSortie(e, dir), { phase: -1, t: 0, vu: 0, libre: 0, dir0: dir });
    return degagement(0, e, F, entrees);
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
    cmd.vif = cmd.elan = cmd.rebrousse = false;
    cmd.pivote = 0;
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
    if (actif) {
      a = guide.maj(dt, e, envie, etat.suit, L => etat.place + decalageAxe(L));
      etat.aide = a;
    } else guide.oublie();
    if (!auto) cmd.dir = direction(dt, e, cmd.dir, actif ? a : null);
    // Volant tenu à fond du même côté : la voiture mord davantage et lève le pied, partout pareil. Un petit coup de volant n'y change rien.
    etat.braque = Math.abs(entrees.dir) > 0.6 && etat.braque * entrees.dir >= 0 ? etat.braque + Math.sign(entrees.dir) * dt : 0;
    cmd.serre = auto ? 0 : borne((Math.abs(etat.braque) - 0.15) * 6, 0, 1);
    cmd.leve = actif ? borne((Math.abs(etat.braque) - 0.25) * 3, 0, 1) : 0; // le pied se lève un peu après : doubler d'un coup de volant ne ralentit guère
    if (actif) {
      // Il suit sa route : on ralentit avant un virage. S'il va ailleurs (tout droit au croisement, à l'opposé du virage, en travers de la route, au bout), rien.
      const u = entrees.dir;
      if (a && Math.abs(u) >= 0.06) {
        if (e.surRoute && a.sens * u > 0.25) etat.vAide = Math.max(a.vVirage, VTOURNE);
      } else if (a && etat.suit) etat.vAide = a.v;
      else if (a && etat.dansAxe) etat.vAide = a.vRoute; // il vient de lâcher le volant : rien ne dit encore qu'il va tourner au carrefour
      if (++etat.n % 4 === 0) {
        etat.mur = murDevant(e, F);
      }
      etat.vAide = Math.min(etat.vAide, etat.mur || 99);
    }
    if (auto || (entrees.gaz <= 0.3 && !etat.manoeuvre?.phase) || e.v > 5) {
      etat.epuise = false;
      if (auto || entrees.gaz <= 0.3) etat.manoeuvre = null;
    }
    if (!auto) {
      if (F.toutTerrain && e.v > 0.9) e.bloque = 0; // leur départ est lent : dès qu'ils avancent, ils ne sont plus bloqués
      degagement(dt, e, F, entrees);
      // Vélo, tracteur : trop mous, guidon braqué, pour s'arracher d'un mur ; ils y retombaient et la manoeuvre recommençait sans fin.
      // Près du mur et au pas, ils ont l'élan d'une voiture. Le volant reste au joueur.
      if (F.toutTerrain && !cmd.recule && e.v < 4 && (e.touche > 0 || etat.manoeuvre)) cmd.elan = true;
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
      lache: 9,
      cote: 0,
      serie: false,
      dansAxe: false,
      suit: false,
      braque: 0,
      propose: false,
      manoeuvre: null,
      repit: 0,
      epuise: false,
      lutte: 0,
      coince: false,
      cligno: 0,
      clignoT: 0,
    });
  }
  etat.n = 0;
  return { maj, oublie, etat, cmd, guide, aide: () => ({ v: etat.vAide }) };
}
