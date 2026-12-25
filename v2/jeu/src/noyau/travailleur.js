// Travailleur : télécharge un conteneur (d.bin, n.bin ou l.bin), le décompresse, remonte les maillages et prépare le relief hors du fil principal.
import { TAB, couche, decompresse, estRef, naturesBords, ouvre, routes } from './decode.js';

// Relief par morceaux de `cel` cellules : positions, normales et jupe (pour masquer les fentes entre niveaux de détail).
function relief(ter, H, cel) {
  const n = ter.n, pas = ter.pas, nm = (n - 1) / cel, z = k => ter.z0 + H[k] * ter.dz, res = [], cote = cel + 1;
  for (let mj = 0; mj < nm; mj++) for (let mi = 0; mi < nm; mi++) {
    const nb = cote * cote + 4 * cote, pos = new Float32Array(nb * 3), nor = new Int8Array(nb * 4); let zmin = 1e9, zmax = -1e9, v = 0;
    const X0 = mi * cel * pas, Y0 = mj * cel * pas;
    const met = (i, j, bas) => { const gi = mi * cel + i, gj = mj * cel + j, k = gj * n + gi, h = z(k);
      const i0 = Math.max(0, gi - 1), i1 = Math.min(n - 1, gi + 1), j0 = Math.max(0, gj - 1), j1 = Math.min(n - 1, gj + 1);
      const dx = (z(gj * n + i1) - z(gj * n + i0)) / ((i1 - i0) * pas), dy = (z(j1 * n + gi) - z(j0 * n + gi)) / ((j1 - j0) * pas), L = Math.hypot(dx, dy, 1);
      pos[v * 3] = i * pas; pos[v * 3 + 1] = h - bas; pos[v * 3 + 2] = -j * pas; nor[v * 4] = -dx / L * 127; nor[v * 4 + 1] = 127 / L; nor[v * 4 + 2] = dy / L * 127; v++;
      if (h < zmin) zmin = h; if (h > zmax) zmax = h; };
    for (let j = 0; j < cote; j++) for (let i = 0; i < cote; i++) met(i, j, 0);
    const jupe = Math.max(2, pas * 0.8);
    for (let i = 0; i < cote; i++) met(i, 0, jupe); for (let i = 0; i < cote; i++) met(i, cel, jupe); for (let j = 0; j < cote; j++) met(0, j, jupe); for (let j = 0; j < cote; j++) met(cel, j, jupe);
    res.push({ x: X0, y: Y0, pos, nor, zmin, zmax });
  }
  return res;
}

// ── cases : dans chaque tuile, les triangles sont rangés par case d'une soixantaine de mètres (ou par lot de 125 m pour les bâtiments), pour n'envoyer à la carte
// graphique que les cases visibles (voir rendu/plages.js). Les fichiers de format 3 arrivent déjà rangés ; ceux d'avant sont triés ici. ──
const COTE_CASE = 62.5, PEU = 300; // m ; en dessous de ce nombre de triangles, une seule case
const NB = { pos: 3, col: 3, uv: 2, sty: 1 }; // valeurs par sommet

/** Rang d'une case le long d'une courbe en Z : des cases voisines restent voisines en mémoire, donc moins de plages à dessiner. */
const rangZ = (i, j) => { let r = 0; for (let b = 0; b < 3; b++) r |= ((i >> b) & 1) << (2 * b) | ((j >> b) & 1) << (2 * b + 1); return r; };

