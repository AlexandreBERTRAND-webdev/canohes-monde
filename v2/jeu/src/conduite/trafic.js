// Domaine Conduite automatique : les autres. Voitures, bus et camions qui roulent sur les vraies routes autour du joueur, piétons, trains.
// J.trafic = { vehicules, devant(fil, s, portee), cede(fil, s, v), feu(x, y, cap, t) → 'vert'|'orange'|'rouge', ecarte(x, y, r), touche(x, y, cap), proche(x, y, r) }
import { construitFil, lit, projetteFil, capMoyen, DS } from './fil.js';
import { creeAffichage } from './trafic_affichage.js';
import { creePietons } from './pietons.js';
import { creeTrains } from './trains.js';

const GENRES = [                                                   // modèle, part du trafic, longueur, largeur, vitesse max relative, accélération
  { id: 'citadine', part: 46, long: 4.05, larg: 1.75, v: 1, acc: 2.2 }, { id: 'berline', part: 26, long: 4.58, larg: 1.8, v: 1, acc: 2.4 }, { id: 'camionnette', part: 14, long: 5.3, larg: 1.98, v: 0.95, acc: 1.7 },
  { id: 'bus', part: 5, long: 11.8, larg: 2.5, v: 0.85, acc: 1.1, large: true }, { id: 'camion', part: 7, long: 8.4, larg: 2.5, v: 0.85, acc: 1.0, large: true }, { id: 'moto', part: 5, long: 2.15, larg: 0.8, v: 1.05, acc: 3 },
];
const TEINTES = [0xf2f2f0, 0xd9dcdf, 0x9aa0a6, 0x3b3f45, 0x1d1f23, 0xb3202a, 0x1f4e8c, 0x3a7ca5, 0x6b7f4e, 0xe0b23c, 0xc9b79c, 0x7a2f2f];
const borne = (v, a, b) => (v < a ? a : v > b ? b : v), tour = a => Math.atan2(Math.sin(a), Math.cos(a));

