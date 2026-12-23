// Moteur des petites missions : une étape à la fois, un repère lumineux dans le monde, une flèche et la distance à l'écran, une ligne à suivre sur la
// carte ronde, et une étoile à la fin. L'enfant conduit lui-même ou laisse faire le pilote automatique ; il peut arrêter quand il veut.
import * as THREE from 'three';
import { el, ecris, distance, memoire } from './dom.js';
import { dessin } from './dessins.js';
import { carillon, verifieMedailles } from './collection.js';
import { creeLot } from '../conduite/silhouettes.js';
import { objetMission, cacheObjets } from './missions_objets.js';
import { LISTE } from './missions_liste.js';

let J,
  M = null, // mission en cours : { d, etapes, i, e (étape), bord, auto, vie, trace }
  H = {},
  faites = new Set(),
  passager = null,
  prochain = 0;
export { LISTE };
export const missionFaite = id => faites.has(id);
export const nombreFaites = () => faites.size;

// ── déroulement ──
/** Commence une mission ; celle qui était en cours s'arrête sans rien dire. */
export async function lance(id) {
  const d = LISTE.find(q => q.id === id);
  if (!d) return false;
  arrete();
  J.ui.commenceSiBesoin?.();
  const m = (M = { d, etapes: d.etapes(J), i: -1, auto: false, vie: 1, numero: Math.random() });
  if (d.avion) await envol(m);
  else if (J.joueur.mode === 'avion') J.changeMode?.('voiture');
  if (M !== m) return false;
  return suivante();
}
/** Le Canadair, réservoir plein, au-dessus de l'eau et face à la fumée. */
async function envol(m) {
  const e = (m.premiere = m.etapes[0]()),
    [x, y] = e.dep;
  m.etapes[0] = () => e;
  if (J.auto.actif) J.auto.arrete?.({ net: true });
  J.choisitVehicule?.('canadair');
  if (J.joueur.mode !== 'avion') J.changeMode?.('avion');
  await J.teleporte?.(x, y, Math.atan2(e.y - y, e.x - x));
  remplit();
}
const remplit = () => J.vol?.etat && (J.vol.etat.ecope = 1);

function suivante() {
  const S = J.joueur,
    avant = M.e || { x: S.x, y: S.y };
  cacheObjets();
  passager?.fin(0);
  M.i++;
  M.e = M.etapes[M.i]?.(avant) || null;
  M.bord = M.trace = null;
  if (!M.e) {
    if (M.i < M.etapes.length) {
      J.ui.annonce('Allons d’abord dans un village.', { icone: 'ville', voix: true });
      arrete();
    } else gagne();
    return !!M;
  }
  J.ui.annonce(M.e.mot[0].toUpperCase() + M.e.mot.slice(1), { scene: M.d.scene, sous: M.i ? '' : M.d.nom, duree: 4200, voix: (M.i ? '' : M.d.phrase + ' ') + M.e.voix, priorite: 2 });
  if (M.auto) setTimeout(conduis, 1600);
  return true;
}
function reussie() {
  carillon([784, 1047]);
  J.ui.annonce(M.e.fait, { scene: M.d.scene, duree: 3000, voix: true, priorite: 2 });
  if (M.e.objet === 'chat' || M.e.miaou) miaule();
  M.fini = true; // le temps d'écouter la phrase, puis l'étape suivante
  const m = M;
  setTimeout(() => {
    if (M !== m) return;
    M.fini = false;
    suivante();
  }, 2600);
}
function gagne() {
  const d = M.d,
    neuve = !faites.has(d.id);
  faites.add(d.id);
  memoire.ecris('missions', [...faites]);
  arrete();
  carillon([659, 784, 988, 1319, 1568]);
  J.ui.annonce('Mission réussie !', { type: 'etoile', scene: d.scene, sous: neuve ? `Une étoile de plus : ${faites.size} sur ${LISTE.length}` : d.nom, duree: 5600, voix: 'Bravo ! Mission réussie. Tu gagnes une étoile.', priorite: 3 }); // prettier-ignore
  J.bus.emet('mission', { id: d.id });
  setTimeout(verifieMedailles, 5800);
}
export function arrete() {
  if (!M) return;
  if (M.auto && J.auto.actif && J.auto.destination?.mission) J.auto.arrete?.();
  M = null;
  cacheObjets();
  passager?.fin(0);
  H.bandeau.hidden = true;
}

// ── « Conduis pour moi » ──
function conduis() {
  if (!M?.e || M.fini || J.joueur.mode !== 'voiture') return;
  M.auto = true;
  J.ui.pilote(undefined, { nom: M.e.nom, x: M.e.x, y: M.e.y, mission: true });
}

