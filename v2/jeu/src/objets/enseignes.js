// Genres de commerces : nom affiché, famille de couleur, façon de dessiner l'enseigne. Aucun logo : seulement le nom et la couleur de la marque.
import { ecrit, large } from './signes.js';

// genre OSM : [libellé, couleur du bandeau, couleur du texte, bannière (store) ou null]
const T = {
  bakery: ['Boulangerie', '#7a3b1d', '#ffe9c4', '#b5652d'],
  pastry: ['Pâtisserie', '#6d2f45', '#ffe6ea', '#a34a68'],
  butcher: ['Boucherie', '#8f1f1f', '#fff', '#8f1f1f'],
  greengrocer: ['Primeur', '#2f6b34', '#fff', '#3d8a45'],
  wine: ['Cave à vins', '#571a2b', '#f3dcb0', '#571a2b'],
  alcohol: ['Cave à vins', '#571a2b', '#f3dcb0', '#571a2b'],
  winery: ['Domaine viticole', '#571a2b', '#f3dcb0', null],
  convenience: ['Supérette', '#23703b', '#fff', '#23703b'],
  grocery: ['Épicerie', '#23703b', '#fff', '#23703b'],
  supermarket: ['Supermarché', '#b01c22', '#fff', null],
  deli: ['Traiteur', '#5c4a1f', '#fff1d0', '#8a7030'],
  cheese: ['Fromagerie', '#8a6a1f', '#fff4d6', '#c79a35'],
  seafood: ['Poissonnerie', '#1c5a86', '#fff', '#2a78ad'],
  farm: ['Produits de la ferme', '#5d6b27', '#fff', null],
  restaurant: ['Restaurant', '#45231d', '#f6e2bd', '#8c2f2a'],
  fast_food: ['Restauration rapide', '#b83a1c', '#fff', '#b83a1c'],
  cafe: ['Café', '#2d3b36', '#f2e3c2', '#36574c'],
  bar: ['Bar', '#23303c', '#f5d27a', '#2f4a63'],
  pub: ['Bar', '#23303c', '#f5d27a', '#2f4a63'],
  ice_cream: ['Glacier', '#d57f9a', '#fff', '#e8a9bd'],
  pharmacy: ['Pharmacie', '#0d7a3f', '#fff', null],
  doctors: ['Cabinet médical', '#e9efef', '#205a6b', null],
  dentist: ['Dentiste', '#e9efef', '#205a6b', null],
  clinic: ['Centre médical', '#e9efef', '#205a6b', null],
  hospital: ['Hôpital', '#e9efef', '#205a6b', null],
  veterinary: ['Vétérinaire', '#1f6f8b', '#fff', null],
  optician: ['Opticien', '#1f4a7a', '#fff', null],
  hearing_aids: ['Audition', '#2d6fa0', '#fff', null],
  hairdresser: ['Coiffeur', '#2b2b30', '#f0eef2', '#2b2b30'],
  beauty: ['Institut de beauté', '#8a5a78', '#fff', '#a8769a'],
  massage: ['Massage', '#5f6f5a', '#fff', null],
  tattoo: ['Tatouage', '#1d1d20', '#fff', null],
  pet_grooming: ['Toilettage', '#4b7a72', '#fff', null],
  laundry: ['Laverie', '#1c6fa8', '#fff', null],
  dry_cleaning: ['Pressing', '#1c6fa8', '#fff', null],
  florist: ['Fleuriste', '#3f7a46', '#fff', '#5a9a5e'],
  clothes: ['Vêtements', '#35343b', '#fff', '#55525e'],
  shoes: ['Chaussures', '#4d3a2c', '#fff', '#6e5540'],
  jewelry: ['Bijouterie', '#1f2a44', '#e8cf8e', null],
  gift: ['Cadeaux', '#8b3b52', '#fff', '#b05a72'],
  books: ['Librairie', '#27463b', '#f0e4c8', '#27463b'],
  newsagent: ['Presse', '#a51d23', '#fff', '#a51d23'],
  tobacco: ['Tabac', '#7c1a1c', '#fff', '#7c1a1c'],
  bank: ['Banque', '#174a7c', '#fff', null],
  post_office: ['La Poste', '#ffcb05', '#1b3a7a', null],
  estate_agent: ['Agence immobilière', '#2f5d62', '#fff', null],
  insurance: ['Assurances', '#1d4e89', '#fff', null],
  notary: ['Notaire', '#cbb06a', '#2b2416', null],
  lawyer: ['Avocat', '#3a3a3a', '#fff', null],
  travel_agent: ['Agence de voyages', '#1a7fa0', '#fff', null],
  driving_school: ['Auto-école', '#c9302c', '#fff', null],
  car_repair: ['Garage', '#2b3a4a', '#fff', null],
  car: ['Concession auto', '#2b3a4a', '#fff', null],
  car_parts: ['Pièces auto', '#2b3a4a', '#fff', null],
  car_wash: ['Lavage auto', '#1877b8', '#fff', null],
  car_rental: ['Location de voitures', '#1f5f3a', '#fff', null],
  bicycle: ['Cycles', '#2f7a4c', '#fff', null],
  fuel: ['Station-service', '#c8283a', '#fff', null],
  doityourself: ['Bricolage', '#c9571b', '#fff', null],
  hardware: ['Quincaillerie', '#a8501c', '#fff', null],
  garden_centre: ['Jardinerie', '#3a7a3a', '#fff', null],
  furniture: ['Meubles', '#5a4636', '#fff', null],
  electronics: ['Électroménager', '#274c77', '#fff', null],
  mobile_phone: ['Téléphonie', '#40406a', '#fff', null],
  sports: ['Sports', '#1f5fa0', '#fff', null],
  toys: ['Jouets', '#d0672c', '#fff', '#e08a3c'],
  funeral_directors: ['Pompes funèbres', '#3d3a45', '#e6e1ea', null],
  hotel: ['Hôtel', '#234a5e', '#f4e3b8', '#234a5e'],
  guest_house: ['Chambres d’hôtes', '#5d6b4a', '#fff', null],
  hostel: ['Auberge', '#5d6b4a', '#fff', null],
  museum: ['Musée', '#6e3b1e', '#fff', null],
  gallery: ['Galerie d’art', '#2c2c2c', '#fff', null],
  information: ['Office de tourisme', '#0a4d9e', '#fff', null],
  townhall: ['Mairie', 'plaque'],
  school: ['École', 'plaque'],
  kindergarten: ['Crèche ou maternelle', 'plaque'],
  college: ['Collège', 'plaque'],
  library: ['Médiathèque', 'plaque'],
  police: ['Police', '#143a7b', '#fff', null],
  fire_station: ['Sapeurs-pompiers', '#b5161c', '#fff', null],
  community_centre: ['Salle municipale', 'plaque'],
  social_centre: ['Centre social', 'plaque'],
  theatre: ['Théâtre', '#7a1f2c', '#f6dca0', null],
  arts_centre: ['Centre culturel', '#3b3553', '#fff', null],
  music_school: ['École de musique', 'plaque'],
  cinema: ['Cinéma', '#1c1c22', '#ffd257', null],
  casino: ['Casino', '#6d1326', '#ffd97a', null],
  marketplace: ['Marché', '#a8432a', '#fff', null],
  nightclub: ['Discothèque', '#2a1a48', '#f07ad0', null],
  fitness_centre: ['Salle de sport', '#22262b', '#ff8a2b', null],
  bowling_alley: ['Bowling', '#22306b', '#fff', null],
};
// couleurs d'enseigne des marques présentes dans le département : [motif, fond, texte]
const MARQUES = [
  [/la poste/i, '#ffcb05', '#1b3a7a'],
  [/banque postale/i, '#1b3a7a', '#fff'],
  [/cr[ée]dit agricole/i, '#007d8f', '#fff'],
  [/intermarch|netto/i, '#d8101c', '#fff'],
  [/carrefour city|carrefour contact|carrefour express/i, '#1f7a45', '#fff'],
  [/carrefour/i, '#1e5bc6', '#fff'],
  [/leclerc/i, '#0066b3', '#fff'],
  [/super u|hyper u|u express|utile/i, '#e3001b', '#fff'],
  [/lidl/i, '#0050aa', '#ffe500'],
  [/aldi/i, '#0b1f63', '#fff'],
  [/caisse d.?[ée]pargne/i, '#c8102e', '#fff'],
  [/banque populaire/i, '#0a3a7a', '#fff'],
  [/soci[ée]t[ée] g[ée]n[ée]rale|^sg$/i, '#1a1a1a', '#fff'],
  [/bnp/i, '#00915a', '#fff'],
  [/^lcl|cr[ée]dit lyonnais/i, '#14306f', '#fff'],
  [/^cic/i, '#0a6a9f', '#fff'],
  [/cr[ée]dit mutuel/i, '#d5202a', '#fff'],
  [/total/i, '#e1322b', '#fff'],
  [/dyneff/i, '#1a3f8a', '#fff'],
  [/esso/i, '#1b4aa0', '#fff'],
  [/mcdonald/i, '#27482f', '#ffc72c'],
  [/burger king/i, '#d62300', '#fff'],
  [/^kfc/i, '#b01a24', '#fff'],
  [/spar/i, '#1f7a3a', '#fff'],
  [/vival|petit casino|casino shop/i, '#1c7a47', '#fff'],
  [/proxi/i, '#c4161c', '#fff'],
  [/picard/i, '#1a4c9a', '#fff'],
  [/biocoop/i, '#4a7a2a', '#fff'],
  [/marie blach/i, '#4a2a1a', '#f6e0bd'],
  [/renault/i, '#1c1c1c', '#ffd800'],
  [/peugeot/i, '#111418', '#fff'],
  [/citro/i, '#b3202a', '#fff'],
  [/feu vert/i, '#1d8a3c', '#fff'],
  [/norauto/i, '#143e8c', '#ffd200'],
  [/optic 2000/i, '#0b2e6f', '#fff'],
  [/krys/i, '#d8101c', '#fff'],
  [/intersport/i, '#0b4ea2', '#fff'],
  [/sport 2000/i, '#0a4aa0', '#fff'],
  [/action/i, '#0f57a5', '#fff'],
  [/gifi/i, '#d8101c', '#fff'],
  [/basic.?fit/i, '#ff7a00', '#1a1a1a'],
  [/orange bleue/i, '#ef7d17', '#fff'],
  [/weldom/i, '#c4161c', '#fff'],
  [/mr.?bricolage/i, '#e2001a', '#fff'],
  [/bricomarch/i, '#c9101c', '#fff'],
  [/grand frais/i, '#3a7a2a', '#fff'],
  [/tabac/i, '#7c1a1c', '#fff'],
];
export const PLAQUES = new Set(Object.keys(T).filter(k => T[k][1] === 'plaque'));

