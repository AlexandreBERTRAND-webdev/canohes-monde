// Catalogue des véhicules : identité (affichée par l'interface) et fiche physique. Unités : mètres, kilogrammes, kilowatts, m/s².
// Les puissances sont un peu généreuses : à puissance réelle, un enfant trouve la citadine molle.
const route = {
  masse: 1150, kW: 105, amax: 4.6, frein: 8.2, adh: 1.0, aireCx: 0.62, vmax: 205, vmaxAR: 22,
  empattement: 2.52, av: 1.18, voie: 1.50, long: 4.05, larg: 1.75, haut: 1.46, rayon: 0.31,
  braquage: 0.60, ay: 6.4, roulis: 0.0105, tangage: 0.0060, camera: [5.7, 1.95], oeil: [0.1, 1.17, 0.36],
};
const deux = { roulis: 0, tangage: 0.004, penche: true };

export const CATALOGUE = [
  { id: 'citadine', nom: 'Petite voiture', mode: 'voiture', icone: 'vehicules/citadine.webp', klaxon: 'auto', moteur: 'essence' },
  { id: 'berline', nom: 'Berline', mode: 'voiture', icone: 'vehicules/berline.webp', klaxon: 'auto', moteur: 'essence',
    masse: 1450, kW: 160, amax: 5.2, empattement: 2.80, av: 1.36, voie: 1.56, long: 4.58, larg: 1.80, haut: 1.43, rayon: 0.33, camera: [6.3, 2.0] },
  { id: 'police', nom: 'Voiture de police', mode: 'voiture', icone: 'vehicules/police.webp', klaxon: 'police', moteur: 'essence', gyro: true,
    masse: 1450, kW: 170, amax: 5.6, empattement: 2.72, av: 1.30, voie: 1.56, long: 4.42, larg: 1.80, haut: 1.50, rayon: 0.33, camera: [6.3, 2.05] },
  { id: 'camionnette', nom: 'Camionnette', mode: 'voiture', icone: 'vehicules/camionnette.webp', klaxon: 'auto', moteur: 'diesel',
    masse: 2100, kW: 125, amax: 3.6, frein: 7.4, aireCx: 1.5, vmax: 165, empattement: 3.30, av: 1.55, voie: 1.70, long: 5.30, larg: 1.98, haut: 2.45,
    rayon: 0.35, ay: 5.0, roulis: 0.016, camera: [7.8, 3.0], oeil: [1.05, 1.95, 0.46] },
  { id: 'pompiers', nom: 'Camion de pompiers', mode: 'voiture', icone: 'vehicules/pompiers.webp', klaxon: 'pompiers', moteur: 'diesel', gyro: true,
    masse: 12500, kW: 480, amax: 2.7, frein: 6.4, aireCx: 4.6, vmax: 135, vmaxAR: 15, empattement: 4.10, av: 1.95, voie: 1.95, long: 7.60, larg: 2.45, haut: 3.15,
    rayon: 0.50, braquage: 0.66, ay: 4.0, roulis: 0.017, camera: [10.8, 3.9], oeil: [2.75, 2.45, 0.55] },
  { id: 'bus', nom: 'Bus à 1 euro', mode: 'voiture', icone: 'vehicules/bus.webp', klaxon: 'bus', moteur: 'diesel',
    masse: 13000, kW: 420, amax: 2.3, frein: 5.8, aireCx: 5.0, vmax: 125, vmaxAR: 12, empattement: 5.90, av: 3.10, voie: 2.05, long: 11.80, larg: 2.50, haut: 3.20,
    rayon: 0.49, braquage: 0.76, ay: 3.6, roulis: 0.016, camera: [14.5, 4.2], oeil: [5.05, 2.2, 0.62] },
  { id: 'tracteur', nom: 'Tracteur', mode: 'voiture', icone: 'vehicules/tracteur.webp', klaxon: 'bus', moteur: 'tracteur', toutTerrain: true,
    masse: 4200, kW: 130, amax: 2.4, frein: 5.0, aireCx: 3.4, vmax: 60, vmaxAR: 14, empattement: 2.35, av: 1.30, voie: 1.62, long: 4.10, larg: 2.10, haut: 2.75,
    rayon: 0.80, rayonAV: 0.52, braquage: 0.80, ay: 4.2, roulis: 0.008, camera: [7.2, 3.2], oeil: [-0.35, 2.15, 0] },
  { id: 'moto', nom: 'Moto', mode: 'voiture', icone: 'vehicules/moto.webp', klaxon: 'moto', moteur: 'moto', ...deux,
    masse: 290, kW: 62, amax: 6.2, frein: 8.4, aireCx: 0.55, empattement: 1.45, av: 0.72, voie: 0.50, long: 2.15, larg: 0.80, haut: 1.62, rayon: 0.31,
    braquage: 0.60, ay: 6.8, camera: [4.4, 1.85], oeil: [0.05, 1.58, 0] },
  { id: 'velo', nom: 'Vélo', mode: 'voiture', icone: 'vehicules/velo.webp', klaxon: 'velo', moteur: 'velo', toutTerrain: true, ...deux,
    masse: 80, kW: 1.1, amax: 2.2, frein: 5.0, aireCx: 0.5, vmax: 45, vmaxAR: 5, empattement: 1.05, av: 0.52, voie: 0.40, long: 1.75, larg: 0.60, haut: 1.65, rayon: 0.34,
    braquage: 0.70, ay: 5.0, camera: [4.0, 1.8], oeil: [0.1, 1.55, 0] },

  { id: 'avion', nom: 'Petit avion', mode: 'avion', icone: 'vehicules/avion.webp', vol: { type: 'avion', vmin: 25, croisiere: 58, vmax: 167, inclinaison: 0.96, helices: 1, envergure: 8.8, sol: 1.32 }, camera: [13, 3.6] },
  { id: 'canadair', nom: 'Canadair', mode: 'avion', icone: 'vehicules/canadair.webp', vol: { type: 'avion', vmin: 28, croisiere: 64, vmax: 125, inclinaison: 0.80, helices: 2, envergure: 28.6, ecope: true, sol: 2.25 }, camera: [30, 8] },
  { id: 'helico', nom: 'Hélicoptère Dragon 66', mode: 'avion', icone: 'vehicules/helico.webp', vol: { type: 'helico', vmin: 0, croisiere: 45, vmax: 75, inclinaison: 0.60, helices: 1, envergure: 11, sol: 0.0 }, camera: [15, 4] },
].map(f => (f.mode === 'voiture' ? { ...route, ...f } : f));

