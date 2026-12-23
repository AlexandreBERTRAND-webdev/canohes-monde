// Les petites missions : ce qu'il faut faire, où, et ce que dit la voix. Aucune violence, aucun chronomètre, aucun échec.
// Une étape : { nom, mot, voix, x, y, e?, cap?, objet (missions_objets.js), rayon, fait (phrase quand c'est réussi) } ; elle se calcule au moment
// où elle commence, à partir de l'endroit atteint juste avant.
import { D } from './donnees.js';

// ── trouver un endroit au bord d'une rue tranquille ──
const RUE = R => e => R.nat[e] === 0 && R.imp[e] >= 3 && R.imp[e] <= 5 && R.lim[e] <= 50 && !(R.drap[e] & 20) && R.larg[e] >= 35;
/** Un point de rue entre d0 et d1 mètres de (x, y), en ville de préférence. */
export function rueAutour(J, x, y, d0, d1) {
  const N = J.reseau,
    R = N.R,
    bonne = RUE(R);
  for (let k = 0; k < 60; k++) {
    const a = Math.random() * 2 * Math.PI,
      d = d0 + Math.random() * (d1 - d0),
      ville = k < 35,
      p = N.plusProche(x + Math.cos(a) * d, y + Math.sin(a) * d, { rayon: 90, boucle: true, filtre: e => bonne(e) && (!ville || R.drap[e] & 1) });
    if (!p || !J.monde.existe(J.monde.cle(p.x, p.y))) continue;
    const r = Math.hypot(p.x - x, p.y - y);
    if (r > d0 * 0.7 && r < d1 * 1.3) return { x: p.x, y: p.y, e: p.e, cap: p.cap };
  }
  return null;
}
/** Dans un village si on y est déjà, sinon dans le plus proche. */
function auVillage(J, q, d0, d1) {
  const p = rueAutour(J, q.x, q.y, d0, d1);
  if (p) return p;
  const c = [...D.communes].sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y))[0];
  return c && rueAutour(J, c.x, c.y, 0, 400);
}
/** La vraie boulangerie la plus proche parmi les blocs chargés. */
function boulangerie(J) {
  const S = J.joueur;
  let mieux = null,
    d0 = 1800;
  for (const b of J.monde.blocs.values())
    for (const c of b.meta?.decor?.commerces || []) {
      if (!/bakery|pastry/.test(c[6])) continue;
      const x = b.x0 + c[0],
        y = b.y0 + c[1],
        d = Math.hypot(x - S.x, y - S.y),
        p = d < d0 && d > 60 && J.reseau.plusProche(x, y, { rayon: 45, boucle: true });
      if (p) {
        d0 = d;
        mieux = { x: p.x, y: p.y, e: p.e, cap: p.cap, nom: c[7] };
      }
    }
  return mieux;
}
/** Une belle sortie pour le passager : un lieu connu, ni trop près ni trop loin. */
function sortie(J, q) {
  const l = D.lieux.filter(o => {
    const d = Math.hypot(o.x - q.x, o.y - q.y);
    return d > 1200 && d < 14000;
  });
  l.sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y));
  return l[Math.floor(Math.random() * Math.min(4, l.length))];
}

const PORTES = ['chez Lina', 'chez Papi Jo', 'chez Marta', 'chez Nino', 'chez Zoé', 'chez Tonton Pep'];
const melange = l => [...l].sort(() => Math.random() - 0.5);
const chez = (J, q, i, objet, nom, voix, fait) => {
  const p = auVillage(J, q, 180, 420);
  return p && { ...p, nom, mot: nom, voix, fait, objet };
};

// ── les feux : une colline près de l'eau, et l'endroit d'où l'on arrive par la mer ou le lac ──
const FEUX = [
  { x: 707380, y: 6157230, ou: 'près du fort Saint-Elme', dep: [709250, 6159350] },
  { x: 710760, y: 6156840, ou: 'près du phare du cap Béar', dep: [712600, 6159300] },
  { x: 712250, y: 6150700, ou: 'dans la garrigue de Cerbère', dep: [714900, 6152300] },
];

