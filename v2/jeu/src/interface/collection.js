// Récompenses douces : les 226 communes visitées, une étoile à trouver près de chaque lieu, des médailles. Jamais d'échec, jamais de chronomètre.
// Tout reste dans l'appareil (localStorage).
import * as THREE from 'three';
import { el, memoire } from './dom.js';
import { dessin } from './dessins.js';
import { D } from './donnees.js';
import { ouvre } from './fenetres.js';

let J,
  communes = new Set(),
  etoiles = new Set(),
  medailles = new Set(),
  exploits = new Set();
export const aEtoile = id => etoiles.has(id);
export const estVisitee = insee => communes.has(insee);
export const comptes = () => ({
  communes: communes.size,
  communesTotal: D.communes.length || 226,
  etoiles: etoiles.size,
  etoilesTotal: D.lieux.length,
});

// ── médailles ──
const parTheme = t => D.lieux.filter(l => l.type === t);
const MEDAILLES = [
  ...[
    [1, 'Premier village'],
    [10, 'Petit voyageur'],
    [30, 'Voyageur'],
    [75, 'Explorateur'],
    [150, 'Grand explorateur'],
    [226, 'Tout le département'],
  ].map(([n, nom]) => ({
    id: 'c' + n,
    nom,
    quoi: n === 1 ? 'Visiter une commune' : `Visiter ${n} communes`,
    fait: () => communes.size,
    but: () => Math.min(n, D.communes.length || 226),
  })),
  ...[
    [1, 'Première étoile'],
    [10, 'Chasseur d’étoiles'],
    [30, 'Ciel étoilé'],
  ].map(([n, nom]) => ({ id: 'e' + n, nom, quoi: n === 1 ? 'Trouver une étoile' : `Trouver ${n} étoiles`, fait: () => etoiles.size, but: () => n })),
  ...[
    ['mer', 'Ami de la mer', 'Toutes les étoiles de la mer'],
    ['montagne', 'Ami de la montagne', 'Toutes les étoiles de la montagne'],
    ['chateaux', 'Roi des châteaux', 'Toutes les étoiles des châteaux'],
    ['villes', 'Tour des villes', 'Toutes les étoiles des villes'],
    ['rigolo', 'Super curieux', 'Toutes les étoiles rigolotes'],
  ].map(([t, nom, quoi]) => ({
    id: 't' + t,
    nom,
    quoi,
    fait: () => parTheme(t).filter(l => etoiles.has(l.id)).length,
    but: () => parTheme(t).length || 1,
  })),
  {
    id: 'missions',
    nom: 'Grand cœur',
    quoi: 'Réussir les cinq petites missions',
    fait: () => memoire.lis('missions', []).length,
    but: () => 5,
  },
  { id: 'canigou', nom: 'Plus haut que le Canigou', quoi: 'Voler au-dessus du Canigou', fait: () => +exploits.has('canigou'), but: () => 1 },
];
export function verifieMedailles() {
  for (const m of MEDAILLES)
    if (!medailles.has(m.id) && m.fait() >= m.but()) {
      medailles.add(m.id);
      memoire.ecris('medailles', [...medailles]);
      J.ui.annonce('Médaille : ' + m.nom, {
        type: 'medaille',
        icone: 'medaille',
        sous: m.quoi,
        duree: 5200,
        voix: `Bravo ! Tu gagnes une médaille : ${m.nom}.`,
        priorite: 2,
      });
      J.bus.emet('medaille', { id: m.id, nom: m.nom });
    }
}

// ── petit carillon ──
let audio = null;
export function carillon(notes = [784, 988, 1319]) {
  if (J.options.son === false) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    notes.forEach((f, i) => {
      const o = audio.createOscillator(),
        g = audio.createGain(),
        t = audio.currentTime + i * 0.11;
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + 0.6);
    });
  } catch {
    /* pas de son : tant pis */
  }
}

