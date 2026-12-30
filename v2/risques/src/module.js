// Ajoute au monde 3D l'outil de risques : le panneau s'affiche et se règle tout de suite, le monde arrive derrière.
import { ENTREE } from '../../jeu/src/interface/depart.js';
import { B } from './bus.js';
import { L, lis, parInsee, choisisCommune, choisisPoint } from './lieu.js';
import * as sim from './simulation.js';
import * as projet from './projet.js';
import * as vues from './vue/ou.js';
import * as carte from './vue/carte.js';
import * as plan from './vue/plan.js';
import * as secours from './vue/secours.js';
import * as evacuation from './vue/evacuation.js';
import * as panneau from './ui/panneau.js';
import * as partage from './ui/partage.js';

const p = new URLSearchParams(location.search), nombre = n => (p.has(n) && Number.isFinite(+p.get(n)) ? +p.get(n) : null),
  duProjet = projet.lisLien(p.get('projet')), suite = duProjet ? 'projet' : p.get('suite'), point = duProjet || (nombre('x') !== null && nombre('y') !== null ? { x: nombre('x'), y: nombre('y') } : null);
let J = null;
panneau.construit();
// lien direct : #scenario=... (un scénario enregistré), ?commune=66053, ?x=&y=, ?suite=projet, ?projet=type_x_y_cap_taille
const rouvreLAdresse = async () => { const o = await partage.deLAdresse(); if (!o) return false; try { partage.rouvre(o); return true; } catch (e) { partage.refuse(e); return false; } };
lis().then(async () => {
  if (!L.pret) return;
  if (await rouvreLAdresse()) return;
  if (point) choisisPoint(point); else { const c = parInsee(p.get('commune')); if (c) choisisCommune(c); }
});
addEventListener('hashchange', rouvreLAdresse); // un lien collé dans la même page
B.ecoute('commune', c => panneau.garde.ecris(c.i));

/** Les fichiers de la vue 3D partent en même temps, mais après le panneau et le plan : la page les range dans un gabarit. */
const avance = () => { const t = document.getElementById('r-avance'); if (t) { document.head.append(t.content); t.remove(); } };

/** Le monde attend le choix de la commune : sans elle, il chargerait le mauvais endroit. */
ENTREE.demande = () => new Promise(f => { const pars = () => setTimeout(() => { avance(); f({ x: L.adresse?.x ?? L.commune.x, y: L.adresse?.y ?? L.commune.y, mode: 'exploration' }); }, 60); if (L.commune) pars(); else { const fin = B.ecoute('commune', () => { fin(); pars(); }); } });

function init(jeu) {
  J = jeu;
  J.choix ||= { x: J.joueur.x, y: J.joueur.y, mode: 'exploration' };
  if (duProjet) Object.assign(J.joueur, { x: duProjet.x, y: duProjet.y });
  J.options.trafic = false; // une carte, pas une promenade : ni circulation, ni passants
  for (const s of ['.ex-haut', '.ex-bas', '.ex-pin']) document.querySelector('#explore ' + s)?.classList.add('r-absent');
  vues.init(J); sim.init(J); projet.init(J);
  J.bus.ecoute('pret', async () => {
    await lis();
    if (!L.commune) choisisPoint({ x: J.joueur.x, y: J.joueur.y });
    panneau.branche(J); carte.branche(J); plan.etat(''); B.emet('monde');
    if (suite === 'projet') panneau.va('projet'); else if (!L.adresse) carte.voirCommune(0.01);
    if (duProjet) projet.reprend(duProjet);
    globalThis.__outil = true;
  });
}
function maj(jeu, dt, t) {
  carte.maj(t);
  sim.maj(jeu, dt, t);
  secours.maj(t);
  evacuation.maj(t);
  projet.maj(jeu, dt, t);
  panneau.maj(t);
}
// Avant le monde : le plan, le panneau et un mot sur l'avancement. Les phrases du programme 3D ne sont pas reprises telles quelles.
const t0 = performance.now(), veille = setInterval(() => {
  if (globalThis.__outil) return clearInterval(veille);
  panneau.maj(performance.now());
  const e = globalThis.__erreur;
  plan.etat(e ? (/webgl/i.test(e) ? 'Ce poste ne peut pas afficher la vue 3D (WebGL 2 absent). Le plan reste lisible ; pour simuler, utilisez un ordinateur ou un navigateur plus récent.' : 'La vue 3D n’a pas pu se charger. Vérifiez la connexion, puis rechargez la page.')
    : globalThis.__sansInternet ? 'Connexion interrompue. Nouvel essai en cours…' : !L.commune ? '' : 'Chargement de la vue 3D. Vous pouvez déjà régler le scénario.');
}, 150);
globalThis.__debut = t0;
(globalThis.__EN_PLUS ||= []).push({ init, maj });