export function init(J) {
  const q = J.qualite, V = [], T = J.trafic = { vehicules: V, actif: true, ...feux() }, r0 = {}, hasard = Math.random;
  const nombre = () => (J.options.trafic === false ? 0 : Math.round([8, 14, 26, 40][q.niveau] * (q.tactile ? 0.8 : 1) * (J.auto.actif && J.auto.rapide ? 0.6 : 1)));
  const portee = q.tactile ? 330 : 470; let affichage = null, pietons = null, trains = null, R = null, N = null, prochain = 0, suivant = 1, premier = true;
  J.reseau.charge?.then(() => { if (!J.reseau.pret) return; N = J.reseau; R = N.R; affichage = creeAffichage(J, GENRES, 48); pietons = creePietons(J, hasard); trains = creeTrains(J, R); T.pietons = pietons; T.trains = trains; });

  // ── itinéraire au hasard : tout droit de préférence, jamais d'impasse, de piste ni de demi-tour ──
  const praticable = (e, large) => R.nat[e] !== 5 && !(R.drap[e] & 4) && R.imp[e] <= 5 && (R.sens[e] !== 1 || R.larg[e] >= (large ? 56 : 47));
  function errance(a, long, large) {
    const arcs = [a]; let l = R.L[a >> 1]; while (l < long && arcs.length < 80) { const n = N.dernier(a); let best = -1, note = -1e9;
      for (let k = R.S0[n]; k < R.S0[n + 1]; k++) { const b = R.S[k], e = b >> 1; if (!R.ouvert[b] || b === (a ^ 1) || !praticable(e, large) || (R.degre[N.dernier(b)] === 1)) continue; const t = N.tourne(a, b); if (t > 20) continue;
        const dans = R.nat[a >> 1] === 4 && R.nat[e] !== 4, w = -t * 0.12 - R.imp[e] * 0.35 + (R.num[e] && R.num[e] === R.num[a >> 1] ? 0.8 : 0) + (dans ? 0.2 : 0) + hasard() * 1.8; if (w > note) { note = w; best = b; } }
      if (best < 0) break; arcs.push(best); a = best; l += R.L[a >> 1]; } return l > 60 ? arcs : null;
  }
  const debut = a => (a & 1 ? R.L[a >> 1] : 0), fin = a => (a & 1 ? 0 : R.L[a >> 1]);

  // ── apparition hors de vue ──
  function visible(x, y) { const S = J.joueur, d = Math.hypot(x - S.x, y - S.y); if (d > (q.tactile ? 260 : 330)) return false; const c = J.auto.regard ? J.auto.regard.cap : S.cap, a = Math.abs(tour(Math.atan2(y - S.y, x - S.x) - c)); return d < 60 || a < 1.0; }
  function nait() {
    const S = J.joueur, g = R.grille, av = S.v * (J.auto.rapide ? 2.5 : 1), cx = S.x + Math.cos(S.cap) * av, cy = S.y + Math.sin(S.cap) * av;
    for (let essai = 0; essai < 14; essai++) {
      const an = hasard() * 6.283, d = (premier ? 30 : 70) + Math.sqrt(hasard()) * (portee - 80), x = cx + Math.cos(an) * d, y = cy + Math.sin(an) * d, i = Math.floor((x - g.x0) / g.CASE), j = Math.floor((y - g.y0) / g.CASE); if (i < 0 || j < 0 || i >= g.nc || j >= g.nl) continue;
      const k = j * g.nc + i, n = g.G0[k + 1] - g.G0[k]; if (!n) continue; let e = -1, note = -1; for (let u = 0; u < 5; u++) { const f = g.G[g.G0[k] + Math.floor(hasard() * n)]; if (!praticable(f) || R.nat[f] === 4 || R.L[f] < 12) continue; const w = [0, 6, 5, 4, 2.2, 0.6][R.imp[f]] * (0.4 + hasard()) * Math.min(1, R.L[f] / 60); if (w > note) { note = w; e = f; } }
      if (e < 0) continue; const genre = tire(R.larg[e] >= 56 && R.imp[e] <= 4), sens = R.sens[e] === 1 ? (hasard() < 0.5 ? 0 : 1) : R.sens[e] === 2 ? 0 : 1, a = 2 * e + sens, arcs = errance(a, 650, genre.large); if (!arcs) continue;
      const F = construitFil(R, arcs, { s0: debut(a), s1: fin(arcs[arcs.length - 1]), gare: false }); if (!F || F.longueur < 60) continue;
      const s = hasard() * Math.min(R.L[e], F.longueur - 50), p = lit(F, s, {}); if (Math.hypot(p.x - S.x, p.y - S.y) < (premier ? 25 : 60) || (!premier && visible(p.x, p.y))) continue; const b = J.monde.blocEn(p.x, p.y); if (!b || !b.pret) continue;
      if (V.some(o => Math.hypot(o.x - p.x, o.y - p.y) < 14 + o.long / 2)) continue; const zn = R.Z[R.A[e]] + (R.Z[R.B[e]] - R.Z[R.A[e]]) * 0.5;
      V.push({ n: suivant++, genre, couleur: genre.id === 'bus' ? 0xf0f0f0 : TEINTES[Math.floor(hasard() * TEINTES.length)], F, s, v: p.v * 0.8, a: 0, dep: 0, pente: 0, ecart: 0, long: genre.long, larg: genre.larg, x: p.x, y: p.y, z: J.monde.hauteurEn(p.x, p.y, R.niv[e] ? zn : undefined), cap: p.cap, tangage: 0, fige: 0, passe: 0, age: 0, rythme: 0.88 + hasard() * 0.2 }); return true;
    } return false;
  }
  function tire(large) { const L = GENRES.filter(g => large || !g.large); let t = hasard() * L.reduce((s, g) => s + g.part, 0); for (const g of L) if ((t -= g.part) <= 0) return g; return L[0]; }

  // Prolonge le trajet d'un véhicule qui arrive au bout du sien
  function prolonge(o) {
    const F = o.F, d = F.arcs[F.arcs.length - 1], suite = errance(d, 600, o.genre.large); if (!suite || suite.length < 2) return false; const k = Math.max(0, F.rang[Math.min(F.n - 1, Math.floor(o.s / DS))] - 1), arcs = F.arcs.slice(k).concat(suite.slice(1)), G = construitFil(R, arcs, { s0: k ? debut(arcs[0]) : F.s0, s1: fin(arcs[arcs.length - 1]), gare: false }); if (!G) return false;
    let best = { d: 1e9 }; for (let s = 0; s < Math.min(G.longueur, 900); s += 60) { const r = projetteFil(G, o.x, o.y, s, 45); if (r.d < best.d) best = r; } if (best.d > 5) return false; o.F = G; o.s = best.s; o.dep = best.lateral; return true;
  }

  // ── qui est devant ? Sert au trafic et au pilote automatique du joueur ──
  function gene(F, s, moi, long, loin, x, y, cap) {
    let ecart = Infinity, v = 0, qui = null; const S = J.joueur, voit = (o, ox, oy, oc, ov, ol) => { const dx = ox - x, dy = oy - y, d = Math.hypot(dx, dy); if (d > loin + ol || dx * Math.cos(cap) + dy * Math.sin(cap) < -2) return;
      const r = projetteFil(F, ox, oy, s + loin / 2, loin / 2 + 6); if (r.s < s) return; const c = Math.cos(oc - F.cap[Math.min(F.n - 1, Math.max(0, Math.round(r.s / DS)))]), lim = c > 0.7 ? 1.65 : c < -0.7 ? 1.2 : ol / 2 * Math.sqrt(1 - c * c) + 1.1; if (Math.abs(r.lateral) > lim) return;
      const e = r.s - s - long / 2 - (Math.abs(c) > 0.7 ? ol / 2 : 1.2); if (e < ecart) { ecart = e; v = ov * Math.max(0, c); qui = o; } };
    for (const o of V) if (o !== moi) voit(o, o.x, o.y, o.cap, o.v, o.long); if (moi && S.mode === 'voiture') voit(S, S.x, S.y, S.cap, S.v, 4.4); if (pietons) for (const p of pietons.liste) if (p.dehors) voit(p, p.x, p.y, p.cap, 0, 0.8);
    return qui ? { ecart, v, vehicule: qui } : null;
  }
  T.devant = (F, s, loin) => { const S = J.joueur; return gene(F, s, null, 4.4, Math.min(loin, 140), S.x, S.y, S.cap); };

  // Cédez-le-passage et entrées de rond-point : distance jusqu'à la ligne si quelqu'un arrive, sinon Infinity
  T.cede = (F, s, v, moi, dt = 0.016) => {
    for (const c of F.cede) { const d = c.s - s; if (d < -1.5) continue; if (d > 28) break; const cle = moi || T; if (cle.cedeA === c && cle.cedeT > 7) continue; let pris = false; const S = J.joueur, me = moi || S;
      const voit = (x, y, cap, vit, o) => { if (pris || o === me) return; const dx = c.x - x, dy = c.y - y, l = Math.hypot(dx, dy); if (l > 7 + vit * 2.4 || l > 32) return; const vers = (dx * Math.cos(cap) + dy * Math.sin(cap)) / (l || 1); if (l > 5 && vers < 0.25) return; const memeRoute = Math.cos(cap - me.cap) > 0.75 && Math.hypot(x - me.x, y - me.y) < 25 && l >= d - 3; if (memeRoute) return; if (vit < 0.4 && l > 5) return; pris = true; };
      for (const o of V) if (o !== moi) voit(o.x, o.y, o.cap, o.v, o); if (moi && S.mode === 'voiture') voit(S.x, S.y, S.cap, S.v, S);
      if (pris) { if (cle.cedeA !== c) { cle.cedeA = c; cle.cedeT = 0; } if (v < 0.4) cle.cedeT += dt; return Math.max(0.3, d); } return Infinity; }
    return Infinity;
  };
  T.ecarte = (x, y, r = 25) => { for (const o of V) if (Math.hypot(o.x - x, o.y - y) < r) o.range = 9; };
  T.proche = (x, y, r = 30) => V.filter(o => Math.hypot(o.x - x, o.y - y) < r);
  // Un véhicule touche-t-il un rectangle (long, larg) posé en x, y ?
  T.touche = (x, y, cap, long = 4.2, larg = 1.75) => { const c = Math.cos(cap), s = Math.sin(cap); for (const o of V) { const dx = o.x - x, dy = o.y - y; if (Math.abs(dx) + Math.abs(dy) > 16 || (o.z !== undefined && Math.abs(o.z - J.joueur.z) > 3)) continue; const co = Math.abs(Math.cos(o.cap - cap)), so = Math.abs(Math.sin(o.cap - cap)); if (Math.abs(dx * c + dy * s) < (long + o.long * co + o.larg * so) / 2 && Math.abs(-dx * s + dy * c) < (larg + o.larg * co + o.long * so) / 2) return o; } return null; };

  // ── un véhicule, à chaque image ──
  function avance(o, dt, t) {
    const S = J.joueur, F = o.F, p = lit(F, o.s, r0), vT = Math.max(1.5, Math.min(p.v, lit(F, o.s + o.v * 0.4, {}).v) * o.genre.v * o.rythme), acc = o.genre.acc; let a = acc * (1 - (o.v / vT) ** 2) ; if (o.v > vT) a = Math.max(-3, (vT - o.v) * 1.5);
    const idm = (ecart, vd) => acc * (1 - (o.v / vT) ** 4 - (Math.max(1.8, 2.2 + o.v * 1.3 + o.v * (o.v - vd) / (2 * Math.sqrt(acc * 2.5))) / Math.max(0.3, ecart)) ** 2);
    if (o.fige <= 0) { const g = gene(F, o.s, o, o.long, Math.max(16, o.v * 3.2 + 8), o.x, o.y, o.cap); if (g) { a = Math.min(a, idm(g.ecart, g.v)); o.bloque = o.v < 0.3 ? (o.bloque || 0) + dt : 0; if (o.bloque > 7 && g.vehicule !== S) { o.fige = 3; o.bloque = 0; } } else o.bloque = 0;
      const c = T.cede(F, o.s, o.v, o, dt); if (c !== Infinity) a = Math.min(a, idm(c, 0));
      for (const f of F.arrets) { const d = f.s - o.s; if (f.type !== 0 || d < 0) continue; if (d > 60) break; if (T.feu(f.x, f.y, F.cap[Math.min(F.n - 1, Math.round(f.s / DS))], t) !== 'vert' && d > o.v * o.v / 7 - 2) a = Math.min(a, idm(d, 0)); break; } } else o.fige -= dt;
    // se range à droite quand le joueur arrive vite derrière, ou pour laisser passer
    if (o.range > 0) o.range -= dt; const derriere = J.auto.actif && J.auto.rapide && Math.cos(S.cap - o.cap) > 0.2 && (o.x - S.x) * Math.cos(S.cap) + (o.y - S.y) * Math.sin(S.cap) > -12; const e = p.arc >> 1, bord = derriere || o.range > 0 ? -(R.larg[e] / 20 + 1.25 - borne(R.larg[e] / 40, 0.3, 4)) : 0; if (bord) a = Math.min(a, (6 - o.v) * 1.2);
    o.a += borne(a - o.a, -14 * dt, 5 * dt); o.v = Math.max(0, o.v + o.a * dt); if (!o.v && o.a < 0) o.a = 0; const ds = o.v * dt; o.s += ds; const l = Math.max(5, o.v * 0.9); o.pente += (-2 / l * o.pente - (o.dep - bord) / (l * l)) * ds; o.pente = borne(o.pente, -0.45, 0.45); o.dep += o.pente * ds; if (o.choc) { o.choc *= Math.exp(-dt * 4); o.dep += o.choc * dt; if (Math.abs(o.choc) < 0.05) o.choc = 0; }
    lit(F, o.s, r0); const c = capMoyen(F, o.s - o.long * 0.3, o.s + o.long * 0.3); o.x = r0.x - Math.sin(r0.cap) * o.dep; o.y = r0.y + Math.cos(r0.cap) * o.dep; o.cap = c + Math.atan(o.pente); o.age += dt;
    if (++o.passe % (Math.hypot(o.x - S.x, o.y - S.y) < 160 ? 1 : 4) === 0 || o.z === undefined) { const z = J.monde.hauteurEn(o.x, o.y, o.z), h = o.long * 0.35, av = J.monde.hauteurEn(o.x + Math.cos(o.cap) * h, o.y + Math.sin(o.cap) * h, z), ar = J.monde.hauteurEn(o.x - Math.cos(o.cap) * h, o.y - Math.sin(o.cap) * h, z); o.z = o.z === undefined ? z : o.z + (z - o.z) * Math.min(1, dt * 14); o.tangage += (borne(Math.atan2(av - ar, 2 * h), -0.3, 0.3) - o.tangage) * Math.min(1, dt * 8); }
  }
  function choc() { const S = J.joueur; if (S.mode !== 'voiture') return; const o = T.touche(S.x, S.y, S.cap); if (!o) return; const lat = -(S.x - o.x) * -Math.sin(o.cap) - (S.y - o.y) * Math.cos(o.cap), f = Math.min(6, Math.abs(S.v - o.v * Math.cos(S.cap - o.cap)));
    o.choc = (lat >= 0 ? 1 : -1) * (1 + f * 0.5); o.v *= 0.6; o.range = Math.max(o.range || 0, 3); if (f > 1.5 && !(o.dernierChoc > performance.now())) { o.dernierChoc = performance.now() + 1500; J.bus.emet('choc', { force: Math.min(1, f / 10), vehicule: o.genre.id }); } }

  T.maj = (dt, t) => {
    if (!R || !T.actif) return; const S = J.joueur, but = nombre();
    for (let i = V.length - 1; i >= 0; i--) { const o = V[i], d = Math.hypot(o.x - S.x, o.y - S.y), devant = (o.x - S.x) * Math.cos(S.cap) + (o.y - S.y) * Math.sin(S.cap); if (d > portee + 60 + S.v * 2.6 || (devant < 0 && d > 170 && !visible(o.x, o.y)) || (V.length > but && !visible(o.x, o.y) && d > 80)) { V.splice(i, 1); continue; }
      const b = J.monde.blocEn(o.x, o.y); if (!b || !b.pret) { V.splice(i, 1); continue; }
      if (o.F.longueur - o.s < 45 && !prolonge(o)) { if (!visible(o.x, o.y) || o.F.longueur - o.s < 3) { V.splice(i, 1); continue; } } avance(o, dt, t); }
    if (t > prochain && V.length < but) { prochain = t + (S.v > 40 ? 60 : 120); if (premier) { for (let k = 0; k < but && V.length < but; k++) nait(); premier = false; } else nait(); }
    choc(); if (pietons) pietons.maj(dt, t); if (trains) trains.maj(dt, t); if (affichage) affichage.maj(V);
  };
  J.bus.ecoute('teleport', () => { V.length = 0; premier = true; if (pietons) pietons.vide(); });
}

