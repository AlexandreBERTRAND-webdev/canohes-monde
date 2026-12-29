// Interface : réglages à gauche, bilan à droite, temps et points de vue en bas.
import { el } from '../../../jeu/src/interface/dom.js';
import { cherche } from '../../../jeu/src/interface/adresses.js';
import { nomType } from '../calcul/bilan.js';
import * as camera from '../vue/camera.js';
import * as traces from '../vue/traces.js';
import { RISQUES, AVERTISSEMENT, COURT } from './scenarios.js';
import { E, MODES, habille, lance, arrete, change, regle, choisisCommune, quatre } from '../app.js';

const H = {}, $ = (t, p, ...e) => el(t, p, ...e), svg = (t, a) => { const n = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) n.setAttribute(k, a[k]); return n; };
const NF = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
/** Un chiffre estimé s'arrondit : 6 732 habitants laisserait croire à un recensement. */
export const rond = n => { if (n < 1) return '0'; const p = n < 20 ? 1 : n < 200 ? 10 : n < 2000 ? 50 : n < 20000 ? 100 : 1000; return NF.format(Math.round(n / p) * p); };
const entre = (a, b) => (rond(a) === rond(b) ? rond(a) : `${rond(a)} à ${rond(b)}`);
const dec = (n, c = 1) => n.toLocaleString('fr-FR', { minimumFractionDigits: c, maximumFractionDigits: c });
export const duree = s => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h${s % 3600 >= 60 ? ' ' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') : ''}`);
const sans = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function etape(t, p) { const e = document.getElementById('etape'); if (e) { e.textContent = t; document.querySelector('#barre i').style.width = p + '%'; } }
export const message = t => { if (H.message) H.message.textContent = t || ''; };

export function construit() {
  H.liste = $('ul', { hidden: true });
  const champ = $('input', { type: 'search', placeholder: 'Commune ou adresse', 'aria-label': 'Commune ou adresse des Pyrénées-Orientales', autocomplete: 'off' });
  let n = 0;
  champ.addEventListener('input', async () => {
    const q = sans(champ.value), moi = ++n;
    if (!q) return (H.liste.hidden = true);
    const C = E.communes.filter(c => sans(c.n).includes(q)).sort((a, b) => sans(a.n).indexOf(q) - sans(b.n).indexOf(q)).slice(0, 7), ligne = (t, f) => $('li', {}, $('button', { type: 'button', on: { click: () => { f(); H.liste.hidden = true; champ.value = ''; } } }, t));
    const L = C.map(c => ligne(c.n, () => { arrete(); choisisCommune(c); }));
    H.liste.replaceChildren(...L); H.liste.hidden = !L.length;
    if (q.length > 4 && C.length < 3) { await new Promise(f => setTimeout(f, 300)); if (moi !== n) return; try { const r = await cherche(champ.value); if (moi !== n) return; H.liste.replaceChildren(...L, ...r.lieux.map(l => ligne(l.nom, () => camera.va(l.x, l.y, 700)))); H.liste.hidden = !H.liste.children.length; } catch { /* sans adresses, les communes suffisent */ } }
  });
  const form = $('form', { role: 'search', on: { submit: e => { e.preventDefault(); H.liste.querySelector('button')?.click(); } } }, champ, H.liste);
  H.commune = $('span', { class: 'quoi' });
  H.gauche = $('aside', { class: 'gauche', 'aria-label': 'Réglages' }); H.droite = $('aside', { class: 'droite', 'aria-label': 'Résultats', 'aria-live': 'polite' });
  H.legende = $('div', { class: 'legende', hidden: true }); H.message = $('div', { class: 'message', role: 'status' });
  H.mode = $('select', { 'aria-label': 'Ce que montre la carte', on: { change: e => { E.mode = e.target.value; habille(); } } });
  H.routes = $('button', { type: 'button', 'aria-pressed': 'true', on: { click: () => { E.voitRoutes = E.voitRoutes === false; traces.montre('coupees', E.voitRoutes); rafraichis(); } } }, 'Routes coupées');
  H.affichage = $('div', { class: 'affichage', hidden: true }, H.mode, H.routes);
  H.lieux = $('div', { class: 'lieux', 'aria-hidden': 'true' });
  H.joue = $('button', { type: 'button', on: { click: () => { if (E.t >= E.duree) E.t = 0; E.lecture = !E.lecture; rafraichis(); } } });
  H.vitesse = $('select', { 'aria-label': 'Vitesse de lecture', on: { change: e => { E.vitesse = +e.target.value; } } }, ...[[1, 'Temps réel'], [60, '1 min par seconde'], [120, '2 min par seconde'], [600, '10 min par seconde'], [1800, '30 min par seconde'], [3600, '1 h par seconde'], [10800, '3 h par seconde']].map(([v, t]) => $('option', { value: v }, t)));
  H.heure = $('span', { class: 'heure' }); H.curseur = $('input', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Moment de la simulation', on: { input: e => { E.lecture = false; regle((e.target.value / 1000) * E.duree); rafraichis(); } } });
  H.graphe = svg('svg', { viewBox: '0 0 1000 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }); H.bulle = $('span', { class: 'bulle', hidden: true });
  H.frise = $('div', { class: 'frise', on: { pointermove: survole, pointerleave: () => { H.bulle.hidden = true; } } }, H.graphe, H.curseur, H.bulle);
  H.plan = $('select', { 'aria-label': 'Point de vue', on: { change: e => { camera.choisis(e.target.value); if (E.quatre) { quatre(false); } rafraichis(); } } }, ...Object.entries(camera.PLANS).map(([v, t]) => $('option', { value: v }, t)));
  H.quatre = $('button', { type: 'button', on: { click: () => { quatre(!E.quatre); rafraichis(); } } }, 'Quatre angles');
  H.film = $('button', { type: 'button', on: { click: filme } }, 'Enregistrer une vidéo');
  const ui = document.getElementById('ui'), bascule = c => () => { const a = ui.classList.contains(c); ui.classList.remove('reglages', 'bilan'); if (!a) ui.classList.add(c); };
  H.ui = ui;
  ui.append(
    H.lieux,
    $('header', { class: 'haut' }, $('strong', {}, 'Risques 66'), form, H.commune, $('button', { class: 'mobile', type: 'button', on: { click: bascule('reglages') } }, 'Réglages'), $('button', { class: 'mobile', type: 'button', on: { click: bascule('bilan') } }, 'Bilan'), $('span', { class: 'avert', title: AVERTISSEMENT }, COURT)),
    H.gauche, $('div', { class: 'vue' }, H.affichage, H.message, H.legende), H.droite,
    $('footer', { class: 'bas' }, $('div', { class: 'temps' }, H.joue, H.heure, H.vitesse), H.frise, $('div', { class: 'plans' }, H.plan, H.quatre, H.film), $('div', { class: 'credit' }, 'Données : IGN, Géorisques, INSEE, EMODnet, Copernicus, Sentinel-2 cloudless par EOX, © OpenStreetMap. Projet personnel non officiel.')),
  );
  document.addEventListener('keydown', e => { if (e.code === 'Space' && !/^(INPUT|SELECT|BUTTON|TEXTAREA|SUMMARY|A)$/.test(e.target.tagName)) { e.preventDefault(); H.joue.click(); } });
  rafraichis();
}

function champs(r) {
  const V = E.valeurs[r.id];
  return r.champs.filter(c => !c.si || c.si(V)).map(c => {
    const aide = c.aide && $('p', { class: 'aide' }, c.aide);
    if (c.type === 'choix') return $('label', {}, $('span', {}, c.nom), $('select', { on: { change: e => { V[c.id] = e.target.value; if (r.besoinPoint) rafraichis(); } } }, ...c.choix.map(([v, t]) => $('option', { value: v, selected: v === V[c.id] ? '' : null }, t))), aide || '');
    if (c.type === 'case') return $('label', { class: 'case' }, (() => { const i = $('input', { type: 'checkbox', on: { change: e => { V[c.id] = e.target.checked; } } }); i.checked = V[c.id]; return i; })(), $('span', {}, c.nom));
    const o = $('output', {}, NF.format(V[c.id]) + ' ' + c.unite), i = $('input', { type: 'range', min: c.min, max: c.max, step: c.pas, on: { input: e => { V[c.id] = +e.target.value; o.textContent = NF.format(V[c.id]) + ' ' + c.unite; } } });
    i.value = V[c.id];
    return $('label', {}, $('span', {}, c.nom, o), i, aide || '');
  });
}
let dessine = '';
function gauche() {
  const r = E.risque, veutPoint = r.point || r.besoinPoint?.(E.valeurs[r.id]), cle = [r.id, E.etat, E.point?.join(), veutPoint, r.champs.map(c => !c.si || c.si(E.valeurs[r.id]))].join('|');
  document.documentElement.style.setProperty('--risque', r.couleur);
  document.body.classList.toggle('vise', !!veutPoint && !E.point);
  if (cle === dessine) return;
  dessine = cle;
  const ouvert = H.gauche.querySelector('details[open]') !== null;
  H.gauche.replaceChildren(
    $('div', { class: 'onglets', role: 'tablist' }, ...RISQUES.map(q => $('button', { type: 'button', role: 'tab', 'aria-selected': String(q === r), on: { click: () => change(q.id) } }, q.nom))),
    $('section', {},
      $('h2', {}, r.titre),
      veutPoint ? $('p', { class: 'point' }, E.point ? 'Point placé. Cliquez ailleurs pour le déplacer.' : r.point || 'Cliquez sur la carte pour placer l’épicentre.') : '',
      ...champs(r),
      E.etat === 'calcul' ? $('button', { class: 'lance stop', type: 'button', on: { click: arrete } }, 'Arrêter le calcul') : $('button', { class: 'lance', type: 'button', on: { click: lance } }, 'Lancer la simulation'),
      $('details', ouvert ? { open: '' } : {}, $('summary', {}, 'Méthode, limites et sources'), $('ul', {}, ...r.methode.map(t => $('li', {}, t))), $('p', {}, $('b', {}, 'Contrôle. '), r.controle), $('ul', {}, ...r.sources.map(s => $('li', {}, $('a', { href: s.u, target: '_blank', rel: 'noopener' }, s.t))))),
    ),
  );
}
const chiffre = (nom, v, sous) => $('div', {}, $('dt', {}, nom), $('dd', {}, v, sous ? $('small', {}, sous) : ''));
/** Les établissements sont comptés par type, sans nom ni hauteur : la liste nominative revient à la mairie et aux secours. Les ouvrages d'eau restent dehors. */
const publics = L => L.filter(e => e.type !== 'epuration');

function acces(R) {
  if (!R) return [$('h3', {}, 'Routes'), $('p', { class: 'note' }, 'Calcul des accès en cours.')];
  if (R.erreur) return [$('h3', {}, 'Routes'), $('p', { class: 'note' }, 'Réseau routier indisponible.')];
  const min = s => dec(s / 60), l = (n, q) => $('tr', {}, $('td', {}, n), $('td', { class: 'n' }, rond(q.isoles)), $('td', { class: 'n' }, rond(q.cinq)), $('td', { class: 'n' }, `${min(q.m0)} → ${min(q.m1)}`));
  return [
    $('h3', {}, 'Routes et secours'),
    R.troncons !== undefined ? $('p', {}, `${rond(R.km)} km de voies coupées${R.principales.length ? ', dont ' + R.principales.slice(0, 6).join(', ') : ''}.`) : '',
    $('table', {}, $('thead', {}, $('tr', {}, $('th', {}, 'Accès depuis'), $('th', { class: 'n' }, 'Coupés'), $('th', { class: 'n' }, '+ 5 min'), $('th', { class: 'n' }, 'Trajet, min'))), $('tbody', {}, l('la caserne', R.secours), l('l’hôpital', R.hopital))),
    R.hopital.avant >= 1 ? $('p', { class: 'note' }, `${rond(R.hopital.avant)} habitants du cadre n’ont pas d’accès dans le réseau de l’IGN avant même l’événement (chemin privé, lacune des données). Ils ne sont pas comptés ici.`) : '',
    R.troncons !== undefined ? $('p', { class: 'note' }, 'Coupés, + 5 min : nombre d’habitants, le second pour un trajet allongé d’au moins 5 min. Une voie est comptée coupée dès que le danger la touche, à n’importe quel moment (eau : plus de 30 cm). Les ponts ne sont pas jugés.') : '',
  ];
}
function droite() {
  const r = E.risque.id, B = E.bilan, X = [];
  const prudence = $('p', { class: 'note' }, 'Habitants : carreaux de 200 m de l’INSEE, partagés entre les logements et recalés sur la commune, comme le fait l’État. Écart courant : 10 % sur 100 à 300 habitants, bien plus sur un petit nombre. Ni vacanciers, ni élèves, ni salariés.');
  if (E.etat === 'repos' && !B && !E.seisme && !E.chantier) return H.droite.replaceChildren($('h2', {}, E.commune?.n || ''), $('p', {}, `${NF.format(E.commune?.h || 0)} habitants.`), $('p', {}, 'Choisissez un risque et un scénario, puis lancez la simulation. Le bilan s’affichera ici.'));
  if (!B && !E.seisme && !E.chantier) return H.droite.replaceChildren($('h2', {}, 'Calcul en cours'), $('p', {}, (H.part = $('span', {}, '0 %'))), $('p', { class: 'note' }, 'L’animation suit le calcul. Le bilan arrive à la fin.'));
  if (['crue', 'submersion', 'tsunami'].includes(r)) {
    X.push($('h2', {}, 'Bilan du scénario'), $('dl', { class: 'chiffres' }, chiffre('Habitants dans l’eau', rond(B.pop), 'logement avec plus de 10 cm'), chiffre('Plus d’un mètre d’eau', rond(B.popHaut), 'habitants'), chiffre('Logements touchés', rond(B.log)), chiffre('Surface inondée', dec(B.km2) + ' km²', 'hors rivières et étangs')));
    if (E.suivi) X.push($('p', { class: 'note' }, `Débit de pointe retenu sur le plus grand cours d’eau du cadre : ${rond(E.suivi.q)} m³/s pour ${rond(E.suivi.km2)} km² de bassin.`));
    if (E.demande.arrivee) X.push($('p', { class: 'fort' }, 'Première vague : ' + E.demande.arrivee + '.'));
    if (B.officiel) X.push($('h3', {}, 'Comparaison avec la carte de l’État'), $('p', {}, `${Math.round(B.officiel.retrouve * 100)} % de la zone officielle retrouvée, ${Math.round(B.officiel.enTrop * 100)} % du calcul en dehors. Hauteur dans la bonne classe, à une près : ${Math.round(B.officiel.classe * 100)} %.`), $('p', { class: 'note' }, 'L’État prend en chaque point le pire de plusieurs calculs, avec et sans rupture de digue.'));
    else X.push($('p', { class: 'note' }, 'Pas de carte de hauteurs de l’État à comparer ici. Une carte vide ne veut pas dire qu’il n’y a pas de risque.'));
  } else if (r === 'incendie') {
    X.push($('h2', {}, 'Bilan du scénario'), $('dl', { class: 'chiffres' }, chiffre('Surface parcourue', rond(B.ha) + ' ha', `fourchette ${rond(Math.min(B.prudent.ha, B.severe.ha))} à ${rond(Math.max(B.prudent.ha, B.severe.ha))} ha`), chiffre('Après une heure', rond(B.ha1) + ' ha'), chiffre('Habitants exposés', rond(B.pop), 'feu à moins de 100 m'), chiffre('Flammes', 'jusqu’à ' + rond(B.Lmax) + ' m')));
    X.push($('p', { class: 'note' }, B.Imax > 4000 ? 'Au-delà de 4 000 kW/m environ, une attaque directe au sol n’est plus tenable. C’est le cas sur une partie du front.' : 'Front sous 4 000 kW/m : une attaque au sol reste en principe possible.'));
  } else if (r === 'seisme') {
    const C = E.seisme.communes.sort((a, b) => b.haut - a.haut), m = C.find(c => c.nom === E.commune.n) || C[0], pc = q => (q < 0.01 ? '< 1 %' : Math.round(q * 100) + ' %');
    if (m) X.push($('h2', {}, m.nom), $('dl', { class: 'chiffres' }, chiffre('Intensité', dec(m.I), 'à un demi-degré près'), chiffre('Logements inutilisables', entre(m.bas, m.haut), `sur ${rond(m.log)}`), chiffre('Habitants à reloger', entre(m.popBas, m.popHaut)), chiffre('Bâti d’avant 1946', pc(m.ancien / m.log), 'le plus fragile')));
    X.push($('h3', {}, 'Communes du cadre'), $('table', {}, $('thead', {}, $('tr', {}, $('th', {}, 'Commune'), $('th', { class: 'n' }, 'Intensité'), $('th', { class: 'n' }, 'Logements inutilisables'))), $('tbody', {}, ...C.filter(c => c.bat >= 100).slice(0, 14).map(c => $('tr', {}, $('td', {}, c.nom), $('td', { class: 'n' }, dec(c.I)), $('td', { class: 'n' }, entre(c.bas, c.haut)))))));
  } else {
    const C = E.chantier, d = C.detour;
    X.push($('h2', {}, C.voie), $('dl', { class: 'chiffres' }, chiffre('Longueur touchée', rond(C.longueur) + ' m'), chiffre('Détour', C.regime !== 'ferme' ? 'aucun' : d ? `+ ${dec(Math.max(0, d.m - d.m0) / 1000)} km` : 'aucun chemin', d ? `+ ${dec(Math.max(0, d.s - d.s0) / 60)} min pour traverser` : ''), chiffre('Habitants à plus de 5 min de détour', rond(C.hopital.cinq), 'vers l’hôpital'), chiffre('Habitants coupés', rond(C.hopital.isoles))));
    X.push($('p', { class: 'note' }, 'Le trafic, les livraisons et les bus ne sont pas comptés : ces données ne sont pas ouvertes ici.'));
  }
  if (r !== 'seisme') X.push(...acces(E.chantier || E.routes));
  const L = B && publics(B.etablissements);
  if (L) { X.push($('h3', {}, `Établissements touchés (${L.length})`)); const T = new Map(); for (const e of L) T.set(e.type, (T.get(e.type) || 0) + 1);
    if (L.length) X.push($('table', {}, $('tbody', {}, ...[...T].sort((a, b) => b[1] - a[1]).map(([t, n]) => $('tr', {}, $('td', {}, nomType(t)), $('td', { class: 'n' }, String(n)))))), $('p', { class: 'note' }, 'Comptés par type. La liste nominative, avec les hauteurs, se remet à la mairie et aux secours.')); }
  X.push(prudence);
  X.push($('button', { type: 'button', class: 'fiche-bouton', on: { click: fiche } }, 'Fiche à imprimer ou en PDF'));
  if (E.D?.horsCarte > 100) X.push($('p', { class: 'fort' }, 'Une partie du cadre est hors du département : le calcul s’arrête à cette limite.'));
  H.droite.replaceChildren(...X.filter(Boolean));
}
/** Fiche d'une à deux pages : le scénario, l'image du moment, le bilan, les limites et les sources. */
export function prepareFiche() {
  E.dessine(0); // le tampon de l'image 3D ne se lit que juste après le dessin
  const s = E.J.renderer.domElement, c = document.createElement('canvas'), g = c.getContext('2d'), k = Math.min(1, 1600 / s.width); c.width = s.width * k; c.height = s.height * k; g.drawImage(s, 0, 0, c.width, c.height);
  const r = E.risque, V = E.valeurs[r.id], M = MODES[E.mode], bilan = H.droite.cloneNode(true), leg = H.legende.hidden ? null : H.legende.cloneNode(true);
  bilan.querySelectorAll('.fiche-bouton').forEach(b => b.remove()); bilan.className = 'corps'; leg?.removeAttribute('class');
  const regl = r.champs.filter(q => !q.si || q.si(V)).map(q => `${q.nom} : ${q.type === 'choix' ? q.choix.find(o => o[0] === V[q.id])?.[1] : q.type === 'case' ? (V[q.id] ? 'oui' : 'non') : NF.format(V[q.id]) + ' ' + q.unite}`);
  document.getElementById('fiche')?.remove();
  document.body.append($('article', { id: 'fiche' },
    $('h1', {}, `${r.titre} : ${E.commune.n}`), $('p', { class: 'fort' }, AVERTISSEMENT + ' Document non officiel.'),
    $('p', {}, regl.join(' · ')), $('img', { src: c.toDataURL('image/jpeg', 0.85), alt: `Vue du scénario, ${temps(E.t)}` }), $('p', { class: 'note' }, r.id === 'route' ? M.titre : `${M.nom}. Moment montré : ${temps(E.t)}.`), leg || '', bilan,
    $('h3', {}, 'Méthode et limites'), $('ul', {}, ...r.methode.map(t => $('li', {}, t))), $('p', {}, $('b', {}, 'Contrôle. '), r.controle), $('h3', {}, 'Sources'), $('ul', {}, ...r.sources.map(q => $('li', {}, `${q.t}. ${q.u}`))),
    $('p', { class: 'note' }, `Risques 66, fiche du ${new Date().toLocaleDateString('fr-FR')}. Données : IGN, Géorisques, INSEE, EMODnet, Copernicus, Sentinel-2 cloudless par EOX, © OpenStreetMap.`)));
}
function fiche() { prepareFiche(); const i = document.querySelector('#fiche img'); (i.decode?.() || Promise.resolve()).finally(() => window.print()); }
export function legende() {
  const M = MODES[E.mode], T = M && (typeof M.textes === 'function' ? M.textes() : M.textes);
  H.legende.hidden = !T || !E.D;
  if (T) H.legende.replaceChildren($('b', {}, M.titre), ...T.map((t, i) => (t ? $('div', {}, $('i', { style: { background: M.c[i][0] } }), t) : '')).filter(Boolean), M.note?.(E.risque.id) ? $('small', {}, M.note(E.risque.id)) : '');
}
const temps = t => (E.niveaux ? `Mer à ${dec(E.niveaux[0] + ((E.niveaux[1] - E.niveaux[0]) * t) / E.duree, 2)} m` : duree(t));
export const texteHeure = () => temps(E.t);
export function frise() {
  const S = E.serie; if (!S.length || !E.duree) return H.graphe.replaceChildren();
  const m = Math.max(0.01, ...S.map(s => s[1])), pts = S.map(([t, v]) => `${((t / E.duree) * 1000).toFixed(1)},${(98 - (v / m) * 92).toFixed(1)}`), x1 = (S.at(-1)[0] / E.duree) * 1000;
  H.graphe.replaceChildren(svg('path', { d: `M0,100 L${pts.join(' L')} L${x1},100Z`, fill: E.risque.couleur, opacity: 0.18 }), svg('path', { d: 'M' + pts.join(' L'), fill: 'none', stroke: E.risque.couleur, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }));
}
function survole(e) {
  const S = E.serie; if (!S.length) return;
  const b = H.frise.getBoundingClientRect(), u = Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), s = S.reduce((a, q) => (Math.abs(q[0] - u * E.duree) < Math.abs(a[0] - u * E.duree) ? q : a));
  H.bulle.hidden = false; H.bulle.style.left = Math.min(b.width - 90, Math.max(90, u * b.width)) + 'px';
  H.bulle.textContent = `${temps(s[0])} : ${E.feu ? rond(s[1]) + ' ha parcourus' : dec(s[1], 2) + ' km² inondés'}`;
}
export function rafraichis() {
  if (!H.gauche) return;
  H.commune.textContent = E.commune ? E.commune.n : '';
  gauche(); droite();
  H.affichage.hidden = !E.D;
  H.mode.replaceChildren(...Object.entries(MODES).filter(([, m]) => m.si(E.risque.id)).map(([v, m]) => $('option', { value: v }, m.nom))); H.mode.value = E.mode;
  H.routes.hidden = !E.routes?.traces; H.routes.setAttribute('aria-pressed', String(E.voitRoutes !== false));
  H.joue.textContent = E.lecture ? 'Pause' : 'Lecture'; H.joue.disabled = H.curseur.disabled = !E.D || E.risque.id === 'route';
  H.vitesse.value = E.vitesse; H.vitesse.hidden = !!E.niveaux; H.plan.value = E.quatre ? '' : camera.V.plan; H.quatre.setAttribute('aria-pressed', String(!!E.quatre));
  H.lieux.hidden = !!E.quatre; legende(); if (!E.serie.length) frise(); lieux();
}
let P = [];
function lieux() {
  const L = [];
  if (E.point) L.push({ x: E.point[0], y: E.point[1], t: E.risque.id === 'incendie' ? 'Départ du feu' : E.risque.id === 'seisme' ? 'Épicentre' : 'Route concernée', c: 'depart' });
  const T = E.bilan ? publics(E.bilan.etablissements).slice(0, 30) : [];
  for (const e of T) L.push({ x: e.x, y: e.y, t: nomType(e.type), c: 'touche' });
  P = L; H.lieux.replaceChildren(...L.map(l => $('span', { class: l.c }, l.t)));
}
let vus = 0;
export function maj(t) {
  if (t < vus) return; vus = t + 50;
  H.heure.textContent = E.D && E.risque.id !== 'route' ? temps(E.t) : '';
  if (E.D && document.activeElement !== H.curseur) H.curseur.value = E.duree ? (E.t / E.duree) * 1000 : 0;
  if (H.part?.isConnected) H.part.textContent = Math.round(E.part * 100) + ' %';
  const { J } = E, w = innerWidth, h = innerHeight, S = H.lieux.children;
  for (let i = 0; i < P.length; i++) { const l = P[i], v = J.monde.versScene(l.x, l.y, Math.max(0, J.monde.solEn(l.x, l.y) || 0) + 12), d = v.distanceTo(J.camera.position); v.project(J.camera); const oui = v.z <= 1 && v.z >= -1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && d < (l.c === 'depart' ? 60000 : 9000); S[i].style.display = oui ? '' : 'none'; if (oui) S[i].style.transform = `translate(${(((v.x + 1) / 2) * w).toFixed(0)}px, ${(((1 - v.y) / 2) * h).toFixed(0)}px) translate(-50%, -100%)`; }
}

/** Bas d'une image exportée (1280 × 720) : titre, heure, avertissement, et la légende si la vue porte des couleurs. */
export function bandeau(g, legende = true) {
  const fond = (x, y, w, h) => { g.fillStyle = 'rgba(22,32,46,.82)'; g.fillRect(x, y, w, h); g.fillStyle = '#fff'; }, M = MODES[E.mode], T = legende && M && (typeof M.textes === 'function' ? M.textes() : M.textes);
  fond(0, 672, 1280, 48); g.textAlign = 'left'; g.font = '600 18px system-ui, sans-serif'; g.fillText(`${E.risque.titre}, ${E.commune.n} · ${temps(E.t)}`, 18, 702, 690);
  g.textAlign = 'right'; g.font = '14px system-ui, sans-serif'; g.fillText(COURT + ' Données IGN.', 1262, 702, 530); g.textAlign = 'left';
  if (!T) return;
  const L = T.map((t, i) => [t, M.c[i]]).filter(q => q[0]).concat(E.mode === 'hauteur' && E.risque.id === 'tsunami' ? [['mer plus haute que la normale', ['#ccedff']], ['mer plus basse que la normale', ['#4a3fae']]] : []), titre = M.titre.split(',')[0];
  g.font = '600 15px system-ui, sans-serif'; let w = g.measureText(titre).width; g.font = '15px system-ui, sans-serif'; for (const [t] of L) w = Math.max(w, g.measureText(t).width + 30);
  const h = 34 + L.length * 22, y = 660 - h; fond(14, y, w + 24, h); g.font = '600 15px system-ui, sans-serif'; g.fillText(titre, 26, y + 22); g.font = '15px system-ui, sans-serif';
  L.forEach(([t, [c]], i) => { g.fillStyle = c; g.fillRect(26, y + 33 + i * 22, 20, 14); g.fillStyle = '#fff'; g.fillText(t, 56, y + 45 + i * 22); });
}
/** Vidéo : l'image 3D, un titre, l'heure et l'avertissement, dans un fichier du navigateur. */
let film = null;
function filme() {
  if (film) return film.stop();
  if (!E.D || !window.MediaRecorder) return message(E.D ? 'Ce navigateur ne sait pas enregistrer de vidéo.' : 'Lancez d’abord une simulation.');
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1280; c.height = 720;
  const type = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)), r = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 8e6 }), M = [];
  let actif = true;
  const pose = (s, x, y, w, h) => { const k = Math.max(w / s.width, h / s.height), a = w / k, b = h / k; g.drawImage(s, (s.width - a) / 2, (s.height - b) / 2, a, b, x, y, w, h); };
  E.apresImage = () => {
    if (!actif) return;
    if (E.quatre) [...document.querySelectorAll('#vues canvas')].forEach((q, i) => pose(q, (i % 2) * 641, (i >> 1) * 361, 639, 359)); else pose(E.J.renderer.domElement, 0, 0, 1280, 720);
    bandeau(g);
  };
  r.ondataavailable = e => M.push(e.data);
  r.onstop = () => { actif = false; E.apresImage = null; film = null; H.film.textContent = 'Enregistrer une vidéo'; const a = $('a', { href: URL.createObjectURL(new Blob(M, { type })), download: `risques66-${E.risque.id}-${sans(E.commune.n).replace(/ /g, '-')}.${type.includes('mp4') ? 'mp4' : 'webm'}` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  r.start(1000); film = r; H.film.textContent = 'Arrêter et télécharger'; E.lecture = true; if (E.t >= E.duree) E.t = 0; rafraichis();
}