// ── communes ──
function visite({ nom, insee, premiere }) {
  const neuve = insee && !communes.has(insee);
  if (neuve) {
    communes.add(insee);
    memoire.ecris('communes', [...communes]);
  }
  J.ui.panneauCommune(nom, neuve ? `Nouvelle commune : ${communes.size} sur ${D.communes.length}` : '');
  J.voix?.dit(premiere ? `Bienvenue à ${nom} !` : neuve ? `Bienvenue à ${nom} ! Nouvelle commune.` : nom, {
    priorite: neuve ? 1 : 0,
    cle: 'commune' + insee,
    silence: 240000,
  });
  if (neuve) {
    if (!premiere) carillon([659, 880]);
    verifieMedailles();
  }
}

// ── étoiles posées dans le monde ──
const PORTEE = 2200,
  NB = 5;
let groupe,
  modeles = [],
  prochain = 0,
  dits = new Set();
function formeEtoile() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5,
      r = i % 2 ? 0.5 : 1.15;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.28, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.1, bevelSegments: 2 }).translate(
    0,
    0,
    -0.14,
  );
}
function rayon() {
  const g = new THREE.CylinderGeometry(0.55, 1.1, 70, 14, 1, true).translate(0, 35, 0);
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { force: { value: 1 } },
    vertexShader: 'varying float h; void main(){ h = position.y / 70.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float h; uniform float force; void main(){ gl_FragColor = vec4(1.0, 0.8, 0.28, 0.34 * force * pow(max(0.0, 1.0 - h), 1.6)); }',
  });
  return new THREE.Mesh(g, m);
}
function construitEtoiles() {
  groupe = new THREE.Group();
  groupe.name = 'étoiles';
  J.scene.add(groupe);
  const g = formeEtoile(),
    m = new THREE.MeshLambertMaterial({ color: 0xffc72c, emissive: 0x9a6400 }),
    r = rayon();
  for (let i = 0; i < NB; i++) {
    const q = new THREE.Group(),
      e = new THREE.Mesh(g, m),
      f = i ? r.clone() : r;
    e.position.y = 2.6;
    q.add(e, f);
    q.visible = false;
    q.userData.e = e;
    groupe.add(q);
    modeles.push(q);
  }
}
function placeEtoiles() {
  const S = J.joueur,
    pres = D.lieux
      .filter(l => !etoiles.has(l.id))
      .map(l => ({ l, d: Math.hypot(l.x - S.x, l.y - S.y) }))
      .filter(q => q.d < PORTEE)
      .sort((a, b) => a.d - b.d)
      .slice(0, NB);
  modeles.forEach((m, i) => {
    const q = pres[i];
    m.visible = !!q && J.monde.pret(q.l.x, q.l.y);
    m.userData.l = q?.l;
    if (m.visible) m.userData.z = J.monde.hauteurEn(q.l.x, q.l.y);
  });
}
function gagne(l) {
  etoiles.add(l.id);
  memoire.ecris('etoiles', [...etoiles]);
  carillon([784, 988, 1319, 1568]);
  dits.add(l.id);
  J.ui.annonce('Étoile trouvée !', {
    type: 'etoile',
    scene: l.icone,
    sous: `${l.nom} · ${etoiles.size} sur ${D.lieux.length}`,
    duree: 5200,
    voix: `Une étoile ! ${l.enfant}`,
    priorite: 2,
  });
  J.bus.emet('etoile', l);
  placeEtoiles();
  setTimeout(verifieMedailles, 5600);
}
function cherche() {
  const S = J.joueur,
    vol = S.mode === 'avion',
    haut = vol ? (S.z || 0) - J.monde.solEn(S.x, S.y) : 0;
  for (const l of D.lieux) {
    const d = Math.min(Math.hypot(l.x - S.x, l.y - S.y), vol ? Math.hypot(l.cx - S.x, l.cy - S.y) : Infinity);
    if (!etoiles.has(l.id) && d < (vol ? 160 : 13) && haut < 400) return gagne(l);
    if (d < (vol ? 500 : 160) && !dits.has(l.id) && Math.abs(S.v) > 1) {
      dits.add(l.id);
      J.ui.annonce(l.nom, { scene: l.icone, sous: l.enfant, duree: 4600, voix: l.enfant, priorite: 0 });
    }
  }
  if (vol && !exploits.has('canigou')) {
    const c = D.lieux.find(l => l.id === 'canigou');
    if (c && S.z > 2790 && Math.hypot(c.cx - S.x, c.cy - S.y) < 2500) {
      exploits.add('canigou');
      memoire.ecris('exploits', [...exploits]);
      verifieMedailles();
    }
  }
}

