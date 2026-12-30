// La végétation d'un point, dite avec des mots de tous les jours, et le nom officiel à côté. Aucune dépendance à l'écran : ce fichier se teste avec node (essais/test_incendie.mjs).
import { combustible } from './calcul/combustibles.js';
import { PRES } from './calcul/scenario_feu.js';

/** Codes de la BD Forêt V2 présents dans le département (donnees/index.json, « vegetation »). */
export const MOTS = {
  FF0: 'forêt sans arbres debout, coupe ou clairière', 'FF1-00': 'bois de feuillus', 'FF1-00-00': 'bois de feuillus mélangés', 'FF1-09-09': 'hêtres', 'FF1-10-10': 'châtaigniers', 'FF1-14-14': 'robiniers (faux acacias)', 'FF1-49-49': 'bois de feuillus',
  'FF1G01-01': 'chênes à feuilles caduques', 'FF1G06-06': 'chênes verts ou chênes-lièges', 'FF2-00': 'bois de conifères', 'FF2-00-00': 'conifères mélangés', 'FF2-51-51': 'pins maritimes', 'FF2-52-52': 'pins sylvestres', 'FF2-57-57': 'pins d’Alep', 'FF2-63-63': 'mélèzes', 'FF2-64-64': 'douglas',
  'FF2-80-80': 'pins mélangés', 'FF2-81-81': 'pins', 'FF2-90-90': 'conifères mélangés', 'FF2-91-91': 'bois de conifères', 'FF2G53-53': 'pins laricios ou pins noirs', 'FF2G58-58': 'pins à crochets', 'FF2G61-61': 'sapins ou épicéas', FF31: 'feuillus mêlés de conifères', FF32: 'conifères mêlés de feuillus',
  FO0: 'bois clair sans arbres debout', FO1: 'feuillus clairsemés', FO2: 'conifères clairsemés', FO3: 'feuillus et conifères clairsemés', FP: 'peupliers', LA4: 'garrigue, maquis ou lande', LA6: 'pelouse ou prairie naturelle',
};
/** Hors forêt : occupation du sol, rangs de prepare/sol.py. */
const SOLS = ['sol non renseigné', 'sol bâti ou goudronné', 'sol nu ou rocher', 'eau', 'arbres hors forêt', 'arbustes ou friche', 'herbe agricole', 'herbe', 'vigne', 'verger'];
/** g : code d'une case de la grille. Rend { texte, source }. */
export function vegetationDe(index, g) {
  if (g >= 100) return { texte: SOLS[g - 100], source: g >= 108 ? 'IGN, BD TOPO' : 'IGN, occupation du sol 2024' };
  if (!g) return { texte: SOLS[0], source: 'IGN' };
  const [code, nom] = index.vegetation[g]; return { texte: MOTS[code], source: `IGN, BD Forêt V2, photos de 2015 : « ${nom.replace(/\u0092/g, '’').trim()} »` };
}
const brule = (D, index, k) => { if (D.mer[k] || D.bati[k] > 45) return false; const g = D.veg[k], c = g >= 100 ? combustible(null, D.z[k], g - 100) : g ? combustible(index.vegetation[g][0], D.z[k]) : null; return !!c && !!(c.principal || c.severe); };
/** Ce qu'il y a au point, et si le feu peut y prendre : ici (la case même), pres (une case voisine) ou null. */
export async function decrit(carte, x, y) {
  const r = PRES * carte.index.pas, D = await carte.domaine(x - r, y - r, x + r, y + r, { couches: ['veg', 'bati', 'mer'], batiments: false }), i = Math.floor((x - D.x0) / D.dx), j = Math.floor((y - D.y0) / D.dx), k = j * D.nx + i;
  if (brule(D, carte.index, k)) return { ...vegetationDe(carte.index, D.veg[k]), feu: 'ici' };
  let feu = null; for (let q = 0; q < D.nx * D.ny && !feu; q++) if (brule(D, carte.index, q)) feu = 'pres';
  return { ...(D.mer[k] ? { texte: 'eau', source: 'IGN' } : vegetationDe(carte.index, D.veg[k])), feu };
}
