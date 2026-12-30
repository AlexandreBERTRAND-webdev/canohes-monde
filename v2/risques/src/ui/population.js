// Étape 4 : la population. Qui part, où, comment, quand ; ce que ça donne à l'heure de la frise ; partir, partir plus tôt ou rester.
import { L, communes } from '../lieu.js';
import * as sim from '../simulation.js';
import { S, REGLAGES, deplace, retire, ajoute } from '../scenario.js';
import * as ev from '../evacuer.js';
import * as vue from '../vue/evacuation.js';
import * as carte from '../vue/carte.js';
import { $, note, champ, curseur, liste, marque, bouton, alerte, consigne, rang, deplie } from './commun.js';
import { nombre, rond } from './textes.js';
import { deuxHeures } from './frise.js';
import { dureePrevue } from './deroule.js';
import { redessine, va } from './panneau.js';

/** « rd 914 » s'écrit D914, comme sur les panneaux. */
const nomDe = n => (/^r?[dn] ?\d/i.test(n) ? n.toUpperCase().replace(/^R?([DN]) ?/, '$1') : n[0].toUpperCase() + n.slice(1));
const { E, R } = sim, H = {}; let vise = false, heureOrdre = null;
const change = () => { sim.suitReglages(); redessine(); }, quand = t => { const [a, b] = deuxHeures(t); return a ? `${b} (${a})` : b; }, SOURCE = 'comportements et voitures supposés, habitants INSEE';
/** Ce qui décrit le lieu et les réglages tant que rien n'est calculé : le résultat montré, sinon le scénario en cours. */
const vu = () => { const r = vue.courant(); return r?.scenario ? r : { ...ev.solo, scenario: S }; };
const zoneDe = q => ({ nom: q.nom, x: Math.round(q.x * 10) / 10, y: Math.round(q.y * 10) / 10, poly: Array.from(q.poly, v => Math.round(v * 10) / 10), ...(q.type === 'etablissement' ? { genre: q.genre } : {}) });
const commune = c => ({ nom: c.n, commune: c.i }), nomPropose = r => ev.propose(r)[0].nom;

