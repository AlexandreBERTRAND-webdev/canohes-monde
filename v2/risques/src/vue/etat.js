// Le contour de la carte officielle de l'État (TRI), posé sur le terrain par-dessus l'eau du calcul. Il se montre à la demande.
import * as coupures from './coupures.js';

export const COULEUR = '#ffb000';
let contour = null, montre = false;
const trace = J => coupures.trait(J, 'etat', montre && contour?.length ? contour.map(l => { const p = new Float32Array(l.length); for (let i = 0; i < l.length; i += 2) { p[i] = l[i] - l[0]; p[i + 1] = l[i + 1] - l[1]; } return { x: l[0], y: l[1], p }; }) : null, COULEUR);
/** c : les lignes du lieu montré (contour.js), ou null. */
export function pose(J, c) { contour = c || null; if (J) trace(J); }
export function visible(J, oui) { montre = oui; trace(J); }
export const estVisible = () => montre;
export const dessine = () => montre && !!contour?.length;
