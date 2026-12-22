// Fenêtres du jeu : un seul système pour tous les écrans (pause, carte, destinations, réglages, compte).
// Le jeu se met en pause derrière ; Échap ou la croix ferment ; le clavier reste dans la fenêtre.
import { el } from './dom.js';
import { dessin } from './dessins.js';

const pile = [];
export const ouverte = id => pile.some(f => !id || f.id === id);

const FOCUS = 'button:not([disabled]):not([hidden]), a[href], input:not([disabled]), select, [tabindex="0"]';
function gardeFocus(e, boite) {
  if (e.key !== 'Tab') return;
  const l = [...boite.querySelectorAll(FOCUS)].filter(q => q.offsetParent !== null);
  if (!l.length) return;
  const a = document.activeElement,
    i = l.indexOf(a);
  if (e.shiftKey && i <= 0) {
    e.preventDefault();
    l.at(-1).focus();
  } else if (!e.shiftKey && i === l.length - 1) {
    e.preventDefault();
    l[0].focus();
  }
}

/**
 * Ouvre une fenêtre. Options : id, titre, icone, classe, contenu (élément ou liste), pied, fermable (oui par défaut),
 * pause (oui par défaut), surFerme (appelée une fois), focus (sélecteur à viser).
 */
export function ouvre(J, o) {
  const dejala = pile.find(f => f.id === o.id);
  if (dejala) dejala.ferme();
  const avant = document.activeElement,
    fermable = o.fermable !== false;
  const croix =
    fermable &&
    el('button', { class: 'rond croix', 'aria-label': 'Fermer', html: dessin(pile.length ? 'retour' : 'croix'), on: { click: () => f.ferme() } });
  const tete =
    o.titre &&
    el(
      'header',
      { class: 'tete' },
      o.icone && el('span', { class: 'tete-icone', html: dessin(o.icone) }),
      el('h2', { id: 't-' + o.id }, o.titre),
      croix,
    );
  const boite = el(
    'section',
    {
      class: 'fenetre ' + (o.classe || ''),
      id: 'f-' + o.id,
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': o.titre ? 't-' + o.id : null,
      'aria-label': o.titre ? null : o.label,
      tabindex: '-1',
    },
    tete,
    ...[].concat(o.contenu || []),
    o.pied,
  );
  const voile = el('div', { class: 'voile' + (o.plein ? ' plein' : '') }, boite);
  const f = {
    id: o.id,
    boite,
    voile,
    ferme(sansReprise) {
      const i = pile.indexOf(f);
      if (i < 0) return;
      pile.splice(i, 1);
      voile.remove();
      o.surFerme?.();
      if (pile.length) {
        pile.at(-1).voile.inert = false;
        pile.at(-1).boite.focus();
        return;
      }
      J.ui.cadre.inert = false;
      if (!sansReprise && o.pause !== false) J.pause = false;
      (avant && document.contains(avant) && avant !== document.body ? avant : document.getElementById('gl'))?.focus({ preventScroll: true });
    },
  };
  // les touches tapées ici (recherche, pseudo) ne doivent pas conduire la voiture
  for (const n of ['keydown', 'keyup'])
    voile.addEventListener(n, e => {
      e.stopPropagation();
      if (n === 'keydown') {
        if (e.key === 'Escape' && fermable) {
          e.preventDefault();
          f.ferme();
        }
        gardeFocus(e, boite);
      }
    });
  if (fermable)
    voile.addEventListener('pointerdown', e => {
      if (e.target === voile && performance.now() - f.t > 350) f.ferme();
    });
  f.t = performance.now();
  if (pile.length) pile.at(-1).voile.inert = true;
  J.ui.cadre.inert = true;
  pile.push(f);
  document.body.append(voile);
  if (o.pause !== false) J.pause = true;
  ((o.focus && boite.querySelector(o.focus)) || boite).focus({ preventScroll: true });
  return f;
}
/** Ferme tout et rend la main au jeu. */
export function fermeTout(J) {
  for (const f of [...pile].reverse()) f.ferme(true);
  J.pause = false;
}

// ── morceaux d'interface réutilisés ──
/** Gros bouton de fenêtre : image, mot, précision éventuelle. */
export const gros = (icone, mot, action, { sous, classe = '', image } = {}) =>
  el(
    'button',
    { class: 'gros ' + classe, on: { click: action } },
    el('span', { class: 'gros-image', html: image || dessin(icone) }),
    el('span', { class: 'gros-mot' }, mot, sous && el('small', {}, sous)),
  );
/** Groupe de choix exclusifs (boutons radio dessinés). */
export function choix(titre, valeurs, courant, action) {
  const g = el('div', { class: 'choix', role: 'radiogroup', 'aria-label': titre });
  for (const [v, mot, icone] of valeurs) {
    const b = el(
      'button',
      {
        role: 'radio',
        'aria-checked': String(v === courant),
        on: {
          click: () => {
            for (const q of g.children) q.setAttribute('aria-checked', String(q === b));
            action(v);
          },
        },
      },
      icone && el('span', { class: 'mini-icone', html: dessin(icone) }),
      mot,
    );
    g.append(b);
  }
  return g;
}
