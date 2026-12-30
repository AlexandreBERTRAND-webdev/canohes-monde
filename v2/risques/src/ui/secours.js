// Étape 3 : l'arrivée des secours. Quel centre, par où, en combien de temps ; ce que les routes coupées changent ; les renforts et l'appareil venu de Nîmes.
import * as sim from '../simulation.js';
import { S, REGLAGES, BROUILLON, ajoute, horloge } from '../scenario.js';
import { preparees } from '../preparees.js';
import { L } from '../lieu.js';
import * as carte from '../vue/carte.js';
import * as vue from '../vue/secours.js';
import * as ar from '../arrivee.js';
import { AVIONS } from '../calcul/secours.js';
import { $, bouton, note, alerte, consigne, rang, champ, curseur, liste, deplie, marque } from './commun.js';
import { deuxHeures } from './frise.js';
import { dureePrevue } from './deroule.js';
import { dec } from './textes.js';
import { redessine, va } from './panneau.js';

const { E, R } = sim; let centres = null, demande = false, panne = false, vise = false;
const lis = () => { if (demande) return; demande = true; preparees('secours.json').then(d => { centres = d.centres; }, () => { panne = true; demande = false; }).finally(redessine); };
const suit = () => { sim.suitReglages(); redessine(); };
const coche = c => { const i = $('input', { type: 'checkbox', 'data-cle': 'i-' + c.nom, on: { change: e => { const I = S.secours.indisponibles.filter(n => n !== c.nom); S.secours.indisponibles = e.target.checked ? [...I, c.nom] : I; suit(); } } }); i.checked = S.secours.indisponibles.includes(c.nom); return $('label', { class: 'r-case' }, i, $('span', {}, c.nom)); };
/** Le scénario a-t-il des heures ? Ni un niveau de mer, ni une secousse d'une minute, ni une route coupée seule. */
const aDesHeures = () => !!E.risque && !['seisme', 'route'].includes(E.risque.id) && !E.niveaux && !(E.risque.id === 'submersion' && E.valeurs.submersion.methode === 'statique');
const quand = t => { const [a, b] = deuxHeures(t); return a ? `${b} (${a})` : b; };
const ecoule = r => (r === ar.solo ? !!E.risque && aDesHeures() : aDesHeures());

