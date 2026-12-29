// Scénario de séisme : intensité, puis dommages au bâti courant, en statistiques de quartier. Jamais de résultat par bâtiment, jamais de victimes (etude/seisme-bati.md, parties 1 et 4.3).
import { BAT } from './grille.js';

/** Intensité EMS-98 : Baumont et al. (2018), modèle codé dans OpenQuake [2.2.1.0]. Écart-type total 0,437 : à montrer. */
export const SIGMA = 0.437;
export const intensite = (mw, km) => 2.4 + 1.301 * mw - 2.544 * Math.log10(km) - 0.00514 * km;

export const SEISMES = {
  1428: { nom: 'Comme en 1428 (Camprodon)', x: 643974, y: 6130783, prof: 10, mw: 6.5, note: 'Magnitude estimée entre 6,0 et 6,5 selon les auteurs. Le calcul est plus faible que les dommages rapportés tout près de l’épicentre.' },
  1996: { nom: 'Comme en 1996 (Saint-Paul-de-Fenouillet)', x: 664471, y: 6181626, prof: 10, mw: 5.0, note: 'Magnitude 5,0 à 5,2. Intensité observée VI, calculée 6,3.' },
};

/* Indices de vulnérabilité de RISK-UE repris par le BRGM (RP-69806-FR) : [bas, central, haut]. Le bâti de plaine du Roussillon (cayrou, galets, terre) n'a pas d'indice publié : valeurs de la maison en pierre de SISPYR. */
const PIERRE = [0.65, 0.74, 0.873],
  MAC = [0.527, 0.704, 0.83],
  MACB = [0.49, 0.616, 0.793],
  CHAINE = [0.33, 0.451, 0.633],
  BETON = [0.302, 0.522, 0.7],
  VOILE = [0.2, 0.386, 0.6],
  BOIS = [0.207, 0.447, 0.64];
/** époque : 0 inconnue, 1 avant 1919, 2 avant 1946, 3 avant 1971, 4 avant 1991, 5 avant 2012, 6 après ; mur : 1 pierre, 2 meulière, 3 béton, 4 brique, 5 aggloméré, 6 bois */
export function vulnerabilite(epoque, mur, etages, defaut = 0) {
  const e = epoque || defaut;
  let v = mur === 6 ? BOIS : e === 1 ? PIERRE : e === 2 ? (mur === 3 ? MACB : MAC) : e === 3 ? (etages >= 4 ? BETON : MACB) : e === 4 ? (etages >= 4 ? BETON : CHAINE) : e >= 5 ? (etages >= 4 ? VOILE : CHAINE) : mur === 1 ? PIERRE : MACB;
  const m = v === BOIS || v === BETON || v === VOILE ? 0 : etages <= 2 ? -0.02 : etages <= 5 ? 0.02 : 0.06;
  return [v[0] + m, v[1] + m, v[2] + m];
}
/** Degré moyen de dommage, 0 à 5. forme a : Giovinazzi et Lagomarsino 2004 et BRGM 2020 ; b : RISK-UE et ISARD ; c : version de 2007. */
export function degre(I, V, forme = 'a') {
  if (forme === 'c') return Math.min(5, Math.max(0, (2.5 + 3 * Math.tanh((I + 6.25 * V - 12.7) / 3)) * (I <= 7 ? Math.exp((V / 2) * (I - 7)) : 1)));
  return 2.5 * (1 + Math.tanh((I + 6.25 * V - 13.1) / (forme === 'b' ? 3 : 2.3)));
}
const CB = [1, 5, 10, 10, 5, 1];
export const repartition = m => CB.map((c, k) => c * (m / 5) ** k * (1 - m / 5) ** (5 - k));
/** Logements inutilisables : D4 + D5 + la moitié de D3 (règle du projet ISARD). */
export const inutilisables = m => { const p = repartition(m); return p[4] + p[5] + 0.5 * p[3]; };

/**
 * D : domaine avec bâtiments ; S : { x, y, prof (km), mw }. Rend par quartier de 200 m la part de logements inutilisables, et les totaux par commune en fourchette.
 */
export function seisme(D, S) {
  const N = D.nx * D.ny, q = Math.round(200 / D.dx), nq = Math.ceil(D.nx / q), I = new Float32Array(N), arrivee = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const x = D.x0 + ((k % D.nx) + 0.5) * D.dx, y = D.y0 + (((k / D.nx) | 0) + 0.5) * D.dx, r = Math.hypot(Math.hypot(x - S.x, y - S.y) / 1000, S.prof);
    I[k] = intensite(S.mw, r);
    arrivee[k] = r / 3.4; // ondes S dans la croûte, km/s
  }
  // époque dominante de la commune pour les bâtiments sans date
  const B = D.bat, compte = new Map();
  for (let b = 0; b < B.length; b += BAT.n) if (B[b + BAT.epoque]) { const c = B[b + BAT.commune]; if (!compte.has(c)) compte.set(c, new Float64Array(7)); compte.get(c)[B[b + BAT.epoque]] += B[b + BAT.log] || 0.2; }
  const defaut = new Map([...compte].map(([c, t]) => [c, t.indexOf(Math.max(...t))]));
  const Q = new Map(), C = new Map();
  for (let b = 0; b < B.length; b += BAT.n) {
    const log = B[b + BAT.log];
    if (!log) continue;
    const k = B[b + BAT.k], c = B[b + BAT.commune], v = vulnerabilite(B[b + BAT.epoque], B[b + BAT.mur], B[b + BAT.etages] || 1, defaut.get(c) || 0), i = I[k],
      bas = inutilisables(degre(i - SIGMA, v[1])), mil = inutilisables(degre(i, v[1])), haut = inutilisables(degre(i + SIGMA, v[1], 'c')),
      kq = (((k / D.nx) | 0) / q | 0) * nq + (((k % D.nx) / q) | 0);
    let s = Q.get(kq); if (!s) Q.set(kq, (s = { n: 0, log: 0, mil: 0, deg: 0 }));
    s.n++; s.log += log; s.mil += log * mil; s.deg += log * degre(i, v[1]);
    let t = C.get(c); if (!t) C.set(c, (t = { bat: 0, log: 0, pop: 0, bas: 0, mil: 0, haut: 0, popBas: 0, popHaut: 0, I: 0, ancien: 0 }));
    const p = B[b + BAT.pop];
    t.bat++; t.log += log; t.pop += p; t.bas += log * bas; t.mil += log * mil; t.haut += log * haut; t.popBas += p * bas; t.popHaut += p * haut; t.I += log * i;
    if ((B[b + BAT.epoque] || defaut.get(c)) <= 2) t.ancien += log;
  }
  for (const t of C.values()) t.I /= t.log;
  // classes de quartier : 1 moins de 1 %, 2 : 1 à 3 %, 3 : 3 à 10 %, 4 : 10 à 25 %, 5 : plus ; sous dix bâtiments, rien
  const classe = new Uint8Array(N);
  for (let k = 0; k < N; k++) { const s = Q.get((((k / D.nx) | 0) / q | 0) * nq + (((k % D.nx) / q) | 0)); if (!s || s.n < 10) continue; const p = s.mil / s.log; classe[k] = p < 0.01 ? 1 : p < 0.03 ? 2 : p < 0.1 ? 3 : p < 0.25 ? 4 : 5; }
  return { I, arrivee, classe, communes: C };
}