// ── monuments du domaine Panneaux : un fait court, une fois par partie ──
function faitProche() {
  const S = J.joueur;
  if (S.mode === 'avion' || !D.faits.length) return;
  for (const m of D.faits) {
    const fait = m.enfant || m.fait || m.texte,
      cle = m.id || m.nom;
    if (!fait || dits.has(cle) || Math.hypot(m.x - S.x, m.y - S.y) > 120) continue;
    dits.add(cle);
    J.voix?.dit(fait, { priorite: 0 });
    return;
  }
}

export function init(jeu) {
  J = jeu;
  communes = new Set(memoire.lis('communes', []));
  etoiles = new Set(memoire.lis('etoiles', []));
  medailles = new Set(memoire.lis('medailles', []));
  exploits = new Set(memoire.lis('exploits', []));
  construitEtoiles();
  J.bus.ecoute('commune', visite);
  J.bus.ecoute('teleport', () => {
    prochain = 0;
  });
}
export function maj(jeu, dt, t) {
  for (const m of modeles)
    if (m.visible) {
      J.monde.versScene(m.userData.l.x, m.userData.l.y, m.userData.z, m.position);
      m.userData.e.rotation.y = t / 700;
      m.userData.e.position.y = 2.6 + Math.sin(t / 420) * 0.22;
      m.children[1].material.uniforms.force.value = 1;
    }
  if (!J.ui.enJeu || t < prochain) return;
  prochain = t + 250;
  cherche();
  if ((maj.n = (maj.n || 0) + 1) % 4 === 0) {
    placeEtoiles();
    faitProche();
  }
}

// ── fenêtre « Mes trésors » ──
const barre = (a, b) =>
  el(
    'span',
    { class: 'barre', role: 'progressbar', 'aria-valuenow': a, 'aria-valuemax': b },
    el('i', { style: { width: Math.min(100, (a / b) * 100) + '%' } }),
  );
export function ouvreTresors(jeu) {
  const c = comptes();
  const total = (icone, n, max, mot) =>
    el(
      'div',
      { class: 'total' },
      el('span', { class: 'total-icone', html: dessin(icone) }),
      el('b', {}, n, el('small', {}, ' sur ' + max)),
      el('span', {}, mot),
      barre(n, max),
    );
  const grille = el(
    'div',
    { class: 'medailles' },
    MEDAILLES.map(m => {
      const ok = medailles.has(m.id),
        f = Math.min(m.fait(), m.but());
      return el(
        'div',
        { class: 'medaille' + (ok ? ' gagne' : '') },
        el('span', { class: 'medaille-icone', html: dessin('medaille') }),
        el('b', {}, m.nom),
        el('small', {}, m.quoi),
        !ok && m.but() > 1 && barre(f, m.but()),
      );
    }),
  );
  return ouvre(jeu, {
    id: 'tresors',
    titre: 'Mes trésors',
    icone: 'medaille',
    classe: 'large',
    contenu: [
      el(
        'div',
        { class: 'zone' },
        el(
          'div',
          { class: 'totaux' },
          total('ville', c.communes, c.communesTotal, 'communes visitées'),
          total('etoile', c.etoiles, c.etoilesTotal, 'étoiles trouvées'),
        ),
        grille,
      ),
    ],
  });
}
