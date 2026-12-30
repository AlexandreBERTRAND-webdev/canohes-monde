// Les couches de repères : chacune s'allume seule, avec sa source et sa date. Les centres de secours sont les 41 du SDIS (donnees/secours.json) ; « zones » est dessinée par vue/secours.js.
const BDTOPO = 'IGN, BD TOPO, lue le 29/12/2026';
export const COUCHES = [
  { id: 'ecoles', nom: 'Écoles, collèges, lycées', lettre: 'E', couleur: '#7a3e9d', types: ['ecole', 'college', 'lycee', 'universite'], source: BDTOPO },
  { id: 'sante', nom: 'Santé, maisons de retraite', lettre: 'H', couleur: '#b3151f', types: ['hopital', 'retraite', 'handicap'], source: BDTOPO },
  { id: 'campings', nom: 'Campings et hébergements', lettre: 'C', couleur: '#2f6b3a', types: ['camping', 'hebergement', 'voyageurs'], source: BDTOPO },
  { id: 'mairies', nom: 'Mairies', lettre: 'M', couleur: '#1f4e79', types: ['mairie'], source: BDTOPO },
  { id: 'salles', nom: 'Salles et complexes couverts', lettre: 'S', couleur: '#8a5a00', types: ['salle'], source: BDTOPO + '. Accueil possible, à confirmer par la mairie' },
  { id: 'pompiers', nom: 'Casernes', lettre: 'P', couleur: '#c2410c', source: 'SDIS 66, 41 centres, liste lue le 30/12/2026. Position : IGN' },
  { id: 'zones', nom: 'Zones à 10, 15 et 20 min', surface: true, couleur: '#2f7f8f', source: 'Calcul de l’outil, routes IGN, 30/12/2026. Route seule, estimé à 20 % près' },
  { id: 'routes', nom: 'Routes principales', couleur: '#5b3a8c', source: 'IGN, réseau préparé le 23/12/2026' },
  { id: 'noms', nom: 'Noms des quartiers', couleur: '#1b2733', source: BDTOPO },
];
