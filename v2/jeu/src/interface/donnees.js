// Données communes de l'interface : destinations, communes, fond de carte, maison du joueur. Calculées par v2/departement/lieux.py.
import { memoire, cleRecherche } from './dom.js';

export const D = { lieux: [], communes: [], carte: null, faits: [], parInsee: new Map() };

const json = url =>
  fetch(url)
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null);
const CANOHES = {
  id: 'canohes',
  nom: 'Mairie de Canohès',
  x: 686223,
  y: 6172821,
  cap: 0,
  cx: 686223,
  cy: 6172821,
  type: 'villes',
  icone: 'mairie',
  enfant: 'Canohès, c’est la maison !',
  texte: 'La mairie de Canohès, point de départ du voyage.',
};

/** Déplie un anneau écrit en écarts : [x0, y0, dx, dy, ...] → Float64Array de points absolus. */
export function deplie(a) {
  const p = new Float64Array(a.length);
  let x = 0,
    y = 0;
  for (let i = 0; i < a.length; i += 2) {
    x += a[i];
    y += a[i + 1];
    p[i] = x;
    p[i + 1] = y;
  }
  return p;
}
export function boite(p) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    x0 = Math.min(x0, p[i]);
    x1 = Math.max(x1, p[i]);
    y0 = Math.min(y0, p[i + 1]);
    y1 = Math.max(y1, p[i + 1]);
  }
  return [x0, y0, x1, y1];
}
export function dedans(x, y, p) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
  return c;
}

export async function charge(J) {
  const [lieux, communes, carte] = await Promise.all([json('donnees/lieux.json'), json('donnees/communes.json'), json('donnees/carte.json')]);
  D.lieux = lieux?.length ? lieux : [CANOHES];
  D.communes = (communes || [])
    .map(c => ({ ...c, nom: c.n, cle: cleRecherche(c.n), contours: c.c.map(deplie) }))
    .map(c => ({ ...c, boites: c.contours.map(boite) }));
  D.parInsee = new Map(D.communes.map(c => [c.i, c]));
  if (carte)
    D.carte = {
      boite: carte.boite,
      contour: carte.contour.map(deplie),
      routes: carte.routes.map(([k, l]) => {
        const p = deplie(l);
        return { k, p, b: boite(p) };
      }),
      eaux: carte.eaux.map(deplie),
    };
  J.lieux = D.lieux;
  json('monuments66.json').then(async m => {
    D.faits = m || (await json('donnees/monuments66.json')) || [];
  });
}

/** Commune (objet) à cet endroit, ou null. Marche partout, même loin des blocs chargés. */
export function communeEn(x, y) {
  for (const c of D.communes)
    for (let k = 0; k < c.contours.length; k++) {
      const b = c.boites[k];
      if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && dedans(x, y, c.contours[k])) return c;
    }
  return null;
}

// ── destinations ──
export const lieuParId = id => D.lieux.find(l => l.id === id);
const PAYSAGES = {
  mer: ['parasol', 'cabanon', 'voiliers'],
  haut: ['village-montagne', 'sapins-neige', 'ski'],
  collines: ['village-perche', 'abbaye', 'village-montagne'],
  plaine: ['village', 'raisin', 'chateau-conte'],
};
/** Vignette d'une commune : celle d'un lieu connu qui s'y trouve, sinon un paysage de sa région (mer, montagne, collines, plaine). */
function scene(c) {
  const l = D.lieux.find(q => q.insee === c.i);
  if (l) return l.icone;
  const liste = PAYSAGES[c.x > 703000 ? 'mer' : c.x < 640000 ? 'haut' : c.x < 676000 ? 'collines' : 'plaine'];
  return liste[+c.i % (c.x > 676000 && c.x <= 703000 ? 2 : liste.length)];
}
export function versCommune(c) {
  return {
    id: 'c' + c.i,
    nom: c.n,
    x: c.x,
    y: c.y,
    dep: c.dep,
    cap: c.dep ? c.dep[2] : undefined,
    cx: c.x,
    cy: c.y,
    icone: scene(c),
    enfant: `${c.n}. On y va ?`,
    texte: `Commune de ${c.h?.toLocaleString('fr-FR') || '?'} habitants.`,
  };
}
/** Maison du joueur : gardée dans l'appareil seulement ; la mairie de Canohès tant qu'il n'a rien choisi. */
export function maison() {
  const gardee = memoire.lis('maison'),
    m = Number.isFinite(gardee?.x) && Number.isFinite(gardee?.y) ? { ...gardee, cap: Number.isFinite(gardee.cap) ? gardee.cap : 0 } : null,
    base = lieuParId('canohes') || CANOHES;
  if (!m)
    return {
      ...base,
      id: 'maison',
      nom: 'Ma maison',
      enfant: 'On rentre à la maison ?',
      texte: 'Pour l’instant, ta maison est à la mairie de Canohès. Tu peux la mettre où tu veux.',
    };
  return {
    id: 'maison',
    nom: 'Ma maison',
    icone: 'maisonnette',
    x: m.x,
    y: m.y,
    cap: m.cap,
    dep: [m.x, m.y, m.cap],
    cx: m.x,
    cy: m.y,
    enfant: 'On rentre à la maison ?',
    texte: m.ou ? 'Ta maison est à ' + m.ou + '.' : 'L’endroit que tu as choisi.',
  };
}
export function metsMaison(J) {
  const S = J.joueur,
    c = communeEn(S.x, S.y);
  memoire.ecris('maison', { x: Math.round(S.x * 10) / 10, y: Math.round(S.y * 10) / 10, cap: Math.round(S.cap * 1000) / 1000, ou: c ? c.n : '' });
  return maison();
}
