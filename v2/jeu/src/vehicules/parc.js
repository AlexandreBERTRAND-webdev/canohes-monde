// Le véhicule du joueur à l'écran : fabrique et garde les modèles, les pose sur le sol, fait tourner et braquer les roues, allume les feux.
import * as THREE from 'three';
import { fiche } from './catalogue.js';
import { creeCockpit } from './cockpit.js';

const borne = (v, a, b) => (v < a ? a : v > b ? b : v);
export const CACHES = /^(dedans|peau|habit|cheveux|casquette|siege|interieur|noirmat|verre|verrefonce)$/;
const vuesDuBord = new WeakMap();
/** Ce que le conducteur voit de sa propre carrosserie : capot, essuie-glaces et rétroviseurs. Le reste est derrière les garnitures de l'habitacle. */
export function vueDuBord(g, [x, y], larg) {
  if (vuesDuBord.has(g)) return vuesDuBord.get(g);
  const P = g.attributes.position,
    I = g.index.array,
    garde = [],
    vu = i => (P.getX(i) > x + 0.62 && P.getY(i) < y - 0.14) || (P.getX(i) > x + 0.3 && Math.abs(P.getZ(i)) > larg / 2 - 0.15 && P.getY(i) > y - 0.36);
  for (let i = 0; i < I.length; i += 3) if (vu(I[i]) && vu(I[i + 1]) && vu(I[i + 2])) garde.push(I[i], I[i + 1], I[i + 2]);
  const v = g.clone();
  v.setIndex(garde);
  vuesDuBord.set(g, v);
  return v;
}
const CAVALIER = /^(dedans|peau|habit|bleu|jaune|rouge|verrefonce)$/; // cachés quand la caméra prend la place du conducteur