/** Trie une couche de format 2 : [tableaux rangés, [[case, triangles], ...]]. */
function trie(src, e) {
  const pos = src.pos, nt = pos.length / 9, nx = Math.min(8, Math.max(1, Math.round(e[0] / COTE_CASE))), nz = Math.min(8, Math.max(1, Math.round(e[2] / COTE_CASE))), S = {};
  if (nt < PEU || nx * nz < 2) { for (const k in src) S[k] = src[k].slice(); return [S, [[0, nt]]]; }
  const cas = new Uint8Array(nt), fin = new Uint32Array(65), K = 1 / (3 * 65536);
  for (let t = 0; t < nt; t++) { const o = t * 9, r = rangZ(((pos[o] + pos[o + 3] + pos[o + 6]) * K * nx) | 0, ((pos[o + 2] + pos[o + 5] + pos[o + 8]) * K * nz) | 0); cas[t] = r; fin[r + 1]++; }
  const nombres = Array.from(fin.subarray(1)); for (let r = 0; r < 64; r++) fin[r + 1] += fin[r];
  const vers = new Uint32Array(nt); for (let t = 0; t < nt; t++) vers[t] = fin[cas[t]]++;
  for (const k in src) { const n = NB[k] * 3, A = src[k], B = new A.constructor(A.length); for (let t = 0; t < nt; t++) { const a = t * n, b = vers[t] * n; for (let q = 0; q < n; q++) B[b + q] = A[a + q]; } S[k] = B; }
  return [S, nombres.map((n, r) => [r, n]).filter(c => c[1])];
}

/**
 * Bornes de chaque case (en sommets) et boîte (0..1 dans la tuile). Murs : trois paquets par lot de 125 m, dessinés toujours (0), de près seulement (1) ou de loin seulement (2) ;
 * `lot` donne le lot de chaque case, `lots` la boîte de chaque lot : le choix près ou loin se fait par lot entier.
 */
function bornes(nom, pos, cases, parLots) {
  const n = cases.length, debuts = new Uint32Array(n), fins = new Uint32Array(n), boites = new Float32Array(n * 6), tout = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], paquets = nom === 'murs' ? 3 : 1;
  let t = 0;
  cases.forEach(([, nb], k) => {
    const B = [65535, 65535, 65535, 0, 0, 0]; debuts[k] = t * 3;
    for (let i = t * 9, f = (t + nb) * 9; i < f; i += 3) for (let x = 0; x < 3; x++) { const v = pos[i + x]; if (v < B[x]) B[x] = v; if (v > B[x + 3]) B[x + 3] = v; }
    for (let x = 0; x < 6; x++) { boites[k * 6 + x] = B[x] / 65535; tout[x] = x < 3 ? Math.min(tout[x], B[x] / 65535) : Math.max(tout[x], B[x] / 65535); }
    fins[k] = (t += nb) * 3;
  });
  const res = { debuts, fins, boites, tout };
  if (parLots) {
    const lot = new Uint8Array(n), genre = new Uint8Array(n), lots = new Float32Array(17 * 6).map((_, i) => (i % 6 < 3 ? 1e9 : -1e9));
    cases.forEach(([c], k) => { const l = (lot[k] = Math.min(16, (c / paquets) | 0)); genre[k] = l < 16 && paquets === 3 ? c % 3 : 0; for (let x = 0; x < 6; x++) lots[l * 6 + x] = (x < 3 ? Math.min : Math.max)(lots[l * 6 + x], boites[k * 6 + x]); });
    Object.assign(res, { lot, genre, lots });
  }
  return res;
}

/** Tous les maillages du fichier : [{ nom, ou: 'i_j', o, e, tab, cases }]. */
function maillages(entete, tab) {
  const res = [], lots = (entete.bati || {}).lots || {};
  const met = (nom, ou, o, e, T, cases, parLots) => res.push({ nom, ou, o, e, tab: T, cases: bornes(nom, T.pos, cases, parLots) });
  for (const d of entete.couches || []) for (const t of couche(d, tab)) met(t.nom, t.i + '_' + t.j, t.o, t.e, t.tab, t.cases, t.parLots);
  for (const [ou, L] of Object.entries(entete.tuiles || {})) for (const [nom, c] of Object.entries(L)) {
    const src = {}; for (const k in NB) if (c[k]) src[k] = tab(c[k]);
    const compte = lots[ou] && lots[ou][nom];
    if (!compte) { const [T, cases] = trie(src, c.e); met(nom, ou, c.o, c.e, T, cases, false); continue; }
    const cases = compte.map((n, k) => [k, n]).filter(q => q[1]), reste = src.pos.length / 9 - compte.reduce((a, n) => a + n, 0), T = {}; if (reste > 0) cases.push([compte.length, reste]);
    for (const k in src) T[k] = src[k].slice(); met(nom, ou, c.o, c.e, T, cases, true);
  }
  delete entete.couches; delete entete.tuiles; return res;
}