export function genreDe(g) {
  const k = g.split(':')[1],
    t = T[k];
  if (t) return t;
  const l = k === 'yes' ? 'Commerce' : k.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
  return [l, '#46505c', '#fff', null];
}
export function couleurs(g, nom) {
  const t = genreDe(g),
    m = MARQUES.find(([re]) => re.test(nom));
  if (m) return [m[1], m[2], t[3] ? m[1] : null];
  if (t[1] === 'plaque') return ['#1f4f8f', '#fff', null];
  return [t[1], t[2], t[3]];
}

/** Lettrage d'un bandeau de façade : nom au centre, métier plus petit si le nom ne le dit pas déjà. */
export function bandeau(g, nom, l, h) {
  const t = genreDe(g),
    [fond, encre] = couleurs(g, nom),
    titre = nom || t[0],
    redit = titre.toLowerCase().includes(t[0].toLowerCase().slice(0, 5)),
    cap = h * (redit || h < 0.42 ? 0.5 : 0.42),
    clair = parseInt(fond.slice(1, 3), 16) > 200;
  return {
    lueur: 1,
    cle: `ens${g}${titre}${l.toFixed(1)}${h.toFixed(2)}`,
    l,
    h,
    contour: 'rect',
    pxm: Math.min(120, 900 / l),
    dessine(k) {
      k.fillStyle = fond;
      k.fillRect(0, 0, l, h);
      const d = k.createLinearGradient(0, 0, 0, h);
      d.addColorStop(0, 'rgba(255,255,255,.13)');
      d.addColorStop(0.5, 'rgba(255,255,255,0)');
      d.addColorStop(1, 'rgba(0,0,0,.22)');
      k.fillStyle = d;
      k.fillRect(0, 0, l, h);
      k.strokeStyle = clair ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.35)';
      k.lineWidth = 0.014;
      k.strokeRect(0.05, 0.05, l - 0.1, h - 0.1);
      const seul = redit || large(titre, cap) > l * 0.97;
      k.save();
      k.translate(0.012, 0.012);
      ecrit(k, titre, l / 2, h / 2 + cap * (seul ? 0.5 : 0.22), cap, 'rgba(0,0,0,.35)', { al: 'center', maxi: l * 0.9 });
      k.restore();
      ecrit(k, titre, l / 2, h / 2 + cap * (seul ? 0.5 : 0.22), cap, encre, { al: 'center', maxi: l * 0.9 });
      if (!seul) ecrit(k, t[0].toUpperCase(), l / 2, h * 0.86, h * 0.17, encre, { al: 'center', maxi: l * 0.8 });
    },
  };
}
/** Plaque sobre des bâtiments publics : lettres sombres sur pierre claire. */
export function plaquePublique(nom, lib, l, h) {
  const t = (nom || lib).toUpperCase(),
    cap = h * 0.46;
  return {
    cle: 'pub' + t + l.toFixed(1),
    l,
    h,
    contour: 'rect',
    pxm: 110,
    dessine(k) {
      k.fillStyle = '#e4dac4';
      k.fillRect(0, 0, l, h);
      k.strokeStyle = '#a4977b';
      k.lineWidth = 0.02;
      k.strokeRect(0.03, 0.03, l - 0.06, h - 0.06);
      ecrit(k, t, l / 2, h / 2 + cap / 2, cap, '#2d3550', { al: 'center', maxi: l * 0.9 });
    },
  };
}
/** Enseigne en drapeau, perpendiculaire à la façade : même dessin des deux côtés. */
export function drapeau(texte, fond, encre) {
  const l = 0.75,
    h = 0.55;
  return {
    lueur: 1,
    cle: 'dra' + texte + fond,
    l,
    h,
    contour: 'rect',
    pxm: 170,
    dessine(k) {
      k.fillStyle = fond;
      k.fillRect(0, 0, l, h);
      k.strokeStyle = 'rgba(255,255,255,.7)';
      k.lineWidth = 0.012;
      k.strokeRect(0.03, 0.03, l - 0.06, h - 0.06);
      const M = texte.split(' ');
      M.length > 1 && texte.length > 9
        ? [M[0], M.slice(1).join(' ')].forEach((t, i) => ecrit(k, t, l / 2, 0.24 + i * 0.17, 0.1, encre, { al: 'center', maxi: l * 0.86 }))
        : ecrit(k, texte, l / 2, h / 2 + 0.055, 0.11, encre, { al: 'center', maxi: l * 0.86 });
    },
  };
}
/** Totem de station-service avec les noms des carburants (sans prix : on n'invente rien). */
export function totem(nom, fond, encre) {
  const l = 1.7,
    h = 4.2;
  return {
    lueur: 1,
    cle: 'tot' + nom,
    l,
    h,
    contour: 'rect',
    pxm: 90,
    dessine(k) {
      k.fillStyle = '#f2f3f2';
      k.fillRect(0, 0, l, h);
      k.fillStyle = fond;
      k.fillRect(0, 0, l, 1.25);
      ecrit(k, nom, l / 2, 0.74, 0.2, encre, { al: 'center', maxi: 1.5 });
      ['Gazole', 'SP95-E10', 'SP98', 'E85'].forEach((t, i) => {
        k.fillStyle = '#1b2329';
        k.fillRect(0.1, 1.42 + i * 0.66, 1.5, 0.54);
        ecrit(k, t, l / 2, 1.42 + i * 0.66 + 0.36, 0.17, '#f4c430', { al: 'center' });
      });
    },
  };
}