export function creeParc(J) {
  const faits = new Map(),
    P = { G: null, id: null, fiche: null, montre, pose, roues, feux, helices, aBord, oeil, nuit: 0 };
  const cockpits = new Map();
  let bord = null;
  let phare = null,
    braque = 0,
    cligne = 0,
    tGyro = 0,
    refletsVus = -1;

  // un modèle Blender arrivé après coup remplace la version calculée
  J.bus.ecoute('modele', ({ id }) => {
    for (const [cle, G] of faits)
      if (G.userData.id === id && !G.userData.blender) {
        faits.delete(cle);
        J.scene.remove(G);
        cockpits.delete(id);
        if (P.G === G) montre(id, cle.slice(id.length) ? +cle.slice(id.length) : undefined);
      }
  });

  /** Montre le véhicule demandé (construit au premier usage) et range les autres. */
  function montre(id, couleur) {
    J.modeles.demande?.(id);
    const cle = id + (couleur || '');
    let G = faits.get(cle);
    if (!G) {
      G = J.modeles.fabrique(id, { couleur, seul: true }); // le parc remplace lui-même son modèle, voir plus haut
      G.visible = false;
      J.scene.add(G);
      faits.set(cle, G);
    }
    if (P.G && P.G !== G) P.G.visible = false;
    G.visible = true;
    P.G = J.voiture = G;
    P.id = id;
    P.fiche = fiche(id);
    J.joueur.vehicule = id;
    if (phare) {
      G.add(phare);
      G.add(phare.target);
      placePhare();
    }
    refletsVus = -1;
    return G;
  }

  /** Posé en coordonnées du monde ; caisse : inclinaisons de la suspension en plus de celles du sol. */
  function pose(x, y, z, cap, tangage, roulis, caisseTangage = 0, caisseRoulis = 0) {
    const G = P.G;
    J.monde.versScene(x, y, z, G.position);
    G.rotation.set(roulis, cap, tangage);
    const c = G.userData.caisse;
    if (c && c !== G) c.rotation.set(caisseRoulis, 0, caisseTangage);
  }

  /** Roues : angle de braquage, distance roulée (m), débattement de chaque roue. */
  function roues(angle, avance, debat) {
    const R = P.G.userData.roues;
    braque += borne(angle - braque, -0.25, 0.25);
    for (let i = 0; i < R.length; i++) {
      const r = R[i],
        b = r.parent,
        k = R.length === 2 ? (i ? 2 : 0) : i;
      r.rotation.z -= avance / r.userData.rayon;
      if (r.userData.dirige) b.rotation.y = braque;
      if (debat) b.position.y = r.userData.y + (R.length === 2 ? (debat[k] + debat[k + 1]) / 2 : debat[k] || 0);
    }
  }

  /** Feux : stop, recul, clignotant (1 gauche, -1 droite, 2 détresse), gyrophare. Renvoie vrai quand le clignotant vient de s'allumer (pour le tic). */
  function feux(dt, { stop = 0, recul = 0, clignotant = 0, gyro = false }) {
    const avant = cligne % 0.72 < 0.36;
    cligne = clignotant ? cligne + dt : 0;
    const on = clignotant && cligne % 0.72 < 0.36 ? 1 : 0;
    tGyro += dt;
    const h = J.heure ?? 12,
      nuit = h < 6.8 || h > 20.4 ? 1 : h < 7.8 ? 7.8 - h : h > 19.4 ? h - 19.4 : 0,
      sombre = Math.max(nuit, P.tunnel || 0);
    P.nuit = nuit;
    P.G.userData.feux({
      stop,
      recul,
      gauche: on && clignotant > 0 ? 1 : 0,
      droite: on && (clignotant < 0 || clignotant === 2) ? 1 : 0,
      gyro: gyro ? (Math.sin(tGyro * 17) > 0 ? 1 : 0.1) : 0,
      phares: sombre > 0.15 ? 1 : 0.12,
    });
    eclaire(sombre > 0.15);
    const v = J.envCiel ? 1 : Math.round((1 - 0.88 * nuit) * 20) / 20; // le vrai ciel s'assombrit tout seul
    if (v !== refletsVus) {
      refletsVus = v;
      P.G.userData.reflets?.(v);
    }
    return !!on && (!avant || cligne <= dt * 1.5);
  }

  // Un seul projecteur pour les deux phares, créé à la première nuit : il coûte une recompilation des matériaux, une fois.
  function eclaire(oui) {
    if (!oui) {
      if (phare) phare.visible = false;
      return;
    }
    if (!phare) {
      if (J.qualite.niveau < 1) return;
      phare = new THREE.SpotLight(0xffeccb, 170, 110, 0.4, 1, 1.3);
      phare.castShadow = false;
      P.G.add(phare, phare.target);
      placePhare();
    }
    phare.visible = true;
  }
  const placePhare = () => {
    const f = P.fiche,
      l = (f.long || 8) / 2,
      vol = f.mode === 'avion';
    // source plus haute que les vrais phares (elle rase moins le sol) et pointée vers la route, pas vers le haut des façades
    phare.position.set(vol ? 3 : l - 0.1, vol ? 1.8 : 2, 0);
    phare.target.position.set(l + 26, vol ? -4 : -4.2, 0);
  };

  /** Hélices : pales nettes au ralenti, disque flou au régime. */
  function helices(dt, regime) {
    for (const h of P.G.userData.helices || []) {
      const flou = borne((regime - 0.35) * 3, 0, 1);
      h.pales.rotation[h.axe === 'z' ? 'z' : h.axe] += dt * (6 + 60 * regime);
      h.pales.visible = flou < 0.95;
      h.disque.visible = flou > 0.02;
      h.disque.material.opacity = flou * 0.75;
    }
  }
  /** Place de l'oeil dans la caisse : [x, y, z], z positif à droite. */
  function oeil() {
    const f = P.fiche;
    if (f.oeil) return [f.oeil[0], f.oeil[1], -f.oeil[2]];
    return f.id === 'helico' ? [1.75, 1.95, 0] : f.id === 'canadair' ? [8.3, 4.35, 0] : [0.3, 1.98, 0];
  }
  /** Vue intérieure : cache le conducteur et les sièges, montre l'habitacle détaillé. */
  function aBord(oui) {
    const f = P.fiche,
      c = P.G.userData.caisse,
      cache = f.mode === 'avion' ? () => true : n => (f.penche ? CAVALIER : CACHES).test(n);
    for (const o of c.children)
      if (o.isMesh) {
        o.visible = !(oui && cache(o.name));
        if (oui && P.G.userData.blender && o.name === 'feux') o.visible = false; // se verraient à travers le capot
        if (!P.G.userData.blender || f.penche || f.mode === 'avion' || !/^(peinture|divers)$/.test(o.name)) continue;
        o.userData.entiere ||= o.geometry;
        o.geometry = oui ? vueDuBord(o.userData.entiere, oeil(), f.larg) : o.userData.entiere;
      }
    if (bord && bord.groupe.parent !== c) bord.groupe.visible = false;
    bord = null;
    const cle = P.id;
    if (!oui || f.penche) {
      if (cockpits.has(cle)) cockpits.get(cle).groupe.visible = false;
      return;
    }
    if (!cockpits.has(cle)) cockpits.set(cle, creeCockpit(J, f, oeil()));
    bord = cockpits.get(cle);
    if (bord.groupe.parent !== c) c.add(bord.groupe);
    bord.groupe.visible = true;
  }
  P.majBord = dt => {
    if (bord) {
      const S = J.joueur;
      bord.maj(dt, Math.abs(S.v) * 3.6, S.regime ?? 0.2, P.angleVolant || 0, S.z || 0);
    }
  };
  return P;
}
