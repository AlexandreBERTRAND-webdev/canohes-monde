// Étape 1 : le lieu. Une commune par la liste, une adresse ou un clic sur la carte ; puis, si l'on veut, un quartier dessiné ou un établissement.
import { cherche } from '../../../jeu/src/interface/adresses.js';
import * as lieu from '../lieu.js';
import * as carte from '../vue/carte.js';
import { nomType } from '../calcul/bilan.js';
import { E } from '../simulation.js';
import { $, bouton, titre, consigne, alerte, note, rang, liste, deplie, marque } from './commun.js';
import { nombre } from './textes.js';
import { redessine, monde } from './panneau.js';
import * as partage from './partage.js';

const { L } = lieu;
let texte = '', reponses = [], message = '', essai = 0;
async function demande() {
  const t = texte.trim(), n = ++essai; reponses = [];
  if (t.length < 3) { message = 'Écrivez au moins trois lettres.'; return redessine(); }
  message = 'Recherche en cours…'; redessine();
  try {
    const r = await cherche(t); if (n !== essai) return;
    reponses = r.lieux; message = r.lieux.length ? 'Choisissez un résultat.' : r.ailleurs ? `« ${r.ailleurs} » est hors des Pyrénées-Orientales.` : 'Aucun lieu de ce nom dans les Pyrénées-Orientales.';
  } catch { if (n === essai) message = 'La recherche ne répond pas. Vérifiez la connexion, ou choisissez la commune dans la liste.'; }
  redessine();
}
function prend(r) {
  const p = { nom: r.nom, x: r.cx ?? r.x, y: r.cy ?? r.y };
  reponses = []; message = '';
  if (!lieu.choisisPoint(p)) { message = 'Ce lieu est hors du département.'; return redessine(); }
  texte = r.nom; carte.va(p); redessine();
}
function choix() {
  const C = [...lieu.communes()].sort((a, b) => a.n.localeCompare(b.n, 'fr'));
  return [
    liste('Commune', L.commune?.i || '', [['', `Choisir parmi les ${C.length} communes`], ...C.map(c => [c.i, c.n])], i => lieu.choisisCommune(lieu.parInsee(i))),
    $('form', { class: 'r-cherche', on: { submit: e => { e.preventDefault(); demande(); } } },
      $('label', { class: 'r-champ' }, $('span', {}, 'Ou une adresse, un lieu-dit'), $('input', { type: 'search', class: 'r-texte', value: texte, 'data-cle': 'adresse', autocomplete: 'off', enterkeyhint: 'search', on: { input: e => { texte = e.target.value; } } })),
      $('button', { type: 'submit', class: 'r-second' }, 'Chercher')),
    message && $('p', { class: 'r-note', role: 'status' }, message),
    reponses.length > 0 && $('ul', { class: 'r-reponses' }, reponses.map(r => $('li', {}, bouton(r.nom, () => prend(r))))),
    L.commune && bouton(carte.planOuvert() ? 'Touchez une commune sur la carte' : 'Ou choisir sur la carte du département', () => carte.plan(!carte.planOuvert()), 'r-second r-large', { 'aria-pressed': String(carte.planOuvert())}),
  ];
}
function precise() {
  const S = L.selection, T = L.trace;
  if (T) return [
    $('h3', {}, 'Dessiner un quartier'), consigne(`Touchez la carte pour poser les coins. ${T.length < 3 ? `Il en faut au moins trois : ${T.length} posé${T.length > 1 ? 's' : ''}.` : `${T.length} coins posés.`}`),
    rang(bouton('Terminer', lieu.finisTrace, 'r-second r-fort', { disabled: T.length < 3 }), bouton('Retirer le dernier', lieu.retirePoint, 'r-second', { disabled: !T.length }), bouton('Annuler', lieu.annuleTrace, 'r-second')),
    bouton('Poser un coin au centre de la carte', () => lieu.ajoutePoint(carte.centre()), 'r-lien', { 'data-cle': 'coin' }),
  ];
  const G = new Map(); for (const e of lieu.etablissements(L.commune)) if (e.type !== 'epuration' && e.nom) { if (!G.has(e.type)) G.set(e.type, []); G.get(e.type).push(e); }
  const TOUS = [...G.values()].flat();
  return [
    $('h3', {}, 'Préciser (facultatif)'),
    S ? [
      consigne('Le bilan porte sur : ', $('b', {}, S.nom), S.type === 'etablissement' ? `, et ses abords à ${S.rayon} m.` : '.'),
      S.type === 'quartier' && $('label', { class: 'r-champ' }, $('span', {}, 'Nom du quartier'), $('input', { type: 'text', class: 'r-texte', value: S.nom, maxlength: 60, 'data-cle': 'nom', on: { change: e => lieu.nomme(e.target.value) } })),
      rang(bouton('Voir la sélection', () => carte.voirLieu(), 'r-second', { disabled: !monde() }), bouton('Revenir à toute la commune', lieu.oublieSelection, 'r-second')),
    ] : note('Sans précision, le scénario et le bilan portent sur toute la commune.'),
    bouton(S?.type === 'quartier' ? 'Dessiner un autre quartier' : 'Dessiner un quartier', () => { carte.plan(false); lieu.commenceTrace(); }, 'r-second r-large', { disabled: !monde(), 'data-cle': 'dessiner' }),
    TOUS.length > 0 && $('label', { class: 'r-champ' }, $('span', {}, 'Ou un établissement'), $('select', { 'data-cle': 'etab', on: { change: e => { const q = TOUS[+e.target.value]; if (e.target.value !== '' && q) { lieu.choisisEtablissement(q); carte.voirLieu(); } } } },
      $('option', { value: '' }, 'École, camping, établissement de santé…'), [...G].map(([t, L2]) => $('optgroup', { label: nomType(t) }, L2.map(e => $('option', { value: TOUS.indexOf(e), selected: S?.type === 'etablissement' && S.x === e.x && S.y === e.y }, e.nom)))))),
  ];
}
export const etape = {
  id: 'lieu', nom: 'Lieu', faite: () => !!L.commune,
  cle: () => [L.commune?.i, L.adresse?.nom, L.selection?.nom, L.selection?.x, L.trace?.length, L.erreur, carte.planOuvert(), message, reponses.length, E.etat, partage.cle()].join(),
  contenu: () => [
    $('h2', {}, L.commune ? L.commune.n : 'Quelle commune ?'),
    L.commune && $('p', { class: 'r-note' }, `${nombre(L.commune.h || 0)} habitants. `, marque('officiel', 'INSEE, population municipale'), L.adresse && ` Repère : ${L.adresse.nom}.`),
    alerte(L.erreur), L.erreur && bouton('Réessayer', lieu.lis, 'r-second'),
    !L.pret && !L.erreur && note('Lecture de la liste des communes…'),
    L.pret && !L.commune && note('Choisissez dans la liste, cherchez une adresse, ou touchez une commune sur la carte.'),
    L.pret && !L.trace && (L.commune ? deplie('Changer de commune', choix()) : choix()),
    L.pret && L.commune && precise(),
    L.pret && !L.trace && partage.ouvrir(),
    note('Fond : IGN, cadastre, Copernicus, Sentinel-2 cloudless par EOX, © contributeurs OpenStreetMap. Outil d’étude non officiel, par Alexandre Bertrand.'),
  ],
  vise: () => !!L.trace, touche: lieu.ajoutePoint,
};