export const fiche = id => CATALOGUE.find(f => f.id === id);

// Nature du sol sous les roues (numéros du contrat) : adhérence, vitesse confortable en m/s, secousses (0 lisse .. 1 cahoteux).
const S = (adh, v, rude, nom) => ({ adh, v, rude, nom });
export const SURFACES = {
  route: S(1, 99, 0, 'route'), chemin: S(0.78, 19, 0.35, 'chemin'), eau: S(0.5, 3, 0, 'eau'),
  0: S(0.72, 15, 0.45, 'herbe'), 1: S(0.66, 11, 0.8, 'garrigue'), 2: S(0.6, 11, 0.8, 'terre'), 3: S(0.62, 9, 0.7, 'vigne'), 4: S(0.66, 11, 0.6, 'verger'),
  5: S(0.62, 9, 0.7, 'sous-bois'), 6: S(0.62, 9, 0.7, 'sous-bois'), 7: S(0.7, 8, 0.9, 'roche'), 8: S(0.52, 10, 0.3, 'sable'), 9: S(0.85, 19, 0.15, 'cour'),
  10: S(0.98, 30, 0, 'bitume'), 11: S(0.68, 13, 0.5, 'herbe'), 12: S(0.7, 14, 0.45, 'herbe'), 13: S(0.5, 3, 0, 'eau'), 14: S(0.74, 17, 0.2, 'herbe'),
  15: S(0.7, 11, 0.4, 'herbe'), 16: S(0.75, 17, 0.25, 'terre'), 17: S(0.6, 8, 0.9, 'ballast'),
};