export const LISTE = [
  {
    id: 'pain',
    nom: 'Le pain du village',
    scene: 'm-pain',
    phrase: 'La boulangère a besoin de toi ! On apporte le pain aux voisins.',
    etapes: J => {
      const noms = melange(PORTES);
      const pain = (q, i) => chez(J, q, i, 'drapeau', noms[i], `Maintenant, on livre ${noms[i]}.`, i < 2 ? 'Miam, du pain tout chaud !' : 'Tout le monde a son pain !');
      return [
        q => {
          const p = boulangerie(J) || auVillage(J, q, 150, 500);
          return p && { ...p, nom: 'la boulangerie', mot: 'À la boulangerie', voix: 'Va chercher le pain à la boulangerie.', fait: 'Le pain est dans la voiture !', objet: 'pain' }; // prettier-ignore
        },
        q => pain(q, 0),
        q => pain(q, 1),
        q => pain(q, 2),
      ];
    },
  },
  {
    id: 'passager',
    nom: 'Le taxi de Manon',
    scene: 'm-passager',
    phrase: 'Manon voudrait partir en balade. Tu l’emmènes ?',
    etapes: J => {
      let but;
      return [
        q => {
          const p = auVillage(J, q, 120, 420);
          return p && { ...p, nom: 'Manon', mot: 'Manon t’attend', voix: 'Va chercher Manon, elle attend au bord de la route.', fait: 'Bonjour ! Merci de m’emmener.', objet: 'passager' }; // prettier-ignore
        },
        q => {
          but = sortie(J, q);
          if (!but) return null;
          return { x: but.x, y: but.y, nom: but.nom, mot: but.nom, voix: `On va à cet endroit : ${but.nom}.`, fait: 'On est arrivé ! Merci pour la balade.', objet: 'drapeau', rayon: 20 }; // prettier-ignore
        },
      ];
    },
  },
  {
    id: 'facteur',
    nom: 'Le petit facteur',
    scene: 'm-facteur',
    phrase: 'Il y a cinq lettres à distribuer. Cherche les boîtes jaunes !',
    etapes: J => {
      const noms = melange(PORTES),
        reste = ['Encore quatre lettres.', 'Encore trois lettres.', 'Encore deux lettres.', 'Plus qu’une lettre !', 'Toutes les lettres sont arrivées !'];
      return [0, 1, 2, 3, 4].map(i => q => chez(J, q, i, 'boite', noms[i], i ? `La lettre suivante est pour ${noms[i].replace('chez ', '')}.` : `Première lettre : ${noms[i]}.`, reste[i])); // prettier-ignore
    },
  },
  {
    id: 'chat',
    nom: 'Où est Biscotte ?',
    scene: 'm-chat',
    phrase: 'Le chat Biscotte s’est perdu. On le cherche ensemble ?',
    etapes: J => [
      q => {
        const p = auVillage(J, q, 160, 380);
        return p && { ...p, nom: 'un indice', mot: 'Un premier indice', voix: 'Quelqu’un a vu Biscotte par ici.', fait: 'Il vient de repartir ! On l’entend miauler.', objet: 'drapeau', miaou: true }; // prettier-ignore
      },
      q => {
        const p = auVillage(J, q, 160, 380);
        return p && { ...p, nom: 'un indice', mot: 'Encore un indice', voix: 'Écoute bien, il n’est plus très loin.', fait: 'Il est passé ici, on y est presque !', objet: 'drapeau', miaou: true }; // prettier-ignore
      },
      q => {
        const p = auVillage(J, q, 160, 380);
        return p && { ...p, nom: 'Biscotte', mot: 'Le voilà !', voix: 'Regarde, il est là-bas. Doucement !', fait: 'Tu as retrouvé Biscotte ! Il ronronne.', objet: 'chat', miaou: true }; // prettier-ignore
      },
    ],
  },
  {
    id: 'feu',
    nom: 'Au feu, Canadair !',
    scene: 'm-feu',
    phrase: 'De la fumée sur la colline ! Vole jusque-là et verse l’eau dessus.',
    avion: true,
    etapes: () => {
      const f = FEUX[Math.floor(Math.random() * FEUX.length)];
      return [
        () => ({
          ...f,
          nom: 'la fumée',
          mot: 'Vole vers la fumée',
          voix: 'Vole vers la fumée. Quand tu es au-dessus, appuie sur la goutte d’eau.',
          fait: 'Le feu est éteint ! Bravo le pompier du ciel.',
          objet: 'feu',
          rayon: 170,
        }),
      ];
    },
  },
];
