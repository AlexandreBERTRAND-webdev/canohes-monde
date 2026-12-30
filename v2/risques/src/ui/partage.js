// Enregistrer et rouvrir un scénario : un lien ou un fichier, sans compte. Rien ne part sur un serveur : le scénario est dans l'adresse, après « # ».
import * as sim from '../simulation.js';
import * as sc from '../scenario.js';
import { L, parInsee, choisisCommune, reprendSelection } from '../lieu.js';
import { B } from '../bus.js';
import { $, bouton, note, alerte, rang } from './commun.js';
import { redessine, va } from './panneau.js';

const { E } = sim, { S } = sc; let message = '', erreur = '', adresse = '';
const nomFichier = () => `risques66-${(L.commune?.n || 'scenario').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${E.risque?.id || 'lieu'}.json`;
export async function lien() { const u = new URL(location.href); u.search = u.searchParams.has('essai') ? '?essai' : ''; u.hash = 'scenario=' + (await sc.enTexte()); return u.href; }
async function copieLien() { adresse = await lien(); try { await navigator.clipboard.writeText(adresse); message = 'Lien copié. Il contient tout le scénario.'; adresse = ''; } catch { message = 'Copiez ce lien :'; } redessine(); }
function enregistre() { const a = $('a', { href: URL.createObjectURL(new Blob([sc.enFichier()], { type: 'application/json' })), download: nomFichier() }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); message = `Fichier enregistré : ${nomFichier()}`; redessine(); }
export const enregistrer = () => [
  $('h3', {}, 'Enregistrer ce scénario'), note('Lieu, réglages, changements et sélection. Rien n’est envoyé à un serveur.'),
  rang(bouton('Copier le lien', copieLien, 'r-second', { 'data-cle': 'lien' }), bouton('Enregistrer le fichier', enregistre, 'r-second', { 'data-cle': 'fichier' })),
  message && $('p', { class: 'r-note', role: 'status' }, message), adresse && $('input', { type: 'text', class: 'r-texte', readonly: true, value: adresse, 'aria-label': 'Lien du scénario', on: { focus: e => e.target.select() } }),
];
export const ouvrir = () => [
  alerte(erreur),
  $('label', { class: 'r-champ' }, $('span', {}, 'Ouvrir un scénario enregistré (fichier)'), $('input', { type: 'file', class: 'r-texte', accept: '.json,application/json', 'data-cle': 'ouvrir', on: { change: async e => { const f = e.target.files[0]; if (!f) return; try { if (f.size > 1e6) throw new Error('Ce fichier est trop gros pour être un scénario de Risques 66.'); rouvre(sc.duFichier(await f.text())); } catch (x) { erreur = x.message; redessine(); } } } })),
];
export const cle = () => [message, erreur, adresse].join();
B.ecoute('scenario', () => { message = adresse = ''; });

/** Met en place le danger, les départs et les changements d'un scénario vérifié. Le lieu est déjà choisi. */
function pose(o) {
  if (o.danger.type) Object.assign(E.valeurs[o.danger.type], o.danger.reglages); E.departs = sc.copie(o.danger.departs);
  S.evenements = sc.copie(o.evenements); S.secours = sc.copie(o.secours); S.population = sc.copie(o.population); S.heureDebut = o.heureDebut;
}
/** Rejoue un scénario vérifié : le lieu, le scénario A, puis B s'il y en a un. */
export function rouvre(o) {
  erreur = ''; const c = parInsee(o.lieu.commune); if (!c) throw new Error('La commune de ce scénario est inconnue.');
  choisisCommune(c); reprendSelection(o.lieu.selection);
  if (!o.danger.type) { sim.choisis(null); pose(o); sc.dit(); return va('lieu'); }
  sim.choisis(o.danger.type); pose(o.parent || o); if (o.parent) sim.ensuite(() => { pose(o); sim.branche(); });
  sc.dit(); va('danger');
  const pars = () => sim.lance(); if (E.J && globalThis.__outil) pars(); else { const fin = B.ecoute('monde', () => { fin(); setTimeout(pars, 0); }); }
}
/** Le scénario contenu dans l'adresse, ou null. Une adresse abîmée se dit à l'écran. */
export async function deLAdresse() {
  const t = location.hash.match(/^#scenario=([\w-]+)/)?.[1]; if (!t) return null;
  try { return await sc.duTexte(t); } catch (e) { erreur = e.message; redessine(); return null; }
}
export function refuse(e) { erreur = e.message; redessine(); }
