// Les trois allures du mode automatique, demandées par alex le 23/12/2026 : Tortue (vitesse autorisée), Lièvre (pointes à 200 km/h), Fusée (300 km/h et plus sur
// route dégagée). Un toucher passe à la suivante. Sans rendu : utilisable dans Node.
export const ALLURES = ['tortue', 'lievre', 'fusee'];
export const NOMS = { tortue: 'Tortue', lievre: 'Lièvre', fusee: 'Fusée' };

/** « fusee », vrai, faux ou rien : toujours l'une des trois. Vrai (ancien « rapide ») veut dire Lièvre. */
export const allureDe = a => (ALLURES.includes(a) ? a : a === true || a === '1' || a === 'rapide' ? 'lievre' : 'tortue');
export const suivante = a => ALLURES[(ALLURES.indexOf(allureDe(a)) + 1) % ALLURES.length];

// Ce qui fait une allure rapide, en voiture. Vitesses en m/s, accélérations en m/s².
// facteur : fois la vitesse autorisée ; village, rond : fois la vitesse autorisée dans les rues et les ronds-points ; etroite : part gardée sur une route où l'on ne
// se croise pas ; lateral : accélération de côté dans un virage ; image : rotation de la caméra haute, en rad/s ; caisse : rotation de la voiture, en rad/s ;
// elan, frein : ce que prévoit le fil ; acc, coup, secousse : ce que le pilote s'autorise.
export const LIEVRE = {
  vmax: 57, // 205 km/h : le compteur affiche bien 200 une fois lancé
  facteur: 4.2,
  village: 1.6,
  rond: 1.5,
  etroite: 0.62,
  lateral: 14,
  image: 0.5,
  caisse: 1.2,
  elan: 11,
  frein: 8,
  acc: 13,
  coup: 13,
  secousse: 30,
};
export const FUSEE = {
  vmax: 140, // 504 km/h ; 115 m/s sur tablette, voir pilote_voiture.js
  facteur: 6,
  village: 2.8,
  rond: 2.1,
  etroite: 0.62,
  lateral: 38,
  image: 0.65,
  caisse: 1.7,
  elan: 27,
  frein: 16,
  acc: 28,
  coup: 22,
  secousse: 56,
};
