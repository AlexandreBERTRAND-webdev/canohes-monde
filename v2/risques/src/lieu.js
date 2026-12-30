// Le lieu du scénario : une commune (toujours), une sélection dedans (quartier dessiné ou établissement, facultative). Une seule source : titre, étiquette, bilan et carte lisent L.
import { D, charge, communeEn, dedans, boite } from '../../jeu/src/interface/donnees.js';
import { B } from './bus.js';

/** selection : { type: 'quartier' | 'etablissement', nom, genre, x, y, poly: Float64Array [x0, y0, x1, y1...] } ; trace : quartier en cours de dessin [[x, y], ...] ou null ; adresse : { nom, x, y } */
export const L = { commune: null, selection: null, trace: null, adresse: null, pret: false, erreur: '' };
globalThis.__L = L;
const dit = () => B.emet('lieu', L);
let etabs = [], rangs = new Map();

/** Communes et établissements : deux petits fichiers, lus avant le monde 3D. */
let lecture = null;
export const lis = () => (lecture ||= (async () => {
  try {
    const [, ix] = await Promise.all([D.communes.length ? 0 : charge({}), fetch('risques/donnees/index.json').then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })]);
    if (!D.communes.length) throw new Error('communes absentes');
    rangs = new Map(ix.communes.map((c, i) => [c[1], i]));
    etabs = ix.etablissements.map(([type, nom, x, y, c]) => ({ type, nom, x, y, insee: ix.communes[c]?.[1] }));
    L.pret = true; L.erreur = '';
  } catch (e) { console.warn('communes', e.message); lecture = null; L.erreur = 'La liste des communes n’a pas pu être lue. Vérifiez la connexion, puis réessayez.'; }
  dit();
})());
export const communes = () => D.communes;
export const parInsee = i => D.communes.find(c => c.i === i) || null;
/** Les lieux-dits d'un genre (« Plage », « Quartier »...) : [{ nom, x, y, commune }]. Sans eux, une liste vide : ils ne sont qu'un plus. */
let lieuxDits = null;
export const noms = async genre => { const d = await (lieuxDits ||= fetch('donnees/noms.json').then(r => (r.ok ? r.json() : Promise.reject(new Error('noms')))).catch(() => { lieuxDits = null; return { noms: [], genres: [], communes: [] }; })), g = d.genres.indexOf(genre); return d.noms.filter(n => n[4] === g).map(n => ({ nom: n[0], x: n[1], y: n[2], commune: d.communes[n[3]] })); };
/** Numéro de la commune dans les données de calcul (colonne « commune » des bâtiments). */
export const rangDe = c => rangs.get(c?.i) ?? -1;
/** Le nom d'une commune d'après ce numéro. */
export const nomDuRang = n => { for (const [i, r] of rangs) if (r === n) return parInsee(i)?.n || ''; return ''; };
export const etablissements = c => etabs.filter(e => !c || e.insee === c.i);
export const boiteDe = c => { const b = c.boites; return [Math.min(...b.map(q => q[0])), Math.min(...b.map(q => q[1])), Math.max(...b.map(q => q[2])), Math.max(...b.map(q => q[3]))]; };

export function choisisCommune(c, { adresse = null } = {}) {
  if (!c) return;
  const autre = c !== L.commune;
  L.commune = c; L.adresse = adresse;
  if (autre) { L.selection = null; L.trace = null; }
  dit(); if (autre) B.emet('commune', c);
}
/** La commune d'un point, et le point en repère. Rend faux hors du département. */
export function choisisPoint(p) { const c = communeEn(p.x, p.y); if (!c) return false; choisisCommune(c, { adresse: p.nom ? p : null }); return true; }

// ── sélection ──
const RAYON = { camping: 200, defaut: 150 };
export const rayonDe = type => RAYON[type] || RAYON.defaut;
export function choisisEtablissement(e) {
  const r = rayonDe(e.type), poly = new Float64Array(64);
  for (let i = 0; i < 32; i++) { poly[2 * i] = e.x + r * Math.cos((i * Math.PI) / 16); poly[2 * i + 1] = e.y + r * Math.sin((i * Math.PI) / 16); }
  L.trace = null; L.selection = { type: 'etablissement', nom: e.nom, genre: e.type, x: e.x, y: e.y, rayon: r, poly }; dit();
}
export const commenceTrace = () => { L.trace = []; dit(); };
export const ajoutePoint = p => { L.trace?.push([p.x, p.y]); dit(); };
export const retirePoint = () => { L.trace?.pop(); dit(); };
export const annuleTrace = () => { L.trace = null; dit(); };
export function finisTrace() {
  if (!(L.trace?.length > 2)) return;
  const poly = Float64Array.from(L.trace.flat()), n = L.trace.length;
  L.selection = { type: 'quartier', nom: 'Quartier dessiné', x: L.trace.reduce((s, p) => s + p[0], 0) / n, y: L.trace.reduce((s, p) => s + p[1], 0) / n, poly }; L.trace = null; dit();
}
/** Remet la sélection d'un scénario enregistré. */
export function reprendSelection(s) { if (!s) oublieSelection(); else if (s.type === 'etablissement') choisisEtablissement({ nom: s.nom, type: s.genre, x: s.x, y: s.y }); else { L.trace = null; L.selection = { type: 'quartier', nom: s.nom, x: s.x, y: s.y, poly: Float64Array.from(s.poly) }; dit(); } }
export const nomme = nom => { if (L.selection) { L.selection.nom = nom.trim() || 'Quartier dessiné'; dit(); } };
export const oublieSelection = () => { L.selection = null; L.trace = null; dit(); };
/** Le nom à écrire en tête d'un bilan : le même partout. */
export const nomDuLieu = () => (L.selection ? `${L.selection.nom}, ${L.commune.n}` : L.commune?.n || '');
/** (x, y) est-il dans la sélection, sinon dans la commune ? */
export function dansLeLieu(x, y) {
  if (L.selection) return dedans(x, y, L.selection.poly);
  const c = L.commune; if (!c) return false;
  for (let k = 0; k < c.contours.length; k++) { const b = c.boites[k]; if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && dedans(x, y, c.contours[k])) return true; }
  return false;
}
export const boiteDuLieu = () => (L.selection ? boite(L.selection.poly) : boiteDe(L.commune));