/** Affiches de trottoir : sorties et produits du pays, dessinés ici, sans marque. */
const AFFICHES = [
  ['Marché', 'samedi matin', '#f2b632', '#7a2b16', 'fruits'],
  ['Sardane', 'place de la Mairie', '#c8202c', '#fff3d2', 'soleil'],
  ['Le Canigou', 'à pied, à vélo', '#2f6f9e', '#ffffff', 'mont'],
  ['Plage propre', 'on ramasse tout', '#f4ead0', '#1f6f8f', 'vague'],
  ['Fête du livre', 'entrée libre', '#3b2e5a', '#ffd977', 'soleil'],
  ['Train Jaune', 'de Villefranche à la Cerdagne', '#ffd21f', '#a3141a', 'mont'],
];
export function affiche(n, l = 1.12, h = 1.66) {
  const [titre, sous, fond, encre, motif] = AFFICHES[n % AFFICHES.length];
  return {
    cle: 'aff' + (n % AFFICHES.length) + l,
    l,
    h,
    pxm: 200,
    lueur: 0.8,
    dessine(k) {
      k.fillStyle = fond;
      k.fillRect(0, 0, l, h);
      k.fillStyle = k.strokeStyle = encre;
      const c = l / 2,
        y = h * 0.62;
      k.save();
      k.beginPath();
      k.rect(l * 0.07, h * 0.3, l * 0.86, h * 0.5);
      k.clip();
      if (motif === 'mont') {
        for (const [a, b, t] of [
          [0.1, 0.5, 0.45],
          [0.28, 0.75, 1],
        ]) {
          k.globalAlpha = t;
          k.beginPath();
          k.moveTo(-0.1, h * 0.8);
          k.lineTo(l * (a + 0.28), h * (0.8 - b * 0.55));
          k.lineTo(l * (a + 0.4), h * (0.8 - b * 0.4));
          k.lineTo(l * (a + 0.5), h * (0.8 - b * 0.46));
          k.lineTo(l * (a + 1), h * 0.8);
          k.fill();
        }
      } else if (motif === 'vague') {
        k.lineWidth = 0.045;
        for (let i = 0; i < 5; i++) {
          k.beginPath();
          for (let x = 0; x <= l; x += 0.03) k.lineTo(x, h * (0.44 + i * 0.075) + 0.035 * Math.sin(x * 11 + i));
          k.stroke();
        }
      } else if (motif === 'soleil') {
        k.beginPath();
        k.arc(c, y, 0.17, 0, 7);
        k.fill();
        k.lineWidth = 0.035;
        for (let i = 0; i < 14; i++) {
          const a = (i * Math.PI) / 7;
          k.beginPath();
          k.moveTo(c + Math.cos(a) * 0.22, y + Math.sin(a) * 0.22);
          k.lineTo(c + Math.cos(a) * 0.36, y + Math.sin(a) * 0.36);
          k.stroke();
        }
      } else
        for (const [dx, dy, r, q] of [
          [-0.2, 0.05, 0.16, '#d2362a'],
          [0.13, 0.08, 0.15, '#e8842a'],
          [-0.02, -0.14, 0.15, '#6f9a35'],
          [0.3, -0.03, 0.11, '#7a2f55'],
        ]) {
          k.fillStyle = q;
          k.beginPath();
          k.arc(c + dx, y + dy, r, 0, 7);
          k.fill();
        }
      k.restore();
      k.fillStyle = encre;
      k.textAlign = 'center';
      ecritAjuste(k, titre, c, h * 0.2, 0.2, l * 0.86);
      ecritAjuste(k, sous, c, h * 0.91, 0.085, l * 0.86);
    },
  };
}
/** Texte centré, réduit s'il dépasse la largeur. */
function ecritAjuste(k, t, x, y, taille, large) {
  k.font = `700 ${taille}px Overpass, sans-serif`;
  const w = k.measureText(t).width;
  if (w > large) k.font = `700 ${(taille * large) / w}px Overpass, sans-serif`;
  k.fillText(t, x, y);
}
