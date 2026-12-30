// Le bilan du lieu choisi : la commune seule, ou la sélection seule. Le travailleur compte tout le rectangle calculé, communes voisines comprises ; ici on recompte avec les mêmes fonctions, sur les seuls bâtiments du lieu.
// Hors de src/calcul/ exprès : les résultats calculés d'avance restent valables.
import { creeCarte, BAT } from './calcul/grille.js';
import { bilanEau, bilanFeu, rangHeure } from './calcul/bilan.js';
import { seisme } from './calcul/seisme.js';
import { L, boiteDuLieu, dansLeLieu, nomDuLieu, rangDe, lis } from './lieu.js';

let lue = null;
export const grille = () => (lue ||= (async () => {
  const lisF = async n => { const r = await fetch('risques/donnees/' + n); if (!r.ok) throw new Error(n + ' : ' + r.status); return r; };
  return creeCarte(await (await lisF('index.json')).json(), async n => (await lisF(n + '.bin')).arrayBuffer());
})().catch(e => { lue = null; throw e; }));

const caseDe = (D, x, y) => { const i = Math.floor((x - D.x0) / D.dx), j = Math.floor((y - D.y0) / D.dx); return i < 0 || j < 0 || i >= D.nx || j >= D.ny ? -1 : j * D.nx + i; };
/** Les bâtiments gardés, avec leur case dans la grille G. */
function garde(bat, G, dedans) {
  const R = [];
  for (let b = 0; b < bat.length; b += BAT.n) { if (!dedans(bat, b)) continue; const k = caseDe(G, bat[b], bat[b + 1]); if (k < 0) continue; const q = bat.slice(b, b + BAT.n); q[BAT.k] = k; R.push(...q); }
  return Float64Array.from(R);
}
/** Surface (km²) des cases de D touchées et dans le lieu. */
function surface(D, touchee) { let n = 0; for (let k = 0; k < D.nx * D.ny; k++) if (touchee(k) && dansLeLieu(D.x0 + ((k % D.nx) + 0.5) * D.dx, D.y0 + (((k / D.nx) | 0) + 0.5) * D.dx)) n++; return (n * D.dx * D.dx) / 1e6; }

/** E : l'état de la simulation finie. Rend le même objet que le bilan du travailleur, limité au lieu, avec son nom ; null si ce risque ne se compte pas par lieu. */
export async function decompte(E) {
  if (!E.bilan && !E.seisme) return null;
  await lis();
  const D = E.D, S = L.selection, nom = nomDuLieu(), rang = rangDe(L.commune), [x0, y0, x1, y1] = boiteDuLieu(), C = await grille(),
    // les bâtiments d'une commune se reconnaissent à leur numéro de commune ; ceux d'une sélection, à leur place
    F = await C.domaine(x0 - 50, y0 - 50, x1 + 50, y1 + 50, { couches: ['mer'] }), dedans = S ? (B, b) => dansLeLieu(B[b], B[b + 1]) : (B, b) => B[b + BAT.commune] === rang,
    index = { etablissements: C.index.etablissements.filter(e => (S ? dansLeLieu(e[2], e[3]) : e[4] === rang)) };
  if (E.seisme) {
    F.bat = garde(F.bat, F, dedans);
    const T = [...seisme(F, E.demande.source).communes.values()], r = { nom, log: 0, bas: 0, haut: 0, popBas: 0, popHaut: 0, I: 0 };
    for (const t of T) { r.log += t.log; r.bas += t.bas; r.haut += t.haut; r.popBas += t.popBas; r.popHaut += t.popHaut; r.I += t.I * t.log; }
    const k = caseDe(D, (x0 + x1) / 2, (y0 + y1) / 2); r.I = r.log ? r.I / r.log : k >= 0 ? E.seisme.I[k] : 0; return r;
  }
  if (E.feu) {
    const Z = { ...D, bat: garde(F.bat, D, dedans) }, V = new Float32Array(D.nx * D.ny), f = E.feu;
    /** Le bilan d'une hypothèse, avec les hectares du lieu seul, heure par heure. */
    const un = q => {
      const b = bilanFeu(Z, { t: q, I: f.I, L: f.L, type: V }, E.duree, index), ha = b.heures.map(() => 0); let s = 0;
      for (let k = 0; k < q.length; k++) if (q[k] <= E.duree && dansLeLieu(D.x0 + ((k % D.nx) + 0.5) * D.dx, D.y0 + (((k / D.nx) | 0) + 0.5) * D.dx)) ha[rangHeure(q[k])] += (D.dx * D.dx) / 1e4;
      b.heures.forEach((h, i) => { s += ha[i]; h.ha = s; }); b.ha = s; return b;
    }, vu = un(f.t), autre = un(f.autre), [prudent, severe] = E.demande.jeu === 'severe' ? [autre, vu] : [vu, autre];
    return { ...vu, nom, Lmax: E.bilan.Lmax, Imax: E.bilan.Imax, prudent, severe };
  }
  F.bat = garde(F.bat, F, dedans);
  const m = E.max, zero = new Float32Array(D.nx * D.ny), b = bilanEau(D, F, E.lit, m.h, zero, m.dv || zero, m.ta || zero, E.plein, index, null);
  return { ...b, nom, km2: surface(D, k => !E.plein[k] && m.h[k] > 0.1), officiel: E.bilan.officiel };
}
