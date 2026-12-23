// Pictogrammes dessinés pour le jeu (SVG 48 x 48, trait encre, aplats francs). Aucun fichier à charger.
const ENCRE = '#1d2b4f';
const svg = (corps, vue = '0 0 48 48') =>
  `<svg viewBox="${vue}" aria-hidden="true" focusable="false"><g fill="none" stroke="${ENCRE}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${corps}</g></svg>`;
const p = (d, f = 'none', x = '') => `<path d="${d}" fill="${f}" ${x}/>`;
const c = (x, y, r, f = 'none', a = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${a}/>`;
const NU = 'stroke="none"';

/** Panneau rond bleu d'obligation, avec sa flèche blanche. */
const rondBleu = (fleche, trait = 5) => svg(c(24, 24, 20.5, '#1d6fc4') + p(fleche, 'none', `stroke="#fff" stroke-width="${trait}"`));

export const DESSINS = {
  tortue: svg(
    p('M9 33c-3 0-5-1-6-3 3 0 4-1 5-3', '#8fcf6a') +
      p('M13 35v4h6v-4M29 35v4h6v-4', '#8fcf6a') +
      p('M36 26c1-6 9-7 10-1 .6 5-4 8-9 8', '#8fcf6a') +
      c(41.6, 24.4, 1.5, ENCRE, NU) +
      p('M8 33C8 20 16 12 24 12s15 8 15 21z', '#3f9b57') +
      p('M24 17l6 5-2 7h-8l-2-7z', '#8fcf6a', 'stroke-width="2"') +
      p('M24 12.500v4M30 22l6-2M28 29l3 4M20 29l-3 4M18 22l-6-2', 'none', 'stroke-width="2"'),
  ),
  lievre: svg(
    p('M27 18C22 14 17 7 20 4c3-2 8 5 11 12', '#f7e3c8') +
      p('M31 16C29 9 29 2 33 3c4 1 4 8 3 14', '#f7e3c8') +
      p('M7 29c-3-1-4 2-3 4 1 1 3 1 4 0', '#fff') +
      p(
        'M8 34c-1-9 9-14 17-12 1-5 7-8 12-5 4 2 6 6 5 9-1 2-4 3-7 3-1 5 0 7 5 8 2 .5 2 3 0 3h-8l-5-6c-3 2-6 2-8 2l5 2c2 1 1 3-1 3H13c-3 0-5-3-5-7z',
        '#e8c190',
      ) +
      c(37, 21.5, 1.6, ENCRE, NU),
  ),
  fusee: svg(
    p('M13 30c-5 1-8 5-9 14 9-1 13-4 14-9', '#f7a23b') +
      p('M12 34c-2 1-4 3-4 6 3 0 5-2 6-4', '#ffe28a', NU) +
      p('M17 21L8 23l-3 9 9-2M27 31l-2 9-9 3 2-9', '#1d6fc4') +
      p('M14 27C18 14 29 5 43 5c0 14-9 25-22 29z', '#fff') +
      p('M33 6.500c3-1 6.500-1.500 10-1.500 0 3.500-.5 7-1.500 10z', '#d5232f') +
      c(28, 20, 4.4, '#5fb8dc'),
  ),
  ou: svg(
    p('M4 38l11-5 9 4 10-4 10 4V20l-10-4-10 4-9-4L4 20z', '#fff') +
      p('M15 16v17M24 20v17M34 16v17', 'none', 'stroke-width="1.8" stroke-opacity=".45"') +
      p('M24 31C17 23 14 19 14 14a10 10 0 0120 0c0 5-3 9-10 17z', '#d5232f') +
      c(24, 14, 4, '#fff'),
  ),
  avion: svg(
    p('M5 27l5-1 5 3 10-2-11-12 4-1 17 10 6-1c3-.5 5 1 5 2.500S43 29 40 30L16 35c-3 .5-5-.5-6.5-2.500z', '#fff') +
      p('M23 30l-6 9 4-.5 11-10', '#d5232f') +
      p('M7 21l-3 1 6 8', '#d5232f') +
      c(37, 26.5, 1.2, ENCRE, NU) +
      c(32.5, 27.5, 1.2, ENCRE, NU),
  ),
  voiture: svg(
    p('M4 31c0-5 2-7 7-8l4-7c1-2 3-3 5-3h9c2 0 4 1 5 2l6 8c4 .5 5 3 5 7v3H4z', '#d5232f') +
      p('M16 23l3-6h5v6zM27 17h3l5 6h-8z', '#bfe8f7', 'stroke-width="2"') +
      c(14, 33, 5, '#fff') +
      c(35, 33, 5, '#fff'),
  ),
  vue: svg(p('M5 16h8l3-5h12l3 5h12v22H5z', '#fff') + c(24, 26, 8, '#5fb8dc') + c(24, 26, 3, '#fff', NU) + p('M9 21h3', 'none')),
  maison: svg(
    p('M10 22v19h28V22', '#fff') +
      p('M4 24L24 6l20 18', 'none') +
      p('M8 21L24 7l16 14z', '#d5232f') +
      p('M20 41V29h8v12', '#f2b61f') +
      p('M33 11V6h4v8', '#d5232f'),
  ),
  mission: svg(
    p('M8 21h32v20H8z', '#f2b61f') +
      p('M5 13h38v9H5z', '#ffd763') +
      p('M20 13h8v28h-8z', '#d5232f') +
      p('M24 13C18 3 8 5 12 10c2 3 8 3 12 3zM24 13c6-10 16-8 12-3-2 3-8 3-12 3z', '#d5232f'),
  ),
  cap: svg(p('M24 4l15 34-15-8-15 8z', '#16b3a2')),
  pause: svg(p('M14 10h6v28h-6zM28 10h6v28h-6z', ENCRE)),
  jouer: svg(p('M16 9l24 15-24 15z', '#fff')),
  croix: svg(p('M13 13l22 22M35 13L13 35', 'none', 'stroke-width="5"')),
  etoile: svg(p('M24 4l6 13 14 1.5-10.5 9.5 3 14L24 35l-12.5 7 3-14L4 18.5 18 17z', '#f7c42d')),
  medaille: svg(
    p('M15 4l6 14M33 4l-6 14M21 4h6', 'none') +
      p('M14 4h8l5 14h-6zM34 4h-8l-5 14h6z', '#d5232f') +
      c(24, 30, 12, '#f7c42d') +
      p('M24 23l2 4.5 5 .5-3.7 3.3 1 4.700L24 33.5 19.7 36l1-4.700L17 28l5-.5z', '#fff', 'stroke-width="1.6"'),
  ),
  reglages: svg(p('M8 14h32M8 24h32M8 34h32', 'none') + c(17, 14, 4.5, '#f7c42d') + c(31, 24, 4.5, '#5fb8dc') + c(20, 34, 4.5, '#d5232f')),
  son: svg(p('M6 18h8l10-9v30l-10-9H6z', '#fff') + p('M30 17c4 4 4 10 0 14M35 11c8 7 8 19 0 26', 'none')),
  muet: svg(p('M6 18h8l10-9v30l-10-9H6z', '#fff') + p('M31 18l11 12M42 18L31 30', 'none')),
  voix: svg(p('M6 10h36v22H24l-9 8v-8H6z', '#fff') + p('M14 18h20M14 24h13', 'none')),
  loupe: svg(c(20, 20, 13, '#bfe8f7') + p('M30 30l12 12', 'none', 'stroke-width="5"')),
  plein: svg(p('M6 17V6h11M31 6h11v11M42 31v11H31M17 42H6V31', 'none', 'stroke-width="4"')),
  plus: svg(p('M24 10v28M10 24h28', 'none', 'stroke-width="5"')),
  moins: svg(p('M10 24h28', 'none', 'stroke-width="5"')),
  ici: svg(c(24, 24, 12, '#fff') + c(24, 24, 5, '#d5232f') + p('M24 4v8M24 36v8M4 24h8M36 24h8', 'none')),
  joueurs: svg(
    c(17, 16, 7, '#f7c42d') + c(33, 18, 6, '#5fb8dc') + p('M4 40c0-10 5-14 13-14s13 4 13 14z', '#f7c42d') + p('M31 27c8 0 13 4 13 13H31', '#5fb8dc'),
  ),
  trafic: svg(
    p('M4 24h22v11H4zM8 24l3-7h9l3 7', '#5fb8dc') +
      c(10, 36, 3.5, '#fff') +
      c(21, 36, 3.5, '#fff') +
      p('M29 18h15v9M32 18l2-5h7l2 5', '#f7c42d') +
      p('M29 18v9h15v-9z', '#f7c42d') +
      c(33, 28, 2.8, '#fff') +
      c(41, 28, 2.8, '#fff'),
  ),
  matin: svg(p('M12 34a12 12 0 0124 0z', '#f7a23b') + p('M4 34h40M24 13v5M10 20l3 3M38 20l-3 3M10 41h28', 'none')),
  midi: svg(c(24, 24, 9, '#f7c42d') + p('M24 5v5M24 38v5M5 24h5M38 24h5M11 11l3 3M34 34l3 3M37 11l-3 3M14 34l-3 3', 'none')),
  soir: svg(p('M12 32a12 12 0 0124 0z', '#e2542f') + p('M4 32h40M9 38h30M16 44h16', 'none')),
  nuit: svg(p('M31 7A18 18 0 1041 31 15 15 0 0131 7z', '#ffe9a8') + p('M38 9v6M35 12h6', 'none', 'stroke-width="2"')),
  route: svg(
    p('M14 42L20 6h8l6 36z', '#8d97a8') +
      p('M24 11v5M24 21v6M24 32v6', 'none', 'stroke="#fff"') +
      p('M5 24h6M9 20l4 4-4 4M43 24h-6M39 20l-4 4 4 4', 'none'),
  ),
  // bouton « Route » : la route, et une flèche qui y ramène
  retourroute: svg(
    p('M18 44L25 5h9l10 39z', '#8d97a8') +
      p('M29.6 10v5M30 21v6M30.600 33v7', 'none', 'stroke="#fff"') +
      p('M6 41C3 27 9 19 21 19', 'none', 'stroke="#fff" stroke-width="10"') +
      p('M17 9l12 10-12 10z', '#fff', 'stroke="#fff" stroke-width="7"') +
      p('M6 41C3 27 9 19 21 19', 'none', 'stroke="#d5232f" stroke-width="5.5"') +
      p('M18 10.500L28.500 19 18 27.500z', '#d5232f', 'stroke="#d5232f" stroke-width="2"'),
  ),
  aide: svg(c(24, 24, 19, '#fff') + p('M18 19c0-8 13-8 13 0 0 5-6 5-6 10', 'none', 'stroke-width="4"') + c(25, 36, 1.5, ENCRE)),
  volant: svg(c(24, 24, 18, '#fff') + c(24, 24, 11, '#bfe8f7') + p('M13 23c7-3 15-3 22 0M24 28v7', 'none', 'stroke-width="5"') + c(24, 25, 4, ENCRE)),
  vitesse: svg(
    p('M6 36a19 19 0 1136 0z', '#fff') + p('M24 34l9-13', 'none', 'stroke-width="4" stroke="#d5232f"') + p('M11 31l2 .5M15 20l2 2M24 16v3', 'none'),
  ),
  mer: svg(p('M4 27c4-4 7-4 10 0s7 4 10 0 7-4 10 0 7 4 10 0v14H4z', '#3aa7cf') + c(33, 13, 7, '#f7c42d')),
  montagne: svg(p('M3 40L18 13l8 13 5-7 14 21z', '#7fae62') + p('M18 13l-5 9 4 2 3-2 3 2z', '#fff')),
  chateau: svg(
    p('M7 41V16h5v4h4v-4h5v4h6v-4h5v4h4v-4h5v25z', '#e8c190') + p('M20 41v-8a4 4 0 018 0v8', '#8a5a2b') + p('M14 16V7l7 3-7 3', '#d5232f'),
  ),
  ville: svg(
    p('M5 41V24l8-7 8 7v17z', '#fff') +
      p('M21 41V12h12v29', '#f2d6ae') +
      p('M20 12l7-8 7 8z', '#d5232f') +
      p('M33 41V25h10v16', '#fff') +
      p('M11 41v-8h4v8M25 18h4M25 25h4M37 31h2', 'none'),
  ),
  rigolo: svg(c(24, 24, 19, '#f7c42d') + p('M13 27c2 12 20 12 22 0z', '#fff') + c(17, 18, 2, ENCRE) + c(31, 18, 2, ENCRE)),
  // consignes du pilote : les vrais panneaux ronds bleus à flèche blanche
  gauche: rondBleu('M35 24H14M22 15l-9 9 9 9'),
  droite: rondBleu('M13 24h21M26 15l9 9-9 9'),
  demitour: rondBleu('M31 35V21a8 8 0 00-16 0v11M9 26l6 7 6-7'),
  rondpoint: rondBleu(
    'M33 17a11 11 0 00-19-1M13 10v7h7M13.500 29a11 11 0 0011 7M31 38.500l-6-2.500 3-6M35.500 23a11 11 0 01-3.500 10M40 28l-5-6-5 4',
    4,
  ),
  autoroute: svg(
    `<rect x="4" y="4" width="40" height="40" rx="7" fill="#1d6fc4"/>` +
      p('M15 38l6-28M33 38l-6-28', 'none', 'stroke="#fff" stroke-width="4"') +
      p('M10 17h28M13 17v5M35 17v5', 'none', 'stroke="#fff" stroke-width="4"'),
  ),
  sortie: svg(
    `<rect x="4" y="4" width="40" height="40" rx="7" fill="#1d6fc4"/>` +
      p('M17 38V11M11 17l6-7 6 7M17 33c0-9 7-10 16-12M28 15l7 5-5 7', 'none', 'stroke="#fff" stroke-width="4"'),
  ),
  arrivee: svg(
    p('M12 44V6', 'none', 'stroke-width="4"') + p('M12 7h28l-7 9 7 9H12z', '#fff') + p('M12 7h9v9h-9zM30 7h10l-7 9h-3zM21 16h9v9h-9z', ENCRE, NU),
  ),
  lieu: svg(p('M24 44C13 31 9 25 9 18a15 15 0 0130 0c0 7-4 13-15 26z', '#d5232f') + c(24, 18, 6, '#fff')),
  retour: svg(p('M20 10L7 24l13 14M8 24h33', 'none', 'stroke-width="5"')),
};

/** Dessin prêt à poser dans une page ; un nom inconnu donne un dessin vide plutôt qu'une erreur. */
export const dessin = nom => DESSINS[nom === 'carte' ? 'ou' : nom] || svg('');
