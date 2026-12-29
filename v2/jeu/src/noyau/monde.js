// Monde ouvert : blocs de 2 km chargés autour du joueur (détail près, version légère au loin), hauteur du sol, routes, obstacles, origine flottante.
import * as THREE from 'three';
import { decoupe, ombreLoin } from '../rendu/plages.js';
import { envoie, nouvelleImage } from './envoi.js';
import { compte } from './tranche.js';
import { surfaces } from './surfaces.js';
export const C = 2000;
const TAB = { i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array, f32: Float32Array };
const VIDE = new Uint8Array(0);
const CASE = 50;                                                   // cases de l'index des routes, en m
const CEL = 100, CEL_L = 100;                                      // cellules par morceau de relief (détail : 500 m, léger : 2 000 m) : quatre fois moins d'appels de dessin que des morceaux de moitié

export async function init(J) {
  const IDX = await (await fetch('blocs.json')).json();
  const F = { x: 0, y: 0 }, blocs = new Map(), legers = new Map(), manque = new Map(), constructeurs = [], constructeursPres = [], liberateurs = [], couches = new Map(), attente = [], arrivees = [];
  const racine = new THREE.Group(); racine.name = 'monde'; J.scene.add(racine);
  const cle = (x, y) => Math.floor(x / C) + '_' + Math.floor(y / C);
  const existe = c => IDX.blocs[c] !== undefined, adresse = c => IDX.bases[IDX.blocs[c]] + c + '/';

  // ── travailleurs ──
  const nbT = Math.max(1, Math.min(J.qualite.tactile ? 2 : 3, (navigator.hardwareConcurrency || 4) - 1)), trav = [], promesses = new Map(); let suiv = 0, tour = 0;
  // un travailleur qui tombe (mémoire pleine, fichier du programme illisible) rend ses demandes en échec ; il est refait à la demande suivante, jamais en boucle
  const travailleur = i => { if (trav[i]) return trav[i]; const w = (trav[i] = new Worker(__TRAVAILLEUR__)); w.onmessage = ({ data }) => { const p = promesses.get(data.id); if (!p) return; promesses.delete(data.id); data.erreur ? p.non(new Error(data.erreur)) : p.oui(data); };
    w.onerror = e => { e.preventDefault?.(); w.terminate?.(); trav[i] = null; for (const [id, p] of [...promesses]) if (p.i === i) { promesses.delete(id); p.non(new Error('travailleur tombé')); } }; return w; };
  for (let i = 0; i < nbT; i++) travailleur(i);
  // demande : objet qui retient le téléchargement en cours, pour pouvoir l'annuler. Adresse prise depuis la base de la page (/jeu/ et /risques/ ont la racine du site pour base).
  const lit = (url, cel, demande) => new Promise((oui, non) => { const id = ++suiv, i = tour++ % nbT, w = travailleur(i); promesses.set(id, { oui, non, i }); demande.arrete = () => w.postMessage({ annule: id }); w.postMessage({ id, url: new URL(url, globalThis.document?.baseURI || location.href).href, cel, encore: demande.encore }); });

  // ── index partagés du relief : un tampon d'indices par niveau de détail ──
  const indices = new Map();
  function indexRelief(cel, pas) { const k = cel + '/' + pas; if (indices.has(k)) return indices.get(k); const n = cel + 1, I = [], v = (i, j) => j * n + i;
    for (let j = 0; j < cel; j += pas) for (let i = 0; i < cel; i += pas) { const a = v(i, j), b = v(i + pas, j), c = v(i + pas, j + pas), d = v(i, j + pas); I.push(a, b, c, a, c, d); }
    const S = n * n, bord = (f, o, sens) => { for (let i = 0; i < cel; i += pas) { const a = f(i), b = f(i + pas), a2 = S + o * n + i, b2 = S + o * n + i + pas; sens ? I.push(a, a2, b2, a, b2, b) : I.push(a, b2, a2, a, b, b2); } };
    bord(i => v(i, 0), 0, true); bord(i => v(i, cel), 1, false); bord(j => v(0, j), 2, false); bord(j => v(cel, j), 3, true);
    const t = new THREE.BufferAttribute(new Uint16Array(I), 1); indices.set(k, t); return t; }

  // entrées de tunnel (meta.trous = [[i, j], ...] en mailles de 5 m) : indices propres au morceau, sans ces mailles, au détail le plus fin
  function indexMorceau(b, o, pas) { const T = o.userData.trous; if (!T || pas !== 1) return indexRelief(b.cel, pas); if (o.userData.indexTroue) return o.userData.indexTroue;
    const src = indexRelief(b.cel, 1).array, n = b.cel + 1, I = []; for (let k = 0; k < src.length; k += 3) { const m = Math.min(src[k], src[k + 1], src[k + 2]), q = Math.max(src[k], src[k + 1], src[k + 2]); if (q < n * n && T.has(m)) continue; I.push(src[k], src[k + 1], src[k + 2]); }
    return o.userData.indexTroue = new THREE.BufferAttribute(new Uint16Array(I), 1); }

  // ── couches ──
  const plein = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }); plein.userData.partage = true;
  plein.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = pow(vColor.rgb, vec3(2.2));'); };
  const herbe = new THREE.MeshLambertMaterial({ color: 0x7d8a5a }); herbe.userData.partage = true; let matRelief = () => herbe;                                      // remplacé par le domaine Nature : (b, tex) => matériau
  const infoCouche = n => couches.get(n) || couches.get('plein') || { materiau: plein, ombre: true, recoit: true, ordre: 0 };

  const oublie = function () { this.array = VIDE; };                  // les tableaux d'une tuile ne servent plus au processeur une fois sur la carte graphique
  function mailleCouche({ nom, ou, o, e, tab, cases }, b) {
    const g = new THREE.BufferGeometry(), at = (n, A, tai, norm) => { if (A) g.setAttribute(n, new THREE.BufferAttribute(A, tai, norm).onUpload(oublie)); };
    at('position', tab.pos, 3, true); at('color', tab.col, 3, true); at('uv', tab.uv, 2, false); at('sty', tab.sty, 1, false);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(...cases.tout.slice(0, 3)), new THREE.Vector3(...cases.tout.slice(3))); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    const inf = infoCouche(nom), m = new THREE.Mesh(g, typeof inf.materiau === 'function' ? inf.materiau(b) : inf.materiau);
    m.name = nom; m.position.set(...o); m.scale.set(...e); m.castShadow = !!(inf.ombre && J.qualite.ombres); m.receiveShadow = !!(inf.recoit && J.qualite.ombres); m.renderOrder = inf.ordre || 0; m.updateMatrix(); m.matrixAutoUpdate = false;
    m.userData.ou = ou; decoupe(m, cases);
    return m;
  }

  function* construit(b, rep) {
    const G = b.groupe, ent = b.meta;
    const mat = b.matRelief; if (rep.relief.length) b.hauteurs = [Math.min(...rep.relief.map(m => m.zmin)) - 30, Math.max(...rep.relief.map(m => m.zmax)) + 150];   // 150 m : clochers, pylônes, éoliennes
    for (const m of rep.relief) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3).onUpload(oublie)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 4, true).onUpload(oublie)); g.setIndex(indexRelief(b.cel, b.leger ? 1 : 10));             // le détail voulu est posé juste avant l'apparition (detailBloc) : un bloc neuf ne montre jamais ses 320 000 triangles d'un coup
      const r = b.cel * ent.ter.pas / 2; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(r, (m.zmin + m.zmax) / 2, -r), Math.hypot(r, r, (m.zmax - m.zmin) / 2 + 3));
      const o = new THREE.Mesh(g, mat); o.name = 'relief'; o.renderOrder = .5; o.position.set(m.x, 0, -m.y); o.receiveShadow = J.qualite.ombres && !b.leger; o.updateMatrix(); o.matrixAutoUpdate = false; o.userData.centre = [b.x0 + m.x + r, b.y0 + m.y + r]; o.userData.demi = r;
      if (!b.leger && ent.trous) { const i0 = Math.round(m.x / ent.ter.pas), j0 = Math.round(m.y / ent.ter.pas), T = new Set(); for (const [i, j] of ent.trous) if (i >= i0 && i < i0 + b.cel && j >= j0 && j < j0 + b.cel) T.add((j - j0) * (b.cel + 1) + i - i0); if (T.size) o.userData.trous = T; }
      b.morceaux.push(o); G.add(o); yield; }
    for (const c of rep.couches) { G.add(mailleCouche(c, b)); yield; }
    if (!b.leger) for (const f of constructeurs) { const it = f(b); if (it && it.next) yield* it; else yield; }
    b.construit = true; if (b.recu) yield* posePres(b);
    yield* envoie(J, G);
    // ce que les autres domaines ajoutent plus tard (mobilier, photos d'arbres) passe aussi par l'envoi progressif, caché d'ici là
    G.addEventListener('childadded', ({ child }) => { if (!b.mort) accueille(b, child); });
  }
  // ── n.bin : ce qui ne se voit que de près (débords, balcons, bordures, objets de façade), chargé quand on approche du bloc ──
  const portePres = b => b.donnees && b.meta.v >= 3 && !b.leger;
  function chargePres(b) { b.pres = 'charge'; nbN++; b.demandePres = {};
    lit(b.url + 'n.bin', 0, b.demandePres).then(rep => { if (b.mort) return; b.recu = rep; if (b.pret) lancePres(b); }, e => { if (b.mort) return; if (e.message !== 'annulé') console.warn('bloc', b.cle, 'de près', e.message); b.pres = 'raté'; setTimeout(() => { b.pres = null; }, e.message === 'annulé' ? 500 : 15000); }).finally(() => nbN--); }
  const lancePres = b => { if (b.posePres) return; b.posePres = true; arrivees.push({ b, o: { name: 'près ' + b.cle, parent: true }, montre: () => {}, it: posePres(b) }); };
  function* posePres(b) { const { couches: L, entete, tampon } = b.recu; b.posePres = true; b.recu = null; b.pres = 'pret'; const tab = r => new TAB[r[2]](tampon, r[0], r[1]);
    for (const [k, o] of Object.entries(entete.bati || {})) (b.meta.bati ||= {})[k] = Object.fromEntries(Object.entries(o).map(([n, v]) => [n, Array.isArray(v) ? tab(v) : v]));
    for (const f of constructeursPres) { const it = f(b); if (it && it.next) yield* it; else yield; }
    for (const c of L) { b.groupe.add(mailleCouche(c, b)); yield; } }
  /** Cache un objet qui vient d'arriver dans un bloc déjà affiché, le prépare par tranches, puis le montre. */
  function accueille(b, o) { o.updateMatrixWorld(true); const L = []; o.traverse(q => { L.push([q, q.layers.mask]); q.layers.mask = 0; });
    const montre = () => { for (const [q, m] of L) { q.layers.mask = m; ombreLoin(q); } };
    arrivees.push({ b, o, montre, it: envoie(J, o) }); }
  /** Range les routes d'un bloc par cases. En pleine partie, par petits bouts : une ville entière prendrait 6 à 10 ms d'un coup. */
  async function indexeRoutes(b) { const C = new Map(); let t0 = performance.now(); for (const r of b.meta.routes || []) { if (!J.charge && performance.now() - t0 > 1.5) { await new Promise(f => setTimeout(f, 12)); t0 = performance.now(); } const q = r.p, n = q.length / 3, P = new Float64Array(q.length), S = new Float64Array(n); for (let i = 0; i < n; i++) { P[i * 3] = q[i * 3] + b.x0; P[i * 3 + 1] = q[i * 3 + 1] + b.y0; P[i * 3 + 2] = q[i * 3 + 2]; if (i) S[i] = S[i - 1] + Math.hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2]); }
      r.p = P; r.cum = S; const m = r.l / 2 + 12; for (let i = 0; i < n - 1; i++) { const xa = Math.min(P[i * 3], P[i * 3 + 3]) - m, xb = Math.max(P[i * 3], P[i * 3 + 3]) + m, ya = Math.min(P[i * 3 + 1], P[i * 3 + 4]) - m, yb = Math.max(P[i * 3 + 1], P[i * 3 + 4]) + m;
        for (let ci = Math.floor(xa / CASE); ci <= Math.floor(xb / CASE); ci++) for (let cj = Math.floor(ya / CASE); cj <= Math.floor(yb / CASE); cj++) { const k = ci * 100000 + cj; let t = C.get(k); if (!t) C.set(k, t = []); t.push(r, i); } } } b.cases = C; }

  // La photo du sol arrive à part, et sans elle le relief est d'un beige uni : c'étaient les pans jaunes vus autour de Collioure. Elle est donc demandée en même temps que
  // le bloc, et attendue avant de construire. Au loin, un bloc sans photo n'est pas montré (le fond du décor est déjà là) et sera redemandé ; sous les roues, il faut un sol
  // sans tarder. Douze tours au moins : sur une machine très lente, la photo est là mais son tour n'est pas encore venu.
  async function attendPhoto(b, T, n) {
    if (!T) return;
    for (let k = 0, t0 = performance.now(); T.length === n && !b.mort; k++) { if (k > 12 && performance.now() - t0 > (b.leger ? 25000 : dist(b.cle, J.joueur.x, J.joueur.y) ? J.patience || 12000 : J.patience || 4000)) { if (b.leger) throw new Error('photo absente'); return; } await new Promise(f => setTimeout(f, 25)); }
  }
  // Les premiers blocs arrivent pendant que les modules se préparent : attendre que Nature ait déclaré sa matière du sol (au plus tard au premier tour de jeu)
  let solDeclare; const sol = new Promise(f => { solDeclare = f; });
  const peint = async b => { await sol; if (b.mort) return []; b.matRelief = matRelief(b); const T = b.matRelief.userData.textures; return [T, T && T.length]; };   // la photo s'ajoutera à cette liste
  async function charge(c, leger) {
    const table = leger ? legers : blocs, [ix, iy] = c.split('_').map(Number), b = { cle: c, ix, iy, x0: ix * C, y0: iy * C, leger, pret: false, visible: false, morceaux: [], cel: leger ? CEL_L : CEL, url: adresse(c), groupe: new THREE.Group(), demande: { encore: manque.has(c + leger) } };
    table.set(c, b); b.groupe.name = (leger ? 'léger ' : 'bloc ') + c; b.cote = C; immobile(b.groupe);
    try { let photo; if (leger) photo = peint(b); else if (typeof document !== 'undefined') fetch(b.url + 'p.jpg').then(r => r.blob()).catch(() => {});   // de près, la matière a besoin du contenu du bloc : la photo attend dans le cache du navigateur
      const rep = await lit(b.url + (leger ? 'l.bin' : 'd.bin'), b.cel, b.demande); if (table.get(c) !== b) return;
      manque.delete(c + leger); b.meta = rep.entete; b.tampon = rep.tampon; b.tab = r => new TAB[r[2]](b.tampon, r[0], r[1]);
      const h = b.meta.ter.h; b.H = b.tab(h).slice(); if (b.meta.occ) b.occ = b.tab(b.meta.occ.d).slice(); if (b.meta.sol) { b.natures = b.tab(b.meta.sol.d).slice(); b.naturesBords = rep.bords; } if (b.meta.pkz) b.parking = surfaces(b.meta.pkz, b.tab, b.meta.ter.n);
      if (!leger) { await indexeRoutes(b); if (table.get(c) !== b) return; } b.donnees = true; b.temps = rep.temps; place(b); await attendPhoto(b, ...(await (photo || peint(b)))); if (table.get(c) !== b) return; b.enFile = true; attente.push({ b, it: construit(b, rep) });
    } catch (e) { if (b.mort) return; console.warn('bloc', c, leger ? 'léger' : '', e.message); table.delete(c); b.mort = true; const m = manque.get(c + leger) || { n: 0 }; m.n++; m.t = performance.now() + 2000 * 2 ** Math.min(4, m.n); // 4, 8, 16 puis 32 s : ni boucle folle, ni longue absence une fois la connexion revenue
      manque.set(c + leger, m); }
  }
  // rien ne bouge dans un bloc : ses objets ne sont replacés que quand l'origine saute (ou un par un à leur arrivée), pas à chaque image
  const immobile = G => { G.matrixAutoUpdate = false; G.updateMatrixWorld = () => {}; };
  const place = b => { b.groupe.position.set(b.x0 - F.x, 0, -(b.y0 - F.y)); b.groupe.updateMatrix(); THREE.Group.prototype.updateMatrixWorld.call(b.groupe, true); };
  function libere(o) { o.traverse(q => { if (q.geometry && !q.geometry.userData.partage) { if (q.geometry.index && [...indices.values()].includes(q.geometry.index)) q.geometry.index = null; q.geometry.dispose(); } if (q.isInstancedMesh || q.isBatchedMesh) q.dispose();
      for (const m of [].concat(q.material || [])) if (m && !m.userData.partage && m !== plein) { for (const v of Object.values(m)) if (v && v.isTexture && !v.userData.partage) v.dispose(); if (m.userData.textures) for (const t of m.userData.textures) t.dispose(); m.dispose(); } }); }
  function decharge(b) { (b.leger ? legers : blocs).delete(b.cle); if (!b.donnees) b.demande.arrete?.(); if (b.pres === 'charge') b.demandePres.arrete?.(); racine.remove(b.groupe); if (!b.leger && b.donnees) for (const f of liberateurs) f(b); libere(b.groupe); b.mort = true; }

  // distance d'un point au carré d'un bloc
  const cases = new Map(), lisCle = c => { let q = cases.get(c); if (!q) cases.set(c, (q = c.split('_').map(Number))); return q; };   // relire les coordonnées dans le texte de la clé prenait l'essentiel du temps de planifie
  const ecart = (q, x, y) => { const dx = Math.max(q[0] * C - x, 0, x - (q[0] + 1) * C), dy = Math.max(q[1] * C - y, 0, y - (q[1] + 1) * C); return Math.sqrt(dx * dx + dy * dy); }, dist = (c, x, y) => ecart(lisCle(c), x, y);
  let nbD = 0, nbL = 0, nbN = 0;
  // la connexion revient : on redemande tout de suite ce qui manquait
  globalThis.addEventListener?.('online', () => { for (const m of manque.values()) m.t = 0; for (const b of blocs.values()) if (b.pres === 'raté') b.pres = null; });
  const PRES = [180, 240, 340, 480]; // distance au bloc (m) où n.bin est demandé, par niveau de qualité : un peu plus que la portée d'affichage des détails
  function planifie() {
    const S = J.joueur, R = J.qualite.rayon * ((S.mode === 'avion' || S.mode === 'exploration') && S.hauteurSol > 400 ? 0.6 : 1), RL = J.qualite.rayonLeger, hx = Math.cos(S.cap), hy = Math.sin(S.cap), av = Math.min(1500, Math.abs(S.v) * 12), px = S.x + hx * av, py = S.y + hy * av, t = performance.now();
    // pilote automatique : J.monde.vise = [[x, y], ...] donne les points du trajet à charger d'avance (du plus proche au plus lointain), à la place du « tout droit devant »
    const vise = J.monde.vise && J.monde.vise.length ? trajet(S, J.monde.vise) : null, prevus = c => { const q = lisCle(c); if (!vise) return ecart(q, px, py) + 60; let m = 1e9; for (const v of vise) m = Math.min(m, ecart(q, v[0], v[1]) + 60 + 90 * v[2]); return m; };
    // à grande vitesse, les blocs que la route traverse passent avant ceux qu'elle longe
    const vite = Math.abs(S.v) > 25, longe = c => (vite && vise && !vise.some(v => dist(c, v[0], v[1]) === 0) ? Math.min(900, Math.abs(S.v) * 9) : 0);
    const ci = Math.floor(S.x / C), cj = Math.floor(S.y / C), n = Math.ceil(RL / C) + 1, vd = [], vl = [];
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { const c = i + '_' + j; if (!existe(c)) continue; const ici = dist(c, S.x, S.y), d = Math.min(ici, prevus(c)), devant = ((i + .5) * C - S.x) * hx + ((j + .5) * C - S.y) * hy, p = ici ? d - (devant > 0 ? 250 : 0) + longe(c) : -1e4;
      if (d < R && !blocs.has(c)) vd.push([p, c, false]); if (d < RL && d >= 0 && !legers.has(c)) vl.push([p + 600, c, true]); }
    // un bloc chargé reste un peu plus longtemps ; un téléchargement devenu inutile (demi-tour, changement de route, vitesse) s'arrête tout de suite et laisse la place
    for (const b of [...blocs.values()]) if (dist(b.cle, S.x, S.y) > R + (b.donnees ? 700 : 150) && !(prevus(b.cle) < R + 200)) decharge(b);
    for (const b of [...legers.values()]) if (dist(b.cle, S.x, S.y) > RL + (b.donnees ? 1500 : 400)) decharge(b);
    const pas = q => { const m = manque.get(q[1] + q[2]); return !m || m.t < t; }, tri = (a, b) => a[0] - b[0];
    const D = vd.filter(pas).sort(tri); for (const q of D) { if (nbD >= (J.qualite.tactile ? 1 : 2)) break; nbD++; charge(q[1], false).finally(() => nbD--); }
    for (const q of vl.filter(pas).sort(tri)) { if (nbL >= 3) break; nbL++; charge(q[1], true).finally(() => nbL--); }
    // le détail de près après tout le reste, sauf pour le bloc où l'on est
    if ((S.mode !== 'avion' && S.mode !== 'exploration') || (S.hauteurSol || 0) < 250) { const rn = PRES[J.qualite.niveau], L = []; for (const b of blocs.values()) if (portePres(b) && !b.pres) { const d = dist(b.cle, S.x, S.y); if (d < rn && (!d || !(vite && (nbD || D.length)))) L.push([d, b]); } L.sort(tri); for (const [, b] of L) { if (nbN >= (J.qualite.tactile ? 1 : 2)) break; chargePres(b); } }
  }
  /** Points du trajet, resserrés : entre deux points donnés par le pilote (jusqu'à 600 m), aucun bloc ne doit être oublié. Troisième valeur : rang, du plus proche au plus lointain. */
  function trajet(S, V) { const T = []; let a = [S.x, S.y]; V.forEach((v, k) => { for (let i = 1; i <= 4; i++) T.push([a[0] + ((v[0] - a[0]) * i) / 4, a[1] + ((v[1] - a[1]) * i) / 4, k - 1 + i / 4]); a = v; }); return T; }
  // construction étalée : quelques millisecondes par image
  function construitTranche(ms) { const fin = performance.now() + ms; nouvelleImage(J);
    while (arrivees.length && performance.now() < fin) { const q = arrivees[0]; let fini = true; try { const r = q.b.mort || !q.o.parent ? { done: true } : q.it.next(); if (r.value === 'attend') break; fini = r.done; } catch (e) { console.error('envoi', q.o.name, e); } if (fini) { q.montre(); arrivees.shift(); } }
    attente.sort((a, b) => (a.b.leger - b.b.leger) || rang(a.b) - rang(b.b));
    while (attente.length && performance.now() < fin) { const q = attente[0]; if (q.b.mort) { attente.shift(); continue; }
      try { const r = q.it.next(); if (r.value === 'attend') break; if (!r.done) continue; } catch (e) { console.error('construction du bloc', q.b.cle, e); }
      attente.shift(); if (!q.b.leger) detailBloc(q.b); q.b.pret = true; racine.add(q.b.groupe); place(q.b); visibilite(); J.bus.emet('bloc', q.b); if (q.b.recu) lancePres(q.b); } }
  // priorité : le bloc du joueur, puis ceux de devant
  const rang = b => { const S = J.joueur, d = dist(b.cle, S.x, S.y); return !d ? -1e4 : d - (((b.ix + .5) * C - S.x) * Math.cos(S.cap) + ((b.iy + .5) * C - S.y) * Math.sin(S.cap) > 0 ? 400 : 0); };
  function visibilite() { for (const b of legers.values()) { const d = blocs.get(b.cle); b.groupe.visible = !(d && d.pret); } }
  // niveau de détail du relief selon la distance : mailles de 5, 10, 25 puis 50 m
  function detailRelief() { for (const b of blocs.values()) if (b.pret) detailBloc(b); }
  function detailBloc(b) {
    const S = J.joueur, h = S.hauteurSol || 0, vite = S.v > 45 ? .6 : 1, fin = (J.qualite.niveau < 2 ? 180 : 260) * vite;
    for (const o of b.morceaux) {
      const { centre, demi } = o.userData, q = Math.hypot(Math.max(0, Math.abs(centre[0] - S.x) - demi), Math.max(0, Math.abs(centre[1] - S.y) - demi), h), n = q < fin ? 1 : q < 700 * vite ? 2 : q < 1600 * vite ? 5 : 10;
      if (o.userData.n !== n) { o.userData.n = n; o.geometry.setIndex(indexMorceau(b, o, n)); }
    }
  }

  // ── interrogation ──
  // le dernier bloc trouvé est gardé : roues, trafic et piétons le demandent des centaines de fois par image, presque toujours au même endroit
  let vu = null;
  const blocEn = (x, y) => { if (vu && !vu.mort && vu.donnees && x >= vu.x0 && y >= vu.y0 && x < vu.x0 + C && y < vu.y0 + C) return vu; const b = blocs.get(cle(x, y)); return b && b.donnees ? (vu = b) : null; }, legerEn = (x, y) => { const b = legers.get(cle(x, y)); return b && b.donnees ? b : null; };
  const lisH = (b, x, y) => { const T = b.meta.ter, n = T.n, fx = Math.min(n - 1.0001, Math.max(0, (x - b.x0) / T.pas)), fy = Math.min(n - 1.0001, Math.max(0, (y - b.y0) / T.pas)), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * n + i, H = b.H; return T.z0 + T.dz * ((H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + n] * (1 - u) + H[k + n + 1] * u) * v); };
  const solEn = (x, y) => { const b = blocEn(x, y) || legerEn(x, y); if (b) return b.parking ? lisH(b, x, y) + b.parking(x - b.x0, y - b.y0) : lisH(b, x, y); const z = J.lointain && J.lointain.solEn ? J.lointain.solEn(x, y) : undefined; return z !== undefined ? z : (J.joueur && J.joueur.z) || 0; };
  // z tient compte du dévers r.dv (millièmes, positif quand la gauche monte) : virages relevés et raccords de carrefour (domaine Routes)
  const projette = (r, i, x, y) => { const p = r.p, x0 = p[i * 3], y0 = p[i * 3 + 1], dx = p[i * 3 + 3] - x0, dy = p[i * 3 + 4] - y0, L2 = dx * dx + dy * dy || 1e-9, u = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L2)), qx = x0 + dx * u, qy = y0 + dy * u, L = Math.sqrt(L2), lateral = ((x - x0) * -dy + (y - y0) * dx) / L, m = r.l / 2 + 0.5, dv = r.dv ? (r.dv[i] + (r.dv[i + 1] - r.dv[i]) * u) / 1000 * Math.max(-m, Math.min(m, lateral)) : 0; return { d: Math.hypot(x - qx, y - qy), u, x: qx, y: qy, z: p[i * 3 + 2] + (p[i * 3 + 5] - p[i * 3 + 2]) * u + dv, cap: Math.atan2(dy, dx), lateral, r, i, s: r.cum[i] + L * u }; };
  // carré de la distance à un segment : écarte sans rien construire les segments hors de portée (des centaines par image, pour chaque roue et chaque voiture du trafic)
  const ecart2 = (r, i, x, y) => { const p = r.p, k = i * 3, x0 = x - p[k], y0 = y - p[k + 1], dx = p[k + 3] - p[k], dy = p[k + 4] - p[k + 1], u = Math.max(0, Math.min(1, (x0 * dx + y0 * dy) / (dx * dx + dy * dy || 1e-9))), ex = x0 - dx * u, ey = y0 - dy * u; return ex * ex + ey * ey; };
  // Une route qui longe la limite de deux blocs n'est écrite que dans l'un : à moins de LISIERE mètres du bord, on lit aussi les routes du voisin, sinon la moitié de sa chaussée compte pour du champ.
  const LISIERE = 7;
  function routesPres(b, x, y) { const k = Math.floor(x / CASE) * 100000 + Math.floor(y / CASE), dx = x - b.x0, dy = y - b.y0, u = dx < LISIERE ? -C : dx > C - LISIERE ? C : 0, v = dy < LISIERE ? -C : dy > C - LISIERE ? C : 0; let t = b.cases.get(k);
    if (u || v) for (const [p, q] of u && v ? [[u, 0], [0, v], [u, v]] : [[u, v]]) { const n = blocs.get(cle(x + p, y + q)), o = n && n.donnees && n.cases && n.cases.get(k); if (o) t = t ? t.concat(o) : o; }
    return t; }
  function routeEn(x, y, zRef, rayon = 0, filtre) { const b = blocEn(x, y); if (!b) return null; const t = routesPres(b, x, y); let best = null, prix = 0; if (t) for (let k = 0; k < t.length; k += 2) { const r = t[k], e = ecart2(r, t[k + 1], x, y); if (e > (r.l / 2 + Math.min(12, rayon)) ** 2 + 1e-6 || (best && e > prix * prix + 1e-6) || (filtre && !filtre(r))) continue; const q = projette(r, t[k + 1], x, y), h = zRef === undefined ? 0 : Math.abs(q.z - zRef); if (q.d > r.l / 2 + Math.min(12, rayon) || h > 4) continue; const c = h > 1.6 ? q.d + 5 * h : q.d; if (!best || c < prix) { best = q; prix = c; } } return best; } // sous un pont ou dans un passage, la route à la hauteur de la voiture passe avant celle du dessus
  function hauteurEn(x, y, zRef) { const g = solEn(x, y), b = blocEn(x, y); if (!b) return g; const t = routesPres(b, x, y); if (!t) return g;
    let sw = 0, sz = 0, zb = g, eb = zRef === undefined ? 1e9 : Math.abs(g - zRef), sol = true;
    for (let k = 0; k < t.length; k += 2) { const r = t[k]; if (ecart2(r, t[k + 1], x, y) > (r.l / 2 + 0.35) ** 2 + 1e-6) continue; const q = projette(r, t[k + 1], x, y); if (q.d > r.l / 2 + 0.35) continue; if (r.niv === 0) { const w = 1 / Math.pow(q.d + 0.3, 4); sw += w; sz += w * q.z; } else if (zRef !== undefined) { const e = Math.abs(q.z - zRef); if (e < 2.5 && e < eb + (sol && r.niv < 0 ? 1 : 0)) { eb = e; zb = q.z; sol = false; } } }
    if (sw) { const z = sz / sw; if (zRef === undefined || Math.abs(z - zRef) <= eb + (sol ? 1.6 : 0)) return z; } return zb; } // la route du dessus n'attire pas la voiture qui entre dans un passage
  const obstacleEn = (x, y, zRef) => { const b = blocEn(x, y); if (!b || !b.occ) return false; const n = b.meta.occ.n, c = (x - b.x0) | 0, r = (n - (y - b.y0)) | 0; if (c < 0 || r < 0 || c >= n || r >= n) return false; if (!((b.occ[r * (n >> 3) + (c >> 3)] >> (7 - (c & 7))) & 1)) return false; if (zRef !== undefined) { const q = routeEn(x, y, zRef, 0, w => w.niv !== 0); if (q) return false; } return true; };
  const natureEn = (x, y) => { const b = blocEn(x, y); if (!b || !b.natures) return 0; const n = b.meta.sol.n, c = Math.min(n - 1, ((x - b.x0) / 2) | 0), r = Math.min(n - 1, Math.max(0, ((C - (y - b.y0)) / 2) | 0)); return b.natures[r * n + c]; };
  const dansPoly = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  const communeEn = (x, y) => { const b = blocEn(x, y); if (!b) return null; for (const [nom, p] of b.meta.villes || []) if (dansPoly(x - b.x0, y - b.y0, p)) return nom; return ''; };

  let prochain = 0;
  J.monde = { C, F, IDX, blocs, legers, racine, existe, adresse, cle, blocEn, solEn, hauteurEn, routeEn, obstacleEn, natureEn, communeEn, projette, planifie,
    echecs: (x, y) => manque.get(cle(x, y) + false)?.n || 0, // essais ratés de suite pour le bloc de ce point
    redemande: (x, y) => { const m = manque.get(cle(x, y) + false); if (m) m.n = m.t = 0; }, // on y va exprès : les échecs d'avant ne comptent plus, le bloc est redemandé tout de suite
    versScene: (x, y, z, c = new THREE.Vector3()) => c.set(x - F.x, z, -(y - F.y)), deScene: v => [v.x + F.x, -v.z + F.y, v.y],
    pret: (x, y) => { const b = blocs.get(cle(x, y)); return !existe(cle(x, y)) || !!(b && b.pret); }, enAttente: rayon => { if (rayon === undefined) return attente.length + arrivees.length + nbD + nbN;   // rayon : seulement ce qui se voit à cette distance
      const S = J.joueur, pres = b => dist(b.cle, S.x, S.y) < rayon; return attente.filter(q => !q.b.leger && pres(q.b)).length + arrivees.filter(q => pres(q.b)).length + [...blocs.values()].filter(b => (!b.enFile || b.pres === 'charge' || b.recu || (portePres(b) && !b.pres && !dist(b.cle, S.x, S.y))) && pres(b)).length; },
    surBloc: f => constructeurs.push(f), surPres: f => constructeursPres.push(f), surDecharge: f => liberateurs.push(f), couche: (n, o) => couches.set(n, { ombre: true, recoit: true, ordre: 0, ...o }), relief: f => { matRelief = f; solDeclare(); },
    recale(x, y) { F.x = Math.round(x / 100) * 100; F.y = Math.round(y / 100) * 100; for (const b of blocs.values()) place(b); for (const b of legers.values()) place(b); J.bus.emet('origine', F); } };
  J.monde.maj = (dt, t) => { solDeclare(); const S = J.joueur; if (Math.hypot(S.x - F.x, S.y - F.y) > 900) J.monde.recale(S.x, S.y); if (t > prochain) { prochain = t + 250; planifie(); detailRelief(); } const t0 = performance.now(); construitTranche(tranche()); J.travail = 0; compte(J, t0); };
  // durée de construction par image : quelques millisecondes ; quand l'image est déjà lente, un dixième de sa durée ne se voit pas et le paysage arrive bien plus tôt
  const tranche = () => (J.charge ? 30 : Math.min(400, Math.max((J.qualite.tactile ? 3 : 5) * (Math.abs(J.joueur.v) > 35 && attente.length ? 1.4 : 1), (J.dtReel || 0) * 100)));   // à plus de 125 km/h, le bloc suivant passe avant
  // un triangle vide par couche déclarée : de quoi compiler derrière l'écran d'attente les matières qu'aucun bloc de départ ne porte (rail, péage, bordures...)
  J.monde.echantillons = () => { const G = new THREE.Group(); for (const [nom, inf] of couches) { if (typeof inf.materiau === 'function') continue; const g = new THREE.BufferGeometry(), at = (n, A, t, norm) => g.setAttribute(n, new THREE.BufferAttribute(A, t, norm)); at('position', new Uint16Array(9), 3, true); at('color', new Uint8Array(9), 3, true); at('uv', new Int16Array(6), 2, false); at('sty', new Uint8Array(3), 1, false);
      const m = new THREE.Mesh(g, inf.materiau); m.name = 'essai ' + nom; m.castShadow = !!(inf.ombre && J.qualite.ombres); m.receiveShadow = !!(inf.recoit && J.qualite.ombres); G.add(m); } return G; };
  J.monde.indexRelief = indexRelief;                                 // sert au domaine Lointain pour simplifier le relief des blocs légers
}
export const maj = (J, dt, t) => J.monde.maj(dt, t);