/** Les maillages partent à part (libérés une fois sur la carte graphique) : on range les autres tableaux, transformations défaites, dans un seul tampon et on corrige leurs références. */
function tasse(entete, tab) {
  const refs = [], cherche = (o, prof) => { for (const v of Object.values(o)) if (estRef(v)) refs.push(v); else if (v && typeof v === 'object' && prof < 4 && !(Array.isArray(v) && typeof v[0] !== 'object')) cherche(v, prof + 1); };
  for (const [k, v] of Object.entries(entete)) if (k !== 'routes' && k !== 'villes' && v && typeof v === 'object') estRef(v) ? refs.push(v) : cherche(v, 0);
  const oct = r => Math.ceil((r[1] * TAB[r[2]].BYTES_PER_ELEMENT) / 4) * 4, u = new Uint8Array(refs.reduce((n, r) => n + oct(r), 0)); let o = 0;
  for (const r of refs) { const A = tab(r); u.set(new Uint8Array(A.buffer, A.byteOffset, A.byteLength), o); r[0] = o; r.length = 3; o += oct(r); }
  return u.buffer;
}

const encours = new Map(); // téléchargements que le jeu peut encore annuler
const MUET = 20000; // ms sans un seul octet : la connexion est morte, on abandonne et le jeu redemandera
/** La réponse, avec un œil sur le débit : une connexion lente continue, une connexion muette s'arrête. */
function surveille(rep, relance) {
  if (!rep.body || typeof TransformStream === 'undefined') return rep;
  return new Response(rep.body.pipeThrough(new TransformStream({ transform(morceau, suite) { relance(); suite.enqueue(morceau); } })));
}
self.onmessage = async ({ data: { id, url, cel, annule, encore } }) => {
  if (annule) return encours.get(annule)?.abort();
  const arret = new AbortController(); encours.set(id, arret);
  let garde = 0, muet = false; const relance = () => { clearTimeout(garde); garde = setTimeout(() => { muet = true; arret.abort(); }, MUET); };
  try {
    relance();
    const t0 = performance.now(), rep = await fetch(url, { signal: arret.signal, ...(encore && { cache: 'reload' }) }); if (!rep.ok) throw new Error('HTTP ' + rep.status);   // « encore » : le fichier gardé par le navigateur est peut-être abîmé
    const brut = await decompresse(surveille(rep, relance)), t1 = performance.now(); clearTimeout(garde); encours.delete(id);
    const { entete, tab } = ouvre(brut), ter = entete.ter, transfert = [];
    routes(entete, tab);
    const mor = ter ? relief(ter, tab(ter.h), cel) : []; for (const m of mor) transfert.push(m.pos.buffer, m.nor.buffer);
    const couches = maillages(entete, tab); for (const c of couches) { for (const a of Object.values(c.tab)) transfert.push(a.buffer); for (const a of Object.values(c.cases)) if (a.buffer) transfert.push(a.buffer); }
    const bords = entete.sol ? naturesBords(tab(entete.sol.d), entete.sol.n) : null; if (bords) transfert.push(bords.buffer);
    const reste = tasse(entete, tab); transfert.push(reste);
    self.postMessage({ id, entete, tampon: reste, relief: mor, couches, bords, poids: brut.byteLength, temps: [t1 - t0, performance.now() - t1] }, transfert);
  } catch (e) { clearTimeout(garde); encours.delete(id); self.postMessage({ id, erreur: muet ? 'connexion muette' : arret.signal.aborted ? 'annulé' : String(e && e.message || e) }); }
};
