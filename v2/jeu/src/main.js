// Démarrage et boucle du jeu. Chaque module exporte init(J) et, si besoin, maj(J, dt, t). Voir v2/CONTRAT.md.
import { bus } from './noyau/bus.js';
import * as scene from './rendu/scene.js';
import * as monde from './noyau/monde.js';
import * as ciel from './rendu/ciel.js';
import * as routes from './rendu/routes.js';
import * as batiments from './rendu/batiments.js';
import * as terrain from './rendu/terrain.js';
import * as vegetation from './rendu/vegetation.js';
import * as eau from './rendu/eau.js';
import * as lointain from './rendu/lointain.js';
import * as panneaux from './objets/panneaux.js';
import * as commerces from './objets/commerces.js';
import * as monuments from './objets/monuments.js';
import * as mobilier from './objets/mobilier.js';
import * as reseau from './conduite/reseau.js';
import * as autopilote from './conduite/autopilote.js';
import * as trafic from './conduite/trafic.js';
import * as commandes from './interface/commandes.js';
import * as modeles from './vehicules/modeles.js';
import * as voiture from './vehicules/voiture.js';
import * as avion from './vehicules/avion.js';
import * as camera from './vehicules/camera.js';
import * as sons from './vehicules/sons.js';
import * as hud from './interface/hud.js';
import * as menus from './interface/menus.js';
import * as carte from './interface/carte.js';
import * as comptes from './interface/comptes.js';
import * as voix from './interface/voix.js';
const APRES_SCENE = [ciel], APRES_MONDE = [lointain, terrain, eau, vegetation, routes, batiments, panneaux, commerces, monuments, mobilier, reseau],
  JEU = [commandes, autopilote, modeles, voiture, avion, trafic, camera, sons, voix, hud, menus, carte, comptes];

const prm = new URLSearchParams(location.search), tactile = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const niveau = prm.has('q') ? +prm.get('q') : tactile ? 1 : 2;
const J = window.__J = { prm, bus: bus(), options: { vmax: 90 }, charge: true, pause: false, entrees: { gaz: 0, frein: 0, dir: 0, monte: 0, main: 0, klaxon: 0 }, auto: { actif: false },
  qualite: { niveau, tactile, ombres: niveau > 0, pixel: Math.min(devicePixelRatio || 1, [1, 1.5, 1.75, 2][niveau]), rayon: [500, 700, 1100, 1500][niveau], rayonLeger: [2500, 4000, 7000, 10000][niveau] },
  joueur: { mode: 'voiture', x: +(prm.get('x') || 686223), y: +(prm.get('y') || 6172821), z: undefined, cap: +(prm.get('cap') || 0), v: 0, dir: 0, tangage: 0, roulis: 0, hauteurSol: 0, auSol: true } };
const etape = (t, p) => { const e = document.getElementById('etape'), b = document.getElementById('barre'); if (e) e.textContent = t; if (b) b.firstElementChild.style.width = p + '%'; };
try {
  scene.init(J); for (const m of APRES_SCENE) if (m.init) await m.init(J);
  etape('Chargement du monde', 10); await monde.init(J); for (const m of APRES_MONDE) if (m.init) await m.init(J); for (const m of JEU) if (m.init) await m.init(J);
  J.monde.recale(J.joueur.x, J.joueur.y); const t0 = performance.now();
  while (!J.monde.pret(J.joueur.x, J.joueur.y) && performance.now() - t0 < 90000) { J.monde.maj(0.016, performance.now()); etape('Chargement des environs', 15 + Math.min(80, (performance.now() - t0) / 200)); await new Promise(r => setTimeout(r, 16)); }
  if (!prm.has('libre')) { for (let r = 0; r <= 400; r += 8) { let ok = false; for (let k = 0; k < Math.max(1, r / 4); k++) { const a = k / Math.max(1, r / 4) * 6.283, x = J.joueur.x + Math.cos(a) * r, y = J.joueur.y + Math.sin(a) * r, q = J.monde.routeEn(x, y, undefined, 4, w => w.n < 5 && w.niv === 0); if (q) { J.joueur.x = q.x; J.joueur.y = q.y; let c = q.cap + (q.r.s < 0 ? Math.PI : 0); if (q.r.s === 0 && prm.has('cap') && Math.cos(c - J.joueur.cap) < 0) c += Math.PI; J.joueur.cap = c; ok = true; break; } } if (ok) break; } }   // départ toujours sur une route
  J.joueur.z = J.monde.hauteurEn(J.joueur.x, J.joueur.y); J.depart = { ...J.joueur }; J.charge = false; const ch = document.getElementById('charge'); if (ch) ch.remove(); J.bus.emet('pret');
  let avant = performance.now(); const tous = [...APRES_SCENE, ...APRES_MONDE, ...JEU].filter(m => m.maj);
  const boucle = t => { requestAnimationFrame(boucle); const dtr = Math.min(1, Math.max(0, (t - avant) / 1000)), dt = Math.min(0.05, dtr); avant = t; J.dtReel = dtr; if (!J.pause) { monde.maj(J, dt, t); for (const m of tous) m.maj(J, dt, t); } scene.rends(J, dt, t); J.images = (J.images || 0) + 1; };
  requestAnimationFrame(boucle); window.__pret = true;
} catch (e) { console.error(e); etape('Le monde n’a pas pu se charger (' + e.message + '). Recharge la page.', 100); window.__erreur = String(e); }
