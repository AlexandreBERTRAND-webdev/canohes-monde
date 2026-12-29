// De la carte de végétation de l'IGN (BD Forêt v2) au combustible. Deux jeux par peuplement : « principal » et « sévère », pour montrer la fourchette. Table et raisons : etude/incendie-modele.md, partie 3.12.
import { sousCouvert } from './feu.js';
const A = (principal, severe, couvert = null, cime = null) => ({ principal, severe, couvert, cime });
// cime : base des houppiers (m), densité (kg/m³), charge fine (kg/m²)
const ALEP = { base: 3, densite: 0.15, charge: 0.9 },
  PIN = { base: 4, densite: 0.12, charge: 0.9 },
  SAPIN = { base: 2, densite: 0.2, charge: 1.4 };
const TABLE = {
  FF0: A('GS2', 'VMMb'), FO0: A('GS2', 'VMMb'),
  'FF1G06-06': A('MESC', 'MESC', [0.7, 7]),
  'FF1-09-09': A('TL2', 'FFOL', [0.9, 18]), FP: A('TL2', 'FFOL', [0.6, 18]),
  'FF2-57-57': A('MPIN', 'MPIN', [0.6, 9], ALEP), 'FF2-51-51': A('MPIN', 'MPIN', [0.6, 12], ALEP),
  'FF2G53-53': A('FPIN', 'MPIN', [0.75, 15], PIN), 'FF2-80-80': A('FPIN', 'MPIN', [0.7, 14], PIN), 'FF2-81-81': A('FPIN', 'MPIN', [0.7, 14], PIN), FF32: A('FPIN', 'MPIN', [0.75, 14], PIN),
  'FF2-52-52': A('TL3', 'MPIN', [0.7, 13], PIN), 'FF2G58-58': A('TL3', 'TU1', [0.6, 12], PIN), 'FF2-63-63': A('TU1', 'GS1', [0.6, 16]),
  LA6: A('GR2', 'VHa'),
};
const SAPINS = A('TL3', 'FRAC', [0.85, 18], SAPIN),
  FEUILLUS = A('FFOL', 'MCAD', [0.8, 11]);
/** code BD Forêt, altitude (m), couverture de repli (rang de prepare/sol.py) → combustible, ou null si rien ne brûle. */
export function combustible(code, z, couv) {
  if (!code) return [null, null, null, null, FEUILLUS, A('GS2', 'VMMb'), A('GS2', 'VHa'), A('GR1', 'GR2'), A(null, 'GR1'), A('GR1', 'GS2')][couv] || null;
  if (code === 'LA4') return z > 1500 ? A('GS2', 'VMH') : A('VMMb', 'SH5');
  if (code === 'FO2') return z < 800 ? A('VMH', 'VMMb', null, ALEP) : A('TU1', 'GS1', [0.3, 10], PIN);
  if (code[0] === 'F' && code[1] === 'O' && code !== 'FO0') return z < 800 ? A('QsOL', 'VMH') : A('TU1', 'GS1');
  return TABLE[code] || (code.startsWith('FF2') ? SAPINS : FEUILLUS);
}
export const vent = c => (c.couvert ? sousCouvert(...c.couvert) : 0);

/** Météo du feu : humidités (%) de l'été ordinaire, de l'été sec (premier décile d'août) et de l'extrême observé, d'après les mesures du Réseau hydrique (etude/incendie-donnees.md, 3.5). */
export const SECHERESSES = {
  ordinaire: { nom: 'Été ordinaire', mort1: 7, mort10: 8, mort100: 9, herbe: 60, bois: 78, cime: 100 },
  sec: { nom: 'Été très sec', mort1: 4, mort10: 5, mort100: 6, herbe: 30, bois: 60, cime: 90 },
  extreme: { nom: 'Sécheresse extrême', mort1: 3, mort10: 4, mort100: 5, herbe: 30, bois: 45, cime: 80 },
  hiver: { nom: 'Printemps sec', mort1: 7, mort10: 9, mort100: 12, herbe: 60, bois: 75, cime: 100 },
};
