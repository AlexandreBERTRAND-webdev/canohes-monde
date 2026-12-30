// Écran d'entrée, avant tout chargement : d'abord l'adresse de départ (Pyrénées-Orientales seulement), puis le mode de jeu.
import { el } from './dom.js';
import { champAdresse, STYLE_ADRESSE } from './adresses.js';

export const MODES = [
  ['exploration', 'Exploration (comme Google Earth)', 'Survole, zoome, tourne, cherche des adresses', '🌍'],
  ['avion', 'Jeu d’avion', 'Tu pilotes au-dessus de chez toi', '✈️'],
  ['voiture', 'Jeu de voiture', 'Tu roules dans les rues', '🚗'],
];

/** Les mots de l'écran d'entrée : une autre page du même monde (Risques 66) les change, comme la liste des modes. */
export const MOTS = { titre: 'Les Pyrénées-Orientales en 3D', regle: 'Fonctionne seulement dans les Pyrénées-Orientales (66).' };

/** Une autre page du même monde (Risques 66) peut demander le départ à sa façon : une fonction qui promet { x, y, mode }. Vide dans le jeu. */
export const ENTREE = { demande: null };

const STYLE = `
#depart { position: fixed; inset: 0; z-index: 100; display: flex; justify-content: center; align-items: flex-start; overflow-y: auto; touch-action: pan-y;
  padding: max(16px, 4dvh) 14px 24px; background: linear-gradient(#aee3f5, #e9f6d9); color: #1d2b4f; font-family: "Baloo 2", system-ui, sans-serif; }
#depart .carte-depart { width: min(560px, 100%); background: #fffdf7; border: 3px solid #1d2b4f; border-radius: 22px; box-shadow: 0 8px 0 rgba(29,43,79,.3); padding: 20px 18px; }
#depart h1 { margin: 0; font-size: clamp(26px, 6vw, 36px); line-height: 1.1; }
#depart h2 { margin: 14px 0 6px; font-size: 21px; }
#depart .dep-regle { margin: 8px 0 0; padding: 8px 12px; border-radius: 12px; background: #ffe9a8; font-weight: 800; font-size: 16px; }
#depart .dep-mode { display: flex; gap: 14px; align-items: center; width: 100%; text-align: left; margin: 0 0 10px; padding: 14px; border: 3px solid #1d2b4f; border-radius: 18px; background: #fff; color: #1d2b4f; cursor: pointer; font-family: inherit; }
#depart .dep-mode:hover, #depart .dep-mode:focus-visible { background: #ffe9a8; }
#depart .dep-mode i { font-style: normal; font-size: 34px; }
#depart .dep-mode b { display: block; font-size: 19px; }
#depart .dep-mode small { font-size: 14px; }
#depart .dep-retour { font: 600 15px "Baloo 2", system-ui, sans-serif; background: none; border: 0; text-decoration: underline; color: #1d2b4f; cursor: pointer; padding: 6px 0; }
#depart footer { margin-top: 12px; font-size: 12px; opacity: .75; }
` + STYLE_ADRESSE;

/** Vrai quand l'adresse de la page ne fixe pas déjà le départ (les essais donnent x et y). */
export const departAChoisir = prm => prm.has('depart') || !(prm.has('x') || prm.has('y') || prm.has('essai'));

export function demandeDepart() {
  if (ENTREE.demande) return ENTREE.demande();
  return new Promise(fini => {
    const style = el('style', {});
    style.textContent = STYLE;
    document.head.append(style);
    const corps = el('div', {});
    const ecran = el(
      'div',
      { id: 'depart', role: 'dialog', 'aria-label': 'Choisir son départ' },
      el(
        'div',
        { class: 'carte-depart' },
        el('h1', {}, MOTS.titre),
        el('p', { class: 'dep-regle' }, MOTS.regle),
        corps,
        el('footer', {}, 'Projet personnel non officiel créé par Alexandre BERTRAND. Données : IGN, RPG, cadastre, Copernicus, Sentinel-2 cloudless par EOX, © contributeurs OpenStreetMap.'),
      ),
    );
    const adresse = () => {
      const { boite, champ } = champAdresse(el, mode, { bouton: 'Chercher' });
      corps.replaceChildren(el('h2', {}, 'Où veux-tu démarrer ?'), boite);
      champ.focus({ preventScroll: true });
    };
    const mode = lieu => {
      corps.replaceChildren(
        el('h2', {}, 'Départ : ' + lieu.nom),
        ...MODES.map(([id, nom, sous, image, suite]) =>
          el(
            'button',
            { class: 'dep-mode', 'data-mode': id, 'data-suite': suite, on: { click: () => { ecran.remove(); fini({ ...lieu, mode: id, suite }); } } },
            el('i', { 'aria-hidden': 'true' }, image),
            el('span', {}, el('b', {}, nom), el('small', {}, sous)),
          ),
        ),
        el('button', { class: 'dep-retour', on: { click: adresse } }, 'Changer d’adresse'),
      );
    };
    document.body.append(ecran);
    adresse();
  });
}
