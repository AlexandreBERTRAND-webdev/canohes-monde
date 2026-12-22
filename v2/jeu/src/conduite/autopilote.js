// Domaine Conduite automatique : J.auto, pour la voiture et l'avion. Voir v2/CONTRAT.md.
// J.auto = { actif, rapide, destination, restant (m), duree (s), prochaine (étape),
//            regard ({ x, y, cap } pour la caméra), attente ('chargement' | 'feu' | 'trafic' | ''),
//            lance({ destination?, rapide? }) → vrai si le trajet part, faux s'il n'y a pas de route (une promesse si la carte n'est pas encore lue),
//            accelere(vrai|faux), arrete() }
// Quand J.auto.actif est vrai, le pilote pose lui-même J.joueur (x, y, z, cap, v, dir) :
// voiture.js et avion.js ne calculent plus la position, ils posent et animent le modèle.
import { creePiloteVoiture } from './pilote_voiture.js';
import { creePiloteAvion } from './pilote_avion.js';

const REPERES = {
  // si J.lieux n'est pas encore là
  plage: { nom: 'Plage de Canet', x: 703600, y: 6177950 },
  montagne: { nom: 'Font-Romeu', x: 620736, y: 6156615 },
  maison: { nom: 'Canohès', x: 686223, y: 6172821 },
};