function quiPart(r) {
  const P = S.population, Z = P.zones, q = L.selection, seule = Z.length === 1 && Z[0], v = !Z.length ? '' : seule && seule.commune === L.commune.i && !seule.menace ? 'commune' : seule && q && seule.nom === q.nom ? 'selection' : 'autre', menace = r !== ev.solo && ev.propose(r)[0].menace;
  const voisines = communes().filter(c => !Z.some(z => z.commune === c.i) && c !== L.commune).sort((a, b) => Math.hypot(a.x - L.commune.x, a.y - L.commune.y) - Math.hypot(b.x - L.commune.x, b.y - L.commune.y)).slice(0, 15);
  const z = seule && !seule.commune ? seule : null, etab = z?.genre && z.genre !== 'camping';
  return [
    $('h3', {}, 'Qui part'),
    liste('Zone à évacuer', v, [['', `Proposé : ${nomPropose(r)}`], ...(menace || v === 'commune' ? [['commune', `Toute la commune de ${L.commune.n}`]] : []), ...(q ? [['selection', q.nom]] : []), ...(v === 'autre' ? [['autre', Z.map(z => z.nom).join(', ')]] : [])], v => { P.zones = v === 'commune' ? [commune(L.commune)] : v === 'selection' ? [zoneDe(q)] : v === 'autre' ? Z : []; change(); }),
    Z.length > 1 && $('ul', { class: 'r-zones' }, Z.map((z, i) => $('li', {}, $('span', {}, z.nom), bouton('Enlever', () => { P.zones = Z.filter(k => k !== z); change(); }, 'r-second', { 'aria-label': `Enlever ${z.nom}`, 'data-cle': `z${i}-non` })))),
    liste('Évacuer aussi une autre commune', '', [['', 'Aucune autre'], ...voisines.map(c => [c.i, c.n])], v => { const c = voisines.find(c => c.i === v); if (!c) return; P.zones = [...(Z.length ? Z : [commune(L.commune)]), commune(c)]; change(); }),
    !q && bouton('Dessiner un quartier ou choisir un établissement', () => va('lieu'), 'r-second r-large', { 'data-cle': 'vers-lieu' }),
    z && z.genre !== 'camping' && [curseur(etab ? 'Personnes dans l’établissement' : 'Personnes en plus des habitants', ev.presentsDe(z), { min: 0, max: etab ? 2000 : 5000, pas: etab ? 10 : 50 }, '', n => { z.presents = n; }, $('small', { class: 'r-aide' }, etab ? 'À remplacer par l’effectif réel : l’outil ne le connaît pas.' : 'Plage, marché, événement. Une plage compte peu d’habitants : indiquez ici les baigneurs.'), null, change)],
    champ(REGLAGES.saison, P, change), champ(REGLAGES.part, P, change),
  ];
}
function combien(r) {
  const m = r.evac; if (!m) return consigne('Calcul de l’évacuation…'); if (m.erreur) return [alerte('L’évacuation n’a pas pu être calculée : lecture des routes interrompue.'), bouton('Réessayer', () => { ev.oublie(r); sim.populationSeule(); redessine(); }, 'r-second r-fort')];
  const s = m.bilan.reduce((a, b) => ({ habitants: a.habitants + b.habitants, emplacements: a.emplacements + b.emplacements, campings: a.campings + b.campings, inconnus: a.inconnus + b.inconnus, presents: a.presents + b.presents }), { habitants: 0, emplacements: 0, campings: 0, inconnus: 0, presents: 0 }), ete = r.scenario.population.saison === 'ete';
  const X = [s.habitants >= 1 && `${rond(s.habitants)} habitants`, s.emplacements > 0 && `${rond(s.emplacements * 3)} personnes dans ${s.campings} camping${s.campings > 1 ? 's' : ''}`, s.presents > 0 && `${nombre(s.presents)} personnes ajoutées par vous`].filter(Boolean);
  return [
    m.vide ? alerte(s.campings && !ete ? 'Personne ici hors saison : ce camping est compté l’été seulement.' : 'Personne à évacuer ici : aucun logement connu dans cette zone.') : m.sims && $('p', { class: 'r-phrase r-partants' }, `${ev.fourchetteDe(m, 'partent')} personnes partent${m.mode === 'pied' ? ', à pied' : `, avec ${ev.fourchetteDe(m, 'voitures')} voitures`}.`),
    m.sims && $('p', { class: 'r-note r-origine' }, marque('supposé', SOURCE)),
    X.length > 0 && note(`Présents dans ${ev.nomZones(r)} : ${X.join(', ')}. `, marque('estimé', 'INSEE 2023, bâtiments et campings IGN')),
    ete && !s.campings && !s.inconnus && !m.vide && note('Aucun camping connu dans cette zone : l’outil y compte autant de monde l’été que hors saison.'),
    ete && s.inconnus > 0 && note(`${s.inconnus} camping${s.inconnus > 1 ? 's' : ''} sans nombre d’emplacements connu : pas compté${s.inconnus > 1 ? 's' : ''}.`),
    ete && note('Résidences secondaires, hôtels et visiteurs d’un jour ne sont pas comptés : l’été, il y a plus de monde.'),
    m.loin >= 1 && note(`${rond(m.loin)} personnes habitent à plus de 600 m d’une route connue : elles ne sont pas dans ce calcul.`),
    m.sansLieu && alerte(m.mode === 'pied' ? 'Aucune hauteur assez grande dans les environs : baissez la hauteur demandée ou partez en voiture.' : 'Aucun lieu d’accueil : choisissez-en un.'),
  ];
}
function ouAller(r) {
  const P = S.population, D = P.destinations, haut = ev.versHauteur(r), pied = ev.modeDe(r.scenario) === 'pied', retenus = ev.lieuxDe(r), choisi = s => retenus.some(d => d.nom === s.nom && Math.abs(d.x - s.x) < 1);
  const c = L.commune, pres = (ev.accueil.salles || []).map(s => ({ ...s, d: Math.hypot(s.x - c.x, s.y - c.y) })).sort((a, b) => choisi(b) - choisi(a) || a.d - b.d).slice(0, 12), garde = () => (D.length ? D : retenus.map(d => ({ nom: d.nom, x: d.x, y: d.y })));
  const coche = (s, i) => { const t = ev.menaceSur(r, s), n = $('input', { type: 'checkbox', 'data-cle': 'a' + i, 'data-lieu': s.nom, on: { change: e => { const G = garde().filter(d => !(d.nom === s.nom && Math.abs(d.x - s.x) < 1)); P.destinations = e.target.checked ? [...G, { nom: s.nom, x: s.x, y: s.y }] : G; change(); } } }); n.checked = choisi(s); return $('label', { class: 'r-case' }, n, $('span', {}, s.nom, $('small', {}, `${nombre(Math.round(s.d / 100) / 10)} km, ${s.places ? `${s.places[0]} à ${s.places[1]} places théoriques` : 'places inconnues'}${t < Infinity ? '. Menacé dans ce scénario' : ''}`))); };
  return [
    $('h3', {}, 'Où aller'), champ(REGLAGES.mode, P, change),
    pied && champ(REGLAGES.marche, P, change),
    haut ? [champ(REGLAGES.hauteur, P, change), note('Chacun marche vers le terrain le plus proche à cette altitude, sans traverser de rivière hors d’un pont. L’outil ne connaît ni les murs ni les clôtures : il ajoute 20 % de chemin.')] : [
      !D.length && retenus.length > 0 && note(`Proposé : ${retenus.map(d => d.nom).join(' et ')}, les salles les plus proches hors de la zone et loin du danger.`),
      ev.alertesLieux(r).map(alerte),
      D.filter(d => d.ajoute).map((d, i) => $('div', { class: 'r-ajoute' }, $('b', {}, 'Lieu ajouté par la mairie'), $('label', { class: 'r-champ' }, $('span', {}, 'Nom'), $('input', { type: 'text', class: 'r-texte', maxlength: 80, value: d.nom, 'data-cle': `n${i}`, on: { change: e => { d.nom = e.target.value.trim() || 'Lieu de la mairie'; change(); } } })), $('label', { class: 'r-champ' }, $('span', {}, 'Places'), $('input', { type: 'number', class: 'r-texte', min: 0, max: 20000, value: d.places ?? '', 'data-cle': `p${i}`, on: { change: e => { const n = Math.round(+e.target.value); if (n > 0) d.places = Math.min(20000, n); else delete d.places; change(); } } })), bouton('Enlever ce lieu', () => { P.destinations = D.filter(k => k !== d); change(); }, 'r-second'))),
      vise ? [consigne('Touchez la carte à l’endroit du lieu d’accueil.'), rang(bouton('Au centre de la carte', () => pose(carte.centre()), 'r-second', { 'data-cle': 'lieu-centre' }), bouton('Annuler', () => { vise = false; redessine(); }, 'r-second'))] : bouton('Ajouter un lieu sur la carte', () => { vise = true; redessine(); }, 'r-second r-large', { 'data-cle': 'lieu-ajoute', disabled: !E.J }),
      ev.accueil.panne ? [note('La liste des salles n’a pas pu être lue.'), bouton('Relire la liste des salles', () => { ev.lisAccueil().then(() => sim.populationSeule()); }, 'r-second')] : deplie(`Salles et gymnases : ${retenus.filter(d => !d.ajoute).length} retenu${retenus.filter(d => !d.ajoute).length > 1 ? 's' : ''}`, pres.map(coche), note('Aucune salle n’est un lieu d’accueil tant que la mairie ne l’a pas confirmé. '), $('p', { class: 'r-note' }, marque('supposé', 'ministère des Sports, une personne pour 4,5 à 5,5 m²'))),
    ],
  ];
}
function pose(p) { const D = S.population.destinations; S.population.destinations = [...D, { nom: `Lieu de la mairie${D.some(d => d.ajoute) ? ` ${D.filter(d => d.ajoute).length + 1}` : ''}`, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, ajoute: true }]; vise = false; change(); }