// ── feux tricolores : un cycle commun par carrefour, calculé et non stocké, pour que l'affichage et les conducteurs voient la même chose ──
function feux() {
  const axes = new Map(), VERT = 11, ORANGE = 2.5, ROUGE = 1.5, CYCLE = 2 * (VERT + ORANGE + ROUGE);
  return { feu(x, y, cap, t = performance.now()) { const i = Math.floor(x / 45), j = Math.floor(y / 45); let k = null; for (let a = -1; a <= 1 && !k; a++) for (let b = -1; b <= 1; b++) { const c = axes.get((i + a) * 1e6 + j + b); if (c && Math.hypot(c.x - x, c.y - y) < 45) { k = c; break; } } if (!k) { k = { x, y, cap }; axes.set(i * 1e6 + j, k); }
    const dec = Math.abs(Math.sin(k.x * 0.013 + k.y * 0.017)) * CYCLE, u = (t / 1000 + dec) % CYCLE, moitie = Math.abs(Math.cos(cap - k.cap)) > 0.7 ? u : (u + CYCLE / 2) % CYCLE; return moitie < VERT ? 'vert' : moitie < VERT + ORANGE ? 'orange' : 'rouge'; } };
}
export const maj = (J, dt, t) => J.trafic?.maj?.(dt, t);