export function init(J) {
  const voiture = creePiloteVoiture(J),
    avion = creePiloteAvion(J);
  let pilote = null,
    ecrit = null,
    appui = 0,
    prochainPoint = 0,
    demande = 0;
  const auto = (J.auto = {
    actif: false,
    rapide: false,
    destination: null,
    restant: 0,
    duree: 0,
    facteur: 6,
    prochaine: null,
    regard: null,
    attente: '',
    voiture,
    avion,
  });

  // « plage », « montagne », « maison » ou { nom, x, y }
  function resout(d) {
    if (!d || typeof d !== 'string') return d || null;
    const S = J.joueur,
      theme = d === 'plage' ? 'mer' : d,
      L = (J.lieux || []).filter(l => l.type === d || l.type === theme || l.theme === theme || (l.nom || '').toLowerCase() === d.toLowerCase());
    if (d === 'maison') return L[0] || REPERES.maison;
    L.sort((a, b) => Math.hypot(a.x - S.x, a.y - S.y) - Math.hypot(b.x - S.x, b.y - S.y));
    return L.find(l => Math.hypot(l.x - S.x, l.y - S.y) > 600) || L[0] || REPERES[d] || null;
  }
  const dit = (texte, plus) => J.ui?.annonce?.(texte, { icone: 'tortue', duree: 5, voix: true, ...plus });
  const refuse = texte => (dit(texte), false);
  auto.lance = (o = {}) => {
    const S = J.joueur,
      d = resout(o.destination),
      p = S.mode === 'avion' ? avion : voiture;
    auto.rapide = !!o.rapide;
    if (p === voiture && !J.reseau.pret) {
      // carte pas encore lue : on part dès qu'elle arrive
      const n = ++demande;
      if (!J.reseau.charge) return refuse('La carte des routes manque : le pilote ne connaît pas le chemin.');
      dit('Je lis la carte des routes, on part tout de suite.');
      return J.reseau.charge.then(r => {
        if (n !== demande || auto.actif) return undefined;
        return r ? auto.lance(o) : refuse('La carte des routes n’a pas pu être lue. Recharge la page pour réessayer.');
      });
    }
    if (!p.lance({ destination: d }))
      return refuse(
        d ? 'Je ne trouve pas de route pour y aller d’ici. Essaie un autre endroit.' : 'Je ne trouve pas de route ici. Rapproche-toi d’une route.',
      );
    pilote = p;
    auto.actif = true;
    auto.destination = d;
    auto.survol = false;
    ecrit = null;
    appui = 0;
    prochainPoint = 0;
    etat(0);
    signale();
    return true;
  };
  auto.accelere = b => {
    auto.rapide = b === undefined ? !auto.rapide : !!b;
    if (auto.actif) signale();
  };
  // Rend la main. En accéléré, la voiture ralentit d'abord en douceur (1 à 4 s), puis le joueur conduit.
  auto.arrete = (o = {}) => {
    demande++;
    if (!auto.actif) return;
    auto.rapide = false;
    if (!o.net && !pilote.rend()) {
      signale('ralentit');
      return;
    }
    fin('joueur');
  };
  function fin(raison) {
    auto.actif = false;
    auto.rapide = false;
    auto.destination = null;
    auto.restant = 0;
    auto.duree = 0;
    auto.prochaine = null;
    auto.regard = null;
    auto.attente = '';
    pilote = null;
    J.monde.vise = null;
    Object.assign(J.entrees, { gaz: 0, frein: 0, dir: 0, monte: 0 });
    J.joueur.dir = 0;
    signale(raison);
  }
  const signale = raison =>
    J.bus.emet('auto', {
      raison,
      actif: auto.actif,
      vitesse: auto.rapide ? 'rapide' : 'normale',
      rapide: auto.rapide,
      destination: auto.destination,
    });
  function etat(t) {
    auto.restant = pilote.restant();
    auto.duree = pilote.duree();
    auto.regard = pilote.regard();
    auto.prochaine = pilote.prochaine ? pilote.prochaine() : null;
    auto.attente = pilote.P.cause || '';
    auto.limite = pilote.limite ? pilote.limite() : 0; // vitesse autorisée sur la route suivie, en km/h
    if (t >= prochainPoint) {
      prochainPoint = t + 400;
      J.monde.vise = pilote.vise();
    }
  }

  // Le joueur touche la direction ou le frein : il reprend la main. On ignore ce que nous avons écrit nous-mêmes à l'image précédente.
  function reprise(dt) {
    const e = J.entrees,
      m = ecrit || {},
      dir = e.dir !== m.dir ? Math.abs(e.dir) : 0,
      frein = e.frein !== m.frein ? e.frein : 0,
      main = e.main !== m.main ? +e.main : 0,
      monte = J.joueur.mode === 'avion' && e.monte !== m.monte ? Math.abs(e.monte) : 0;
    appui = dir > 0.3 || frein > 0.3 || main > 0.5 || monte > 0.3 ? appui + dt : 0;
    return appui > 0.12;
  }
  auto.maj = (dt, t) => {
    if (!auto.actif) return;
    const S = J.joueur;
    if ((S.mode === 'avion') !== (pilote === avion)) {
      fin('vehicule');
      return;
    } // changement de véhicule en route
    if (!auto.rendu && reprise(dt)) {
      auto.arrete();
      if (!auto.actif) return;
    }
    const v0 = S.v,
      r = pilote.maj(dt, t),
      a = dt > 0 ? (S.v - v0) / dt : 0,
      e = J.entrees;
    e.gaz = Math.max(0, Math.min(1, 0.15 + a / 3)) * (S.v > 0.1 || a > 0 ? 1 : 0);
    e.frein = a < -0.8 ? Math.min(1, -a / 6) : 0;
    e.dir = S.dir;
    e.main = 0;
    if (S.mode === 'avion') e.monte = Math.max(-1, Math.min(1, S.tangage * 4));
    ecrit = { ...e };
    if (r === 'rendu') {
      fin('joueur');
      return;
    }
    if (r === 'arrive') {
      const d = auto.destination || pilote.P.destination;
      S.v = 0;
      fin('arrivee');
      J.bus.emet('arrivee', { destination: d });
      return;
    }
    if (r === 'survol') {
      auto.survol = true;
      J.bus.emet('arrivee', { destination: auto.destination, survol: true });
    }
    etat(t);
    const c = pilote.annonce ? pilote.annonce() : null;
    if (c && (!auto.rapide || (c.type !== 'droite' && c.type !== 'gauche')))
      J.ui?.annonce?.(c.texte, { icone: c.icone, type: 'etape', duree: 4, voix: true, etape: c });
  };
  outilsEssai(J, auto);
  J.bus.ecoute('teleport', () => {
    if (auto.actif) fin('teleport');
  });
}
export const maj = (J, dt, t) => J.auto.maj?.(dt, t + (J.decalage || 0));

// Essais seulement : sans carte graphique, le jeu ne tourne qu'à quelques images par seconde.
function outilsEssai(J, auto) {
  // avance de n secondes d'un coup, sans dessiner
  auto.simule = n => {
    J.decalage ||= 0;
    for (let k = 0; k < n * 20 && auto.actif && auto.attente !== 'chargement'; k++) {
      J.decalage += 50;
      const t = performance.now() + J.decalage;
      J.trafic?.maj?.(0.05, t);
      auto.maj(0.05, t);
    }
    return [J.joueur.x, J.joueur.y];
  };
  // regarde le joueur d'en haut, à h mètres, pour vérifier la place sur la chaussée
  auto.vueHaute = h => {
    J.scene.onBeforeRender = (r, s, c) => {
      const S = J.joueur;
      J.monde.versScene(S.x, S.y - h * 0.35, S.z + h, c.position);
      c.lookAt(J.monde.versScene(S.x, S.y, S.z));
      c.updateMatrixWorld();
    };
  };
}