const evacuer = () => S.evenements.find(e => e.type === 'ordre' && e.valeur.action === 'evacuer');
const bouge = (e, t) => () => { deplace(e, Math.max(0, Math.min(dureePrevue(), t))); sim.branche(); redessine(); };
function ordre(r) {
  const T = [$('h3', {}, 'L’ordre d’évacuer')]; if (!E.risque || E.risque.id === 'route') return [...T, note('Sans danger choisi, l’outil donne le nombre de personnes, de voitures et la durée. Choisissez un danger pour donner un ordre à une heure.')];
  if (E.niveaux || E.risque.id === 'seisme' || (E.risque.id === 'submersion' && E.valeurs.submersion.methode === 'statique')) return [...T, note(E.risque.id === 'seisme' ? 'Un séisme ne laisse pas le temps d’évacuer avant : la durée ci-dessous vaut pour un départ après la secousse.' : 'Ce calcul montre un niveau de la mer, sans heures. Pour dater un ordre, choisissez la méthode « Avec le temps de remplissage » à l’étape Danger.')];
  const e = evacuer(), max = Math.floor(dureePrevue() / 300) * 300, occupe = !!E.branche || E.etat === 'calcul';
  if (!e) { const t = Math.min(max, heureOrdre ?? 0); return [...T, curseur('Heure de l’ordre', t, { min: 0, max, pas: 300 }, '', v => { heureOrdre = v; }, null, quand), bouton('Lancer l’évacuation', () => { sim.ordonne(Math.min(max, heureOrdre ?? 0)); if (E.etat === 'fini') sim.va(Math.min(E.duree, Math.min(max, heureOrdre ?? 0) + 2700)); redessine(); }, 'r-go', { 'data-cle': 'ordonne', disabled: occupe })]; }
  const a = S.evenements.find(q => q.type === 'ordre' && q.valeur.action === 'abri' && q.t >= e.t);
  return [...T, $('p', { class: 'r-consigne r-ordre' }, `Donné à ${quand(e.t)}. `, marque('supposé', 'votre scénario')),
    rang(bouton('Une heure plus tôt', bouge(e, e.t - 3600), 'r-second', { 'data-cle': 'ordre-tot', disabled: e.t <= 0 || occupe }), bouton('Une heure plus tard', bouge(e, e.t + 3600), 'r-second', { 'data-cle': 'ordre-tard', disabled: e.t >= max || occupe })),
    rang(E.etat === 'fini' && bouton('Le donner à l’heure montrée', bouge(e, Math.round(E.t / 60) * 60), 'r-second', { 'data-cle': 'ordre-ici', disabled: occupe }), bouton('Retirer l’ordre', () => { retire(e); if (a) retire(a); E.etat === 'fini' ? sim.branche() : change(); redessine(); }, 'r-second', { 'data-cle': 'ordre-non', disabled: occupe })),
    a ? note(`À partir de ${quand(a.t)}, ceux qui sont encore chez eux y restent, à l’abri.`) : E.etat === 'fini' && E.t > e.t && bouton('À partir de maintenant, rester à l’abri', () => { ajoute('ordre', E.t, { action: 'abri', zone: '' }); sim.branche(); redessine(); }, 'r-second r-large', { 'data-cle': 'ordre-abri', disabled: occupe }),
    R.B && note('A garde l’ordre de départ, B porte le changement. Le bilan compare les deux.')];
}
const compteur = r => { const m = r.evac, c = ev.compteurs(m, E.t), f = v => nombre(v); H.compte = ['total', 'partir', 'route', 'arrives', 'bloques'].map(k => [k, $('dd', { 'data-compte': k }, f(c[k]))]); const noms = { total: 'Personnes qui partent', partir: 'Pas encore parties', route: 'En route', arrives: 'Arrivées', bloques: 'Dont bloquées' };
  return $('dl', { class: 'r-chiffres r-compteur' }, H.compte.map(([k, d]) => $('div', {}, $('dt', {}, noms[k]), d))); };