function arrivee(r) {
  const q = r?.secours; if (!L.commune) return note('Choisissez d’abord une commune.');
  const vers = ar.destination(r?.scenario || S);
  if (!r) return note('Le calcul est en cours. L’arrivée des secours s’affichera ensuite.');
  if (!q) return consigne('Recherche des trajets…');
  if (q.erreur) return [alerte('Le trajet des secours n’a pas pu être calculé : lecture des routes interrompue.'), bouton('Réessayer', () => { ar.oublie(r); r === ar.solo ? sim.secoursSeuls() : sim.suitReglages(); redessine(); }, 'r-second r-fort')];
  const pourquoi = ar.raison(r), sansRoutes = r.routes?.erreur && alerte('Les routes coupées n’ont pas pu être lues : ce délai suppose des routes libres.');
  if (q.aucun) return [alerte(`${ar.AUCUN[q.aucun]} ${q.aucun === 'coupe' && pourquoi ? pourquoi : ''}`), sansRoutes];
  const c = q.centres[0], f = ar.detail(r, c), a = ar.appel(r), arret = ar.arret(r, c), rangee = (n, v, s, o, cle) => $('tr', { 'data-detail': cle }, $('th', { scope: 'row' }, n, marque(s, o)), $('td', {}, v));
  return [
    $('p', { class: 'r-phrase', 'data-centre': c.nom }, `${c.nom} peut arriver le premier : ${ar.plage(f.total)} après l’appel.`), $('p', { class: 'r-note r-origine' }, marque('supposé', 'si un équipage est libre')),
    $('table', { class: 'r-tableau r-detail' }, $('caption', {}, `Vers ${vers.nom}`), $('tbody', {},
      rangee('Traitement de l’appel', `${f.appel} min`, 'officiel', 'moyenne du SDIS 66, 2023', 'appel'), rangee('Mise en route', `${f.miseEnRoute} min`, 'supposé', 'votre réglage', 'mise'),
      rangee(`Route, ${dec(c.m / 1000)} km`, ar.plage(f.route), 'estimé', 'routes IGN sans circulation, à 20 % près', 'route'), $('tr', { class: 'r-total', 'data-detail': 'total' }, $('th', { scope: 'row' }, 'Total après l’appel'), $('td', {}, ar.plage(f.total))))),
    ecoule(r) && note(`Appel à ${horloge(S.heureDebut, a.t)}${a.mot ? `, ${a.mot}` : ''}. Sur place entre ${horloge(S.heureDebut, a.t + f.total[0] * 60)} et ${horloge(S.heureDebut, a.t + f.total[1] * 60)}.`),
    pourquoi && $('p', { class: 'r-alerte r-raison', role: 'status' }, pourquoi), arret && note(arret), sansRoutes,
    note(`${ar.MOYENNE[0]} À comparer à la mise en route et à la route ensemble : ${ar.plage([f.miseEnRoute + f.route[0], f.miseEnRoute + f.route[1]])}. `, marque(ar.MOYENNE[1], ar.MOYENNE[2])),
    $('h3', {}, 'Centres, du premier au dernier'),
    $('ol', { class: 'r-classement' }, q.centres.map(k => $('li', { 'data-rang': k.nom }, $('span', {}, k.nom), $('b', {}, ar.plage(ar.detail(r, k).total))))),
    rang(bouton('Voir le trajet', () => { vue.visible(true); vue.voir(); redessine(); }, 'r-second', { 'data-cle': 'voir-trajet', disabled: !E.J }), E.risque && E.risque.id !== 'route' && E.etat !== 'calcul' && !E.branche && bouton('Et si sa route était coupée ?', () => coupe(r, c), 'r-second', { 'data-cle': 'coupe-trajet' })),
  ];
}
/** Coupe la route du premier centre au milieu de son trajet, à l'heure de l'appel. */
function coupe(r, c) { const { p, h } = c.trace; let k = 0; while (k < h.length - 1 && h[k] < (h[0] + h.at(-1)) / 2) k++; ajoute('route', ar.appel(r).t, { x: Math.round(((p[2 * k] + p[2 * k - 2]) / 2) * 10) / 10, y: Math.round(((p[2 * k + 1] + p[2 * k - 1]) / 2) * 10) / 10 }); E.etat === 'fini' ? sim.branche() : sim.suitReglages(); redessine(); }
const commence = () => { BROUILLON.actif = { type: 'route', t: E.etat === 'fini' ? Math.round(E.t) : 0, valeur: {} }; BROUILLON.message = ''; va('deroule'); };
function pointVise() {
  const p = S.secours.point, pose = q => { S.secours.point = { x: Math.round(q.x * 10) / 10, y: Math.round(q.y * 10) / 10 }; vise = false; suit(); };
  return [
    $('h3', {}, 'Où les envoyer'), vise ? consigne('Touchez la carte à l’endroit voulu.') : note(`Destination : ${ar.destination()?.nom || 'aucune'}.`),
    rang(vise ? [bouton('Au centre de la carte', () => pose(carte.centre()), 'r-second', { 'data-cle': 'point-centre' }), bouton('Annuler', () => { vise = false; redessine(); }, 'r-second')] : [bouton('Choisir un autre point', () => { vise = true; redessine(); }, 'r-second', { 'data-cle': 'point-choisir', disabled: !E.J }), p && bouton('Oublier ce point', () => { delete S.secours.point; suit(); }, 'r-second', { 'data-cle': 'point-oublie' })]),
  ];
}
function heureAppel(r) {
  if (!aDesHeures()) return null; const max = Math.floor(dureePrevue() / 300) * 300; let v = ar.appel(r?.scenario ? r : { scenario: S }).t;
  return [curseur('Heure de l’appel', Math.min(max, v), { min: 0, max, pas: 300 }, '', q => { v = q; }, null, quand, () => { S.secours.appel = v; suit(); }), S.secours.appel !== undefined && bouton('Revenir à l’heure proposée', () => { delete S.secours.appel; suit(); }, 'r-lien')];
}
function nimes() {
  if (E.risque?.id !== 'incendie') return null; const v = S.secours.avion, a = v && ar.appareil();
  return [$('h3', {}, 'Bombardier d’eau venu de Nîmes'),
    liste('Appareil demandé', v?.type || '', [['', 'Aucun'], ...Object.entries(AVIONS).map(([k, q]) => [k, `${q.nom}, ${q.kmh} km/h`])], q => { if (q) S.secours.avion = { type: q, t: v?.t ?? (E.etat === 'fini' ? Math.round(E.t) : 0) }; else delete S.secours.avion; suit(); }),
    a && [$('p', { class: 'r-consigne r-vol' }, `Demandé à ${quand(a.t0)} : ${Math.round(a.s / 60)} min de vol seul, ${Math.round(a.m / 1000)} km. `, marque('supposé', 'vitesse maximale, à vol d’oiseau')), note('Ni la décision, ni le décollage, ni le remplissage ne sont comptés. L’outil ne calcule aucun effet sur le feu : la surface brûlée ne change pas.'), E.etat === 'fini' && bouton('Le demander à l’heure montrée', () => { S.secours.avion.t = Math.round(E.t); suit(); }, 'r-second r-large', { 'data-cle': 'vol-heure' })]];
}
const bascule = (oui, non, etat, f, cle) => bouton(etat ? non : oui, () => { f(!etat); redessine(); }, 'r-second r-large', { 'aria-pressed': String(etat), 'data-cle': cle });
/** Le résultat de l'étape, et si l'heure des renforts est passée. */
const boiteDetours = r => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const d of r?.routes?.detours || []) for (const q of d?.traces || []) for (let k = 0; k < q.p.length; k += 2) { const x = q.x + q.p[k], y = q.y + q.p[k + 1]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b[0] < Infinity ? [b[0] - 300, b[1] - 300, b[2] + 300, b[3] + 300] : null; };
const passe = r => { const n = ar.renforts(r); return !!n && E.t >= n.t; };
export const etape = {
  id: 'secours', nom: 'Secours', faite: () => !!vue.courant()?.secours?.centres?.length,
  cle: () => { const r = vue.courant(); return [carte.couche('pompiers'), carte.couche('zones'), vue.visible(), E.etat, !!E.branche, E.nom, !!E.J, vise, r?.secours?.no, r?.routes?.no, !!r?.routes, !!r?.secours, passe(r), JSON.stringify(S.secours), S.heureDebut, S.evenements.length, !!centres, panne, L.commune?.i, L.selection?.nom, E.risque?.id, E.point?.join()].join(); },
  contenu: () => {
    if (!panne) lis(); sim.secoursSeuls();
    const r = vue.courant(), pres = (centres || []).map(c => { const d = ar.destination() || c; return { ...c, d: Math.hypot(c.x - d.x, c.y - d.y) }; }).sort((a, b) => a.d - b.d), I = S.secours.indisponibles, n = ar.renforts(r), D = r && r !== ar.solo ? ar.lignesDetours(r) : [];
    return [
      $('h2', {}, 'Secours'),
      n && (passe(r) ? $('p', { class: 'r-alerte r-renforts', role: 'status' }, `${ar.RENFORTS} : ${n.pourquoi}. Les délais ci-dessous supposent encore un équipage libre. `, marque('supposé', ar.SOURCE_RENFORTS)) : note(`Les moyens locaux suffisent probablement jusqu’à ${quand(n.t)}. Ensuite, ${n.pourquoi}. `, marque('supposé', ar.SOURCE_RENFORTS))),
      arrivee(r), pointVise(), $('h3', {}, 'Réglages'), heureAppel(r), champ(REGLAGES.miseEnRoute, S.secours, suit),
      deplie(`Centres indisponibles : ${I.length || 'aucun'}`, panne ? [note('La liste des centres n’a pas pu être lue.'), bouton('Réessayer', () => { panne = false; redessine(); }, 'r-second')] : [...pres.slice(0, 8), ...pres.slice(8).filter(c => I.includes(c.nom))].map(coche)),
      E.risque && E.risque.id !== 'route' && [$('h3', {}, 'Routes coupées'), D.map(([t, s, o]) => $('p', { class: 'r-consigne r-detour' }, `${t} `, marque(s, o))), D.length > 0 && boiteDetours(r) && bouton('Voir le détour', () => carte.voirBoite(boiteDetours(r)), 'r-second r-large', { 'data-cle': 'voir-detour' }), !D.length && note('Aucune route coupée par vous. Celles que le danger ferme sont déjà comptées.'), !E.niveaux && bouton('Couper une route sur la carte', commence, 'r-second r-large', { 'data-cle': 'coupe-route' })],
      nimes(),
      $('h3', {}, 'Sur la carte'),
      bascule('Montrer les casernes', 'Cacher les casernes', carte.couche('pompiers'), v => carte.couche('pompiers', v), 'casernes'), bascule('Montrer les trajets', 'Cacher les trajets', vue.visible(), vue.visible, 'trajets'), bascule('Montrer les zones à 10, 15 et 20 min', 'Cacher les zones à 10, 15 et 20 min', carte.couche('zones'), v => carte.couche('zones', v), 'zones'),
      note('Le centre le plus proche n’est pas toujours celui qui part : le SDIS décide selon ses équipages. L’outil ne connaît pas les effectifs. Les secours arrivent sur place, leur action sur le danger n’est pas calculée.'),
    ];
  },
  vise: () => vise, touche: p => { S.secours.point = { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }; vise = false; suit(); },
};