// ── le bandeau : image, consigne, distance, flèche ──
function construit() {
  const croix = el('button', { class: 'rond stop', 'aria-label': 'Arrêter la mission', html: dessin('croix'), on: { click: arrete } });
  H.auto = el(
    'button',
    { class: 'allure', on: { click: conduis }, 'aria-label': 'La voiture conduit toute seule jusque-là' },
    (H.autoIcone = el('span', { class: 'allure-icone' })),
    el('span', {}, 'Conduis-moi'),
  );
  H.bandeau = el(
    'div',
    { id: 'mission', hidden: true },
    (H.fleche = el('span', { class: 'cap', html: dessin('cap') })),
    el('span', { class: 'texte' }, (H.mot = el('b')), (H.reste = el('small'))),
    H.auto,
    croix,
  );
  document.getElementById('fil').prepend(H.bandeau);
}
function majBandeau(d) {
  const S = J.joueur,
    cache = J.auto.actif || M.fini;
  if (H.bandeau.hidden !== cache) H.bandeau.hidden = cache; // le pilote a son propre bandeau
  if (cache) return;
  const allure = J.ui.allureChoisie();
  if (H.autoIcone.dataset.a !== allure) {
    H.autoIcone.dataset.a = allure;
    H.autoIcone.innerHTML = dessin(allure); // il partira à cette allure-là
  }
  ecris(H.mot, M.e.mot[0].toUpperCase() + M.e.mot.slice(1));
  ecris(H.reste, M.d.avion && d < 400 ? 'Appuie sur la goutte d’eau !' : distance(d));
  H.auto.hidden = !!M.d.avion;
  const p = pointSuivi(),
    a = S.cap - Math.atan2(p[1] - S.y, p[0] - S.x);
  H.fleche.style.transform = `rotate(${a}rad)`;
}

// ── la ligne à suivre, calculée par le réseau comme un GPS ──
function majTrace(t) {
  if (M.d.avion || J.auto.actif || (M.trace && t < M.trace.t)) return;
  const S = J.joueur,
    q = M.trace?.pts,
    pres = q ? plusPres(q) : null;
  if (q && pres.d < 45) {
    M.trace.i = pres.i;
    M.trace.t = t + 500;
    return;
  }
  const it = J.reseau.itineraire?.({ x: S.x, y: S.y, cap: S.cap }, { x: M.e.x, y: M.e.y });
  M.trace = { pts: it?.points?.length > 1 ? it.points : null, i: 0, t: t + (it ? 1200 : 4000) };
}
function plusPres(pts) {
  let i = 0,
    d = Infinity;
  for (let k = 0; k < pts.length; k++) {
    const e = Math.hypot(pts[k][0] - J.joueur.x, pts[k][1] - J.joueur.y);
    if (e < d) ((d = e), (i = k));
  }
  return { i, d };
}
/** Ce que montre la flèche : la route 35 m plus loin sur la ligne à suivre, sinon le but tout droit. */
function pointSuivi() {
  const q = M.trace?.pts;
  if (!q) return [M.e.x, M.e.y];
  let i = M.trace.i,
    l = 0;
  while (i < q.length - 1 && l < 35) {
    l += Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]);
    i++;
  }
  return q[i];
}
/** Pour la carte ronde (carte.js) : le but, et la route qui y mène. */
export const surCarte = () => M?.e && { x: M.e.x, y: M.e.y, pts: J.auto.actif || !M.trace?.pts ? null : M.trace.pts.slice(M.trace.i) };

// ── objets posés dans le monde ──
/** Le bord de la chaussée le plus dégagé, pour ne rien poser sous les roues. */
function auBord(p) {
  const R = J.reseau.R,
    demi = p.e === undefined ? 4 : R.larg[p.e] / 20 + 0.85,
    cap = p.cap ?? J.reseau.plusProche(p.x, p.y)?.cap ?? 0;
  for (const c of [1, -1]) {
    const x = p.x + Math.sin(cap) * demi * c,
      y = p.y - Math.cos(cap) * demi * c;
    if (!J.monde.obstacleEn(x, y)) return { x, y, cap: cap + (c > 0 ? Math.PI / 2 : -Math.PI / 2) };
  }
  return { x: p.x, y: p.y, cap };
}
const FLOTTE = { pain: 1.7, lettre: 2.1 }; // hauteur des objets qui tournent en l'air
function pose(nom, b, t) {
  const o = objetMission(J, nom);
  J.monde.versScene(b.x, b.y, b.z + (FLOTTE[nom] ? FLOTTE[nom] + Math.sin(t / 420) * 0.12 : 0), o.position);
  if (FLOTTE[nom]) o.rotation.y = t / 900;
  else o.rotation.y = nom === 'boite' ? b.cap - Math.PI / 2 : b.cap + Math.PI;
  o.visible = true;
  o.anime?.(t, J, M.vie);
}
function majObjets(t) {
  const e = M.e;
  if (!J.monde.pret(e.x, e.y)) return;
  if (!M.bord) {
    M.bord = e.objet === 'feu' ? { x: e.x, y: e.y, cap: 0 } : auBord(e);
    M.bord.z = J.monde.hauteurEn(M.bord.x, M.bord.y);
    if (!Number.isFinite(M.bord.z)) return void (M.bord = null);
  }
  const b = M.bord;
  if (e.objet === 'passager') posePassager(b, t);
  else pose(e.objet, b, t);
  if (e.objet === 'boite') pose('lettre', b, t);
  if (e.objet !== 'feu') pose('repere', { ...b, x: e.x, y: e.y, z: J.monde.hauteurEn(e.x, e.y, b.z) }, t);
}
const place = new THREE.Vector3(),
  tourne = new THREE.Quaternion(),
  haut = new THREE.Vector3(0, 1, 0),
  matrice = new THREE.Matrix4(),
  taille = new THREE.Vector3(1.05, 1.05, 1.05);