function resultat(r) {
  const m = ev.bon(r); H.compte = null; if (!m) return null; const s = m.sims, pied = m.mode === 'pied', dur = h => sim.heures(s[h].fin - m.debut), X = ev.troisChoix(r), t = r.scenario.danger.type, rester = ev.RESTER[t];
  const temps = pied && note(`Temps de marche : ${sim.heures(m.temps.milieu)} pour la moitié des gens, ${sim.heures(m.temps.long)} pour les plus loin, à ${nombre(r.scenario.population.marche)} km/h. `, marque('supposé', 'relief IGN'));
  const F = (m.attente || []).filter(w => w.v >= 3 && w.s >= 60), files = !pied && (F.length ? [$('h3', {}, 'Files supposées'), $('ul', { class: 'r-files' }, F.slice(0, 3).map(w => $('li', {}, `${nomDe(w.nom)} : jusqu’à ${rond(w.v)} voitures, ${sim.heures(w.s)} d’attente${r.fictif ? '' : ` à ${sim.heures(w.t)}`}. La route laisse entrer ${rond(w.capacite)} voitures par heure.`))), $('p', { class: 'r-note' }, marque('supposé', 'capacité des routes selon leur classe, sans carrefour réglé ni accident'))] : note('Aucune file notable : les routes suffisent à ce nombre de voitures.'));
  if (r.fictif) return [$('h3', {}, 'Durée'), $('p', { class: 'r-phrase r-duree' }, `Durée minimale : ${ev.dureeEntre(s.bas.fin - m.debut, s.haut.fin - m.debut)}, de l’ordre au dernier arrivé.`), $('p', { class: 'r-note r-origine' }, marque('supposé', 'sans accident, ni panne, ni trafic de passage')), temps, s.retenu.bloques >= 1 && alerte(`${ev.fourchetteDe(m, 'bloques')} personnes n’ont aucun chemin ouvert.`), files];
  return [
    $('h3', {}, 'À l’heure de la frise'), compteur(r), $('p', { class: 'r-note' }, marque('supposé', 'hypothèse moyenne')),
    $('h3', {}, 'Avant ou après le danger'), $('p', { class: 'r-phrase r-marge' }, ev.phraseMarge(m)), $('p', { class: 'r-note r-origine' }, marque('supposé', 'de l’hypothèse la plus rapide à la plus lente')),
    note(`Derniers arrivés ${dur('retenu')} après l’ordre, entre ${dur('bas')} et ${dur('haut')} selon les hypothèses.${s.retenu.fin > E.duree ? ' C’est après la fin du scénario.' : ''}`),
    m.dernier < Infinity ? $('p', { class: 'r-consigne r-dernier' }, `Dernier départ possible : ${quand(m.dernier)}. Ensuite, au moins 5 % des gens de la zone n’ont plus de sortie. `, marque('supposé', 'routes coupées par le danger ou par vous')) : note(s.retenu.bloques >= 1 ? 'Moins de 5 % des gens de la zone perdent leur sortie : l’outil ne donne pas de dernier départ pour toute la zone. Évacuez la zone menacée ou un quartier pour le connaître.' : 'Dernier départ possible : aucun, la sortie reste ouverte pendant tout ce scénario.'),
    $('p', { class: 'r-consigne r-avancer' }, `${ev.phraseAvance(r)} `, marque('supposé', 'même calcul, ordre avancé')),
    s.retenu.bloques >= 1 && alerte(`${ev.fourchetteDe(m, 'bloques')} personnes restent bloquées, sans chemin ouvert. Elles sont marquées d’une croix sur la carte.`), temps, files,
    $('h3', {}, 'Partir ou rester'),
    $('table', { class: 'r-tableau r-trois' }, $('caption', {}, 'Trois choix comparés ', marque('supposé', 'mêmes hypothèses')), $('thead', {}, $('tr', {}, ['', 'Partir', m.debut < 3600 ? 'Partir dès le début' : 'Partir 1 h plus tôt', 'Rester à l’abri'].map(t => $('th', { scope: 'col' }, t)))), $('tbody', {}, X.map(([n, V]) => $('tr', {}, $('th', { scope: 'row' }, n), V.map(v => $('td', {}, v)))))),
    note('Être chez soi quand le danger arrive ne dit pas si le bâtiment protège : l’outil ne le sait pas.'), rester && $('p', { class: 'r-note' }, `${rester[0]} `, marque(rester[1], rester[2])),
  ];
}
export const etape = {
  id: 'population', nom: 'Population', faite: () => !!evacuer(),
  cle: () => { const r = vue.courant(); return [L.commune?.i, L.selection?.nom, JSON.stringify(S.population), JSON.stringify(S.evenements), S.heureDebut, !!ev.accueil.salles, ev.accueil.panne, E.etat, E.nom, !!R.B, !!E.branche, E.risque?.id, E.risque?.id === 'submersion' && E.valeurs.submersion.methode, !!E.J, vise, vue.visible(), r?.evac?.no, r?.noEvac, r?.fictif, !!r?.local, !!evacuer() && E.t > evacuer().t].join(); },
  contenu: () => {
    if (!L.commune) return [$('h2', {}, 'Population'), note('Choisissez d’abord une commune.')];
    ev.veut(); if (!ev.accueil.panne) ev.lisAccueil(); sim.populationSeule(); const r = vu(), calcul = E.etat === 'calcul';
    return [
      $('h2', {}, 'Population'),
      $('p', { class: 'r-consigne' }, `${L.commune.n} : ${nombre(L.commune.h || 0)} habitants permanents. `, marque('officiel', 'INSEE, population municipale')),
      calcul ? consigne('Le calcul du danger est en cours. L’évacuation suivra.') : combien(r), !calcul && ordre(r), !calcul && resultat(r),
      quiPart(r), ouAller(r), champ(REGLAGES.preparation, S.population, change),
      $('h3', {}, 'Sur la carte'), bouton(vue.visible() ? 'Cacher l’évacuation' : 'Montrer l’évacuation', () => { vue.visible(!vue.visible()); redessine(); }, 'r-second r-large', { 'aria-pressed': String(vue.visible()), 'data-cle': 'evac-carte' }), bouton('Voir toute l’évacuation', () => { vue.visible(true); vue.voir(); redessine(); }, 'r-second r-large', { 'data-cle': 'evac-voir', disabled: !E.J || !ev.bon(r) }),
      $('p', { class: 'r-consigne r-decide' }, `${ev.DECIDE} `, marque('officiel', 'préfecture des Pyrénées-Orientales')),
      note('Les files sont supposées : aucune donnée ouverte ne permet de prévoir le trafic d’une évacuation dans le département. Une route ne laisse jamais passer plus que sa capacité.'),
    ];
  },
  vise: () => vise, touche: pose,
  maj: () => { const r = vue.courant(), m = r && ev.bon(r); if (!m || r.fictif || !H.compte?.[0][1].isConnected) return; const c = ev.compteurs(m, E.t); for (const [k, d] of H.compte) { const t = nombre(c[k]); if (d.textContent !== t) d.textContent = t; } },
};