/** Manon attend au bord, tournée vers la voiture, et trépigne un peu. */
function posePassager(b, t) {
  if (!passager) {
    passager = creeLot(true, 1, J.qualite.ombres);
    J.scene.add(passager.maille);
  }
  const S = J.joueur;
  J.monde.versScene(b.x, b.y, b.z + Math.abs(Math.sin(t / 260)) * 0.07, place);
  matrice.compose(place, tourne.setFromAxisAngle(haut, Math.atan2(S.y - b.y, S.x - b.x)), taille);
  passager.pose(0, matrice, { phase: t / 260, ampleur: 0.35, peau: 0.2, carrure: 1, haut: MANON[0], bas: MANON[1], cheveux: MANON[2] });
  passager.fin(1);
}
const MANON = [0xf2b61f, 0x2f6fb0, 0x5a2f16].map(c => new THREE.Color(c));

// ── le feu : il baisse quand l'eau tombe dessus ; la soute se remplit de nouveau toute seule ──
function majFeu(dt, d) {
  const S = J.joueur;
  if (S.mode !== 'avion' || S.vehicule !== 'canadair') return arrete();
  if (S.largue && d < M.e.rayon) {
    M.vie = Math.max(0, M.vie - dt * 0.5);
    if (M.vie < 0.06) return reussie();
  }
  if (S.soute > 0.02) M.vide = 0;
  else if ((M.vide = (M.vide || 0) + dt) > 4) {
    remplit();
    J.ui.annonce('Le réservoir est plein.', { icone: 'mer', voix: 'Le réservoir est de nouveau plein. Encore un passage !', duree: 2600 });
  }
}

// ── le miaulement : une note qui monte puis redescend ──
let audio = null;
function miaule() {
  if (J.options.son === false) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime + 0.1,
      o = audio.createOscillator(),
      f = audio.createBiquadFilter(),
      g = audio.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(430, t);
    o.frequency.linearRampToValueAtTime(720, t + 0.22);
    o.frequency.linearRampToValueAtTime(480, t + 0.7);
    f.type = 'bandpass';
    f.Q.value = 3;
    f.frequency.setValueAtTime(900, t);
    f.frequency.linearRampToValueAtTime(1900, t + 0.25);
    f.frequency.linearRampToValueAtTime(800, t + 0.7);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.08);
    g.gain.linearRampToValueAtTime(0, t + 0.75);
    o.connect(f).connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.8);
  } catch {
    /* pas de son : tant pis */
  }
}

// ── branchements ──
export function init(jeu) {
  J = jeu;
  faites = new Set(memoire.lis('missions', []));
  construit();
  J.missions = { lance, arrete, liste: LISTE, enCours: () => M && { id: M.d.id, etape: M.i, sur: M.etapes.length, x: M.e?.x, y: M.e?.y } };
  J.bus.ecoute('auto', ({ actif, raison } = {}) => {
    if (M && !actif && raison === 'joueur') M.auto = false;
  });
}
export function maj(jeu, dt, t) {
  if (!M?.e || !J.ui.enJeu) return;
  const S = J.joueur,
    d = Math.hypot(M.e.x - S.x, M.e.y - S.y);
  if (d < 1500 || M.e.objet === 'feu') majObjets(t);
  if (M.fini) return void (t > prochain && ((prochain = t + 120), majBandeau(d)));
  if (M.e.objet === 'feu') majFeu(dt, d);
  else if (S.mode !== 'voiture') return arrete();
  else if (d < (M.e.rayon || 13)) reussie();
  if (!M || t < prochain) return;
  prochain = t + 120;
  majTrace(t);
  majBandeau(d);
}
