// Modèles de végétation, fabriqués au démarrage : troncs, branches et bouquets de feuilles (cases de l'atlas feuilles.jpg).
// Chaque modèle tient dans un gabarit de hauteur 1 et de largeur 1 : l'instance donne la vraie hauteur et la vraie largeur.
import * as THREE from 'three';

// cases de l'atlas (v2/generateur/nature_feuillage.py)
const F = { feuillu: 0, chene: 1, platane: 2, olivier: 3, pin: 4, sapin: 5, cypres: 6, palme: 7, vigne: 8, longue: 9, fruitier: 10, buisson: 11, herbe: 12, canne: 13, seche: 14, ecorce: 15 };
const hasard = g => { let s = g * 48271 % 2147483647 || 1; return (a = 0, b = 1) => { s = s * 48271 % 2147483647; return a + (b - a) * s / 2147483647; }; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Accumulateur de triangles : position, normale, coordonnées dans l'atlas, teinte, et couple (souplesse au vent, rang de la carte dans le fondu). */
class Forme {
  constructor(graine) { this.p = []; this.n = []; this.u = []; this.c = []; this.s = []; this.k = []; this.i = []; this.r = hasard(graine); this.nb = 0; this.grain = .5; }
  sommet(p, n, u, v, c, s, coin) { this.p.push(p.x, p.y, p.z); coin ? this.k.push(coin.x, coin.y, coin.z) : this.k.push(0, 0, 0); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); this.s.push(s, this.grain); return this.nb++; }
  uv(t, u, v) { const m = 0.004; return [((t % 4) + m + u * (1 - 2 * m)) / 4, 1 - ((t / 4 | 0) + 1 - m - v * (1 - 2 * m)) / 4]; }

  /** Carte de feuillage : centre c, axes a (droite) et b (haut) en demi-largeurs, normale douce n.
   *  libre : la carte garde ses proportions quand l'arbre est étiré (échelle uniforme, racine de largeur x hauteur). */
  carte(c, a, b, n, tuile, teinte, souple, libre) {
    this.grain = this.r(.02, .98);                                  // chaque carte apparaît et disparaît à son tour : pas de trame de points dans les fondus
    const k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const e = V(a.x * x + b.x * y, a.y * x + b.y * y, a.z * x + b.z * y), q = libre ? c : c.clone().add(e), [u, v] = this.uv(tuile, (x + 1) / 2, (y + 1) / 2);
      const nn = n.clone().addScaledVector(a, x * .9 / (a.length() + 1e-6) * .35).addScaledVector(b, y * .35 / (b.length() + 1e-6)).normalize(); return this.sommet(q, nn, u, v, teinte, souple, libre && e); });
    this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); this.grain = .5;
  }

  /** Cylindre effilé le long d'une ligne de points, écorce répétée en hauteur. */
  tige(pts, r0, r1, cotes, teinte, souple = 0) {
    const anneaux = pts.map((p, k) => { const t = k / (pts.length - 1), r = r0 + (r1 - r0) * t, d = (pts[Math.min(k + 1, pts.length - 1)].clone().sub(pts[Math.max(k - 1, 0)])).normalize(), x = Math.abs(d.y) > .9 ? V(1, 0, 0) : V(0, 1, 0), e = x.clone().cross(d).normalize(), f = d.clone().cross(e);
      return Array.from({ length: cotes + 1 }, (_, j) => { const a = j / cotes * 6.2832, n = e.clone().multiplyScalar(Math.cos(a)).addScaledVector(f, Math.sin(a)), [u, v] = this.uv(F.ecorce, j / cotes, k % 2); return this.sommet(p.clone().addScaledVector(n, r), n, u, v, teinte, souple * t); }); });
    for (let k = 0; k + 1 < anneaux.length; k++) for (let j = 0; j < cotes; j++) { const a = anneaux[k][j], b = anneaux[k][j + 1], c = anneaux[k + 1][j + 1], d = anneaux[k + 1][j]; this.i.push(a, b, c, a, c, d); }
  }

  /** Bouquet : cartes réparties à la surface d'une boule aplatie (centre, rayons), normales sphériques pour un feuillage doux. */
  bouquet(c, rx, ry, nb, taille, tuile, o) {
    const r = this.r;
    for (let k = 0; k < nb; k++) {
      const y = 1 - 2 * (k + .5) / nb, a = k * 2.39996 + r(0, .8), m = Math.sqrt(1 - y * y), d = V(Math.cos(a) * m, y, Math.sin(a) * m), s = r(.62, .95);
      const p = V(c.x + d.x * rx * s, c.y + d.y * ry * s, c.z + d.z * rx * s), haut = o.centre ? p.clone().sub(o.centre) : d.clone(); haut.y *= o.aplat || 1; haut.normalize();
      const n = d.clone().multiplyScalar(.55).add(haut).normalize(); n.y += .18; n.normalize();
      const face = d.clone().add(V(r(-.6, .6), r(-.5, .6), r(-.6, .6))).normalize(), ref = Math.abs(face.y) > .93 ? V(1, 0, 0) : V(0, 1, 0), e = ref.clone().cross(face).normalize(), f = face.clone().cross(e), t = r(0, 6.283), ta = taille * r(.8, 1.2);
      const dr = e.clone().multiplyScalar(Math.cos(t)).addScaledVector(f, Math.sin(t)).multiplyScalar(ta), ht = f.clone().multiplyScalar(Math.cos(t)).addScaledVector(e, -Math.sin(t)).multiplyScalar(ta * (o.etire || 1));
      const ao = o.bas + (1 - o.bas) * Math.min(1, Math.max(0, (p.y - o.y0) / (o.y1 - o.y0)) * .7 + .3 * (d.y * .5 + .5) + .1), j = r(.92, 1.08), q = o.fleurs && r() < o.fleurs[3] ? o.fleurs : [1, 1, 1];
      this.carte(p, dr, ht, n, tuile, [ao * j * q[0], ao * q[1], ao * (2 - j) * q[2]], o.souple ?? .6, true);
    }
  }

  geometrie() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('teinte', f(this.c, 3)); g.setAttribute('souple', f(this.s, 2)); g.setAttribute('coin', f(this.k, 3));
    g.setIndex(this.i); g.userData.partage = true; return g;
  }
}

/** Arbre à couronne ronde : tronc, charpentières, lobes de feuillage. `q` : 1 de près, 0 à moyenne distance. */
function rond(q, graine, o) {
  const f = new Forme(graine), r = f.r, { base, large = .5, lobes, tuile, carte, tronc, bois } = o, h = 1 - base, c0 = V(0, base + h * (o.coeur || .5), 0), nl = q ? lobes : Math.min(lobes, 5);
  const L = [];
  for (let k = 0; k < nl; k++) { const y = o.plat ? r(-.1, .25) : -.55 + 1.35 * (k + .5) / nl, a = k * 2.39996 + r(0, .6), m = Math.sqrt(Math.max(.05, 1 - Math.min(1, y * y))) * r(.72, 1) * (o.creux || .58), s = r(.85, 1.15);
    L.push({ c: V(Math.cos(a) * m * large, c0.y + y * h * .32, Math.sin(a) * m * large), rx: large * o.lobe * s, ry: h * .5 * o.lobe * s * (o.plat || 1) }); }
  if (o.dessus !== 0) L.push({ c: V(r(-.05, .05), 1 - h * .5 * o.lobe * (o.plat || 1), r(-.05, .05)), rx: large * o.lobe, ry: h * .5 * o.lobe * (o.plat || 1) });
  const pied = V(0, -.04, 0), fourche = V(r(-.03, .03) + (o.penche || 0), base * .92, r(-.03, .03));
  f.tige(q ? [pied, V(fourche.x * .3 + r(-.015, .015), base * .45, fourche.z * .3), fourche] : [pied, fourche], tronc * 1.25, tronc * .8, q ? 7 : 4, bois);
  if (q) for (const l of L) { const m = fourche.clone().lerp(l.c, .5); m.y -= .02; f.tige([fourche, m, l.c], tronc * .5, tronc * .16, 4, bois, .3); }
  const nb = Math.round((q ? o.cartes : o.cartes * .24) / L.length), t = carte * (q ? 1 : 1.75);
  for (const l of L) f.bouquet(l.c, l.rx, l.ry, Math.max(q ? 6 : 3, nb), t, tuile, { centre: c0, y0: base, y1: 1, bas: o.ombre || .42, aplat: 1, etire: o.etire, fleurs: o.fleurs, souple: o.souple });
  return f.geometrie();
}

/** Buisson posé au sol. */
function buisson(q, graine, o) {
  const f = new Forme(graine), nb = q ? o.cartes : Math.ceil(o.cartes * .4);
  for (let k = 0; k < o.lobes; k++) { const a = k * 2.4 + f.r(0, 1), m = o.lobes > 1 ? .26 : 0; f.bouquet(V(Math.cos(a) * m, .42 + f.r(-.06, .1), Math.sin(a) * m), .5 - m * .75, .46, Math.ceil(nb / o.lobes), o.carte * (q ? 1 : 1.4), o.tuile, { centre: V(0, .15, 0), y0: 0, y1: 1, bas: .38, fleurs: o.fleurs, souple: .35 }); }
  return f.geometrie();
}

/** Conifère en étages : branches plates qui retombent, de plus en plus courtes vers la cime. */
function etages(q, graine, o) {
  const f = new Forme(graine), r = f.r, n = q ? o.etages : Math.ceil(o.etages * .5), par = q ? o.par : Math.ceil(o.par * .75);
  f.tige([V(0, -.03, 0), V(0, .5, 0), V(0, .97, 0)], o.tronc, .004, q ? 6 : 4, o.bois);
  for (let k = 0; k < n; k++) { const t = k / n, y = o.base + (1 - o.base) * t, R = .5 * Math.pow(1 - t, o.profil) * r(.88, 1.06) + .02;
    for (let j = 0; j < par; j++) { const a = (j + (k % 2) * .5 + r(-.15, .15)) / par * 6.283, L = R * r(.85, 1.1), pente = o.pente * (1 - t * .8), d = V(Math.cos(a), -pente, Math.sin(a)).normalize(), l = V(-Math.sin(a), 0, Math.cos(a)), c = V(0, y + .02, 0).addScaledVector(d, L * .52), n = V(Math.cos(a) * .75, .75, Math.sin(a) * .75).normalize(), ao = .5 + .5 * t + r(-.05, .05);
      f.carte(c, d.clone().multiplyScalar(L * .54), l.clone().multiplyScalar(L * (o.largeur || .55)).add(V(0, r(-.02, .02), 0)), n, o.tuile, [ao, ao, ao], .5); } }
  for (let j = 0; j < 2; j++) { const a = j * 1.57; f.carte(V(0, .93, 0), V(0, .09, 0), V(Math.cos(a) * .05, 0, Math.sin(a) * .05), V(Math.cos(a), .6, Math.sin(a)).normalize(), o.tuile, [1, 1, 1], .6); }
  return f.geometrie();
}

/** Colonne (cyprès, peuplier d'Italie). */
function colonne(q, graine, o) {
  const f = new Forme(graine), r = f.r, n = q ? o.cartes : Math.ceil(o.cartes * .3), k = q ? 1 : 1.6;
  f.tige([V(0, -.03, 0), V(0, .3, 0)], o.tronc, o.tronc * .7, q ? 6 : 4, o.bois);
  for (let i = 0; i < n; i++) { const t = (i + .5) / n, y = o.base + (1 - o.base) * t * .93, a = i * 2.39996, R = .5 * Math.min(1, Math.pow(Math.sin(Math.PI * Math.min(1, .14 + t * .86)), .62)) * .72, d = V(Math.cos(a), 0, Math.sin(a)); if (o.libre) { const g = o.carte * k * r(.8, 1.15), w = r(0, 6.28), e = V(-d.z, 0, d.x), t2 = .5 + .5 * t; f.carte(V(d.x * R, y, d.z * R), e.clone().multiplyScalar(Math.cos(w) * g).add(V(0, Math.sin(w) * g, 0)), e.clone().multiplyScalar(-Math.sin(w) * g).add(V(0, Math.cos(w) * g, 0)), V(d.x, .3, d.z).normalize(), o.tuile, [t2, t2, t2], .5, true); continue; }
    const h = o.haut * k * r(.85, 1.15), l = o.carte * k * (.55 + .45 * R / .36), v = a + 1.57 + r(-.4, .4), ao = .55 + .45 * t;
    f.carte(V(d.x * R, Math.min(y, 1 - h * .8), d.z * R), V(Math.cos(v) * l, 0, Math.sin(v) * l), V(-d.x * .1, h, -d.z * .1), V(d.x, .25, d.z).normalize(), o.tuile, [ao, ao, ao], .35); }
  return f.geometrie();
}

function palmier(q, graine) {
  const f = new Forme(graine), r = f.r, bois = [.95, .85, .7], n = q ? 26 : 13; f.tige([V(0, -.03, 0), V(.012, .35, 0), V(0, .74, 0)], .05, .04, q ? 8 : 5, bois); f.tige([V(0, .7, 0), V(0, .77, 0)], .06, .05, q ? 8 : 5, [.8, .75, .5]);
  for (let k = 0; k < n; k++) { const t = k / n, a = k * 2.39996, mont = 1.15 - 1.75 * t + r(-.1, .1), L = .5 * r(.92, 1.05), seg = q ? 4 : 2, l = V(-Math.sin(a), 0, Math.cos(a)), P = []; let p = V(0, .76, 0), an = mont;
    for (let s = 0; s <= seg; s++) { P.push(p.clone()); p.add(V(Math.cos(a) * Math.cos(an) * L / seg * 1.05, Math.sin(an) * L / seg * .62, Math.sin(a) * Math.cos(an) * L / seg * 1.05)); an -= (1.5 + .3 * t) / seg; }
    const idx = P.map((c, s) => { const u = s / seg, lg = .13, ao = (.62 + .38 * (1 - t)) * (.8 + .2 * u), nn = V(Math.cos(a) * .3, 1, Math.sin(a) * .3).normalize(), tt = t > .9 ? [1.25 * ao, ao * .95, ao * .7] : [ao, ao, ao]; return [-1, 1].map(w => { const [uu, vv] = f.uv(F.palme, u, (w + 1) / 2), q2 = c.clone().addScaledVector(l, w * lg); q2.y -= .012 * u; return f.sommet(q2, nn, uu, vv, tt, .3 + .7 * u); }); });
    for (let s = 0; s < seg; s++) f.i.push(idx[s][0], idx[s + 1][0], idx[s + 1][1], idx[s][0], idx[s + 1][1], idx[s][1]); }
  return f.geometrie();
}

/** Touffe : cartes verticales croisées, posées au sol. */
function touffe(graine, tuile, n, o = {}) {
  const f = new Forme(graine);
  for (let k = 0; k < n; k++) { const a = Math.PI * k / n + f.r(-.2, .2), d = n > 2 ? .16 : 0, c = V(Math.cos(a + 1.57) * d * (k % 2 ? 1 : -1), .5, Math.sin(a + 1.57) * d * (k % 2 ? 1 : -1)), b0 = f.nb; f.carte(c, V(Math.cos(a) * .5, 0, Math.sin(a) * .5), V(0, .5, 0), V(0, 1, 0), tuile, [1, 1, 1], 0);
    for (let j = 0; j < 4; j++) { const h = j > 1; f.s[(b0 + j) * 2] = h ? (o.souple ?? 1) : 0; for (let e = 0; e < 3; e++) f.c[(b0 + j) * 3 + e] = h ? 1 : (o.pied ?? .62); f.n[(b0 + j) * 3] = 0; f.n[(b0 + j) * 3 + 1] = 1; f.n[(b0 + j) * 3 + 2] = 0; } }
  return f.geometrie();
}

/** Pied de vigne palissé : l'instance donne la longueur du tronçon (largeur, le long de x) et la hauteur. */
function vigne(q, graine) {
  const f = new Forme(graine), r = f.r, t = (x, y) => { const a = .62 + .42 * y; return [a * r(.95, 1.05), a, a * .95]; };
  if (q) { f.tige([V(-.02, -.05, 0), V(.03, .2, .01), V(0, .46, 0)], .035, .02, 4, [.62, .52, .42]);
    for (let k = 0; k < 7; k++) { const x = -.42 + .84 * (k + .5) / 7, y = .66 + r(-.12, .12), z = r(-.1, .1), a = r(-.45, .45), s = r(.19, .25); f.carte(V(x, y, z), V(Math.cos(a) * s, 0, Math.sin(a) * s), V(0, s * 1.05, r(-.05, .05)), V(z * 3, .75, k % 2 ? .6 : -.6).normalize(), F.vigne, t(x, y), .3); }
    for (let k = 0; k < 3; k++) f.carte(V(-.33 + .33 * k, .84, r(-.05, .05)), V(.17, 0, 0), V(0, .13, .11), V(0, 1, .2), F.vigne, [1.04, 1.04, 1], .4); }
  else { for (let k = 0; k < 4; k++) f.carte(V(-.375 + .25 * k, .62, (k % 2 - .5) * .12), V(.19, 0, 0), V(0, .36, 0), V(0, .7, k % 2 ? .7 : -.7).normalize(), F.vigne, [.9, .9, .88], .1); f.carte(V(0, .86, 0), V(.5, 0, 0), V(0, 0, .16), V(0, 1, 0), F.vigne, [1, 1, .96], .1); }
  return f.geometrie();
}

/** Rocher arrondi : boule bosselée, coordonnées pour la texture de roche répétée. */
function rocher(graine) {
  const g = new THREE.IcosahedronGeometry(.5, 2), p = g.attributes.position, f = new Forme(graine), r = f.r, ondes = Array.from({ length: 6 }, () => [V(r(-1, 1), r(-1, 1), r(-1, 1)).multiplyScalar(7), r(0, 6)]);
  const b = v => { const d = v.clone().normalize(); let k = 1; for (const [w, h] of ondes) k += .055 * Math.sin(d.dot(w) + h); d.multiplyScalar(.5 * k); d.y = d.y * .8 + .22; return d; };
  for (let i = 0; i < p.count; i += 3) { const t = [0, 1, 2].map(j => b(V(p.getX(i + j), p.getY(i + j), p.getZ(i + j)))), n = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).normalize(); const k = t.map(q => { const m = q.clone().sub(V(0, .22, 0)).normalize().multiplyScalar(1.2).add(n).normalize(), a = .72 + .5 * Math.max(0, q.y); return f.sommet(q, m, q.x * .7 + q.z * .35, q.y * .8 + q.z * .6, [1.28 * a, 1.24 * a, 1.16 * a], 0); }); f.i.push(...k); }
  return f.geometrie();
}

const gris = [.95, .95, .98], brun = [.85, .8, .76], pale = [1.45, 1.5, 1.5], rouge = [1.15, .8, .62];
/** Essences, dans l'ordre du générateur (nature_arbres.py). Largeur / hauteur type : sert à photographier l'imposteur. */
export const ESSENCES = [
  { nom: 'feuillu', forme: .8, fait: q => rond(q, 11, { base: .2, lobes: 8, lobe: .62, tuile: F.feuillu, carte: .15, cartes: 190, tronc: .022, bois: brun }) },
  { nom: 'chêne vert', forme: .85, fait: q => rond(q, 12, { base: .17, lobes: 9, lobe: .6, tuile: F.chene, carte: .145, cartes: 200, tronc: .026, bois: gris, ombre: .4 }) },
  { nom: 'chêne liège', forme: .9, fait: q => rond(q, 13, { base: .25, lobes: 7, lobe: .55, creux: .7, tuile: F.chene, carte: .15, cartes: 160, tronc: .036, bois: rouge }) },
  { nom: 'platane', forme: .8, fait: q => rond(q, 14, { base: .27, lobes: 10, lobe: .56, tuile: F.platane, carte: .14, cartes: 210, tronc: .027, bois: pale }) },
  { nom: 'olivier', forme: 1, fait: q => rond(q, 15, { base: .26, lobes: 7, lobe: .55, creux: .68, tuile: F.olivier, carte: .17, cartes: 150, tronc: .05, bois: gris, penche: .05, ombre: .5 }) },
  { nom: 'pin d’Alep', forme: .7, fait: q => rond(q, 16, { base: .38, lobes: 8, lobe: .5, creux: .72, tuile: F.pin, carte: .15, cartes: 150, tronc: .021, bois: rouge, penche: .04 }) },
  { nom: 'pin parasol', forme: 1, fait: q => rond(q, 17, { base: .55, lobes: 10, lobe: .46, creux: .82, plat: .95, coeur: .55, tuile: F.pin, carte: .13, cartes: 190, tronc: .024, bois: rouge }) },
  { nom: 'cyprès', forme: .2, fait: q => colonne(q, 18, { base: .03, cartes: 64, carte: .34, haut: .085, tuile: F.cypres, tronc: .06, bois: gris }) },
  { nom: 'palmier', forme: .7, fait: q => palmier(q, 19) },
  { nom: 'sapin', forme: .4, fait: q => etages(q, 20, { base: .06, etages: 15, par: 9, profil: .85, pente: .42, tuile: F.sapin, tronc: .035, bois: gris }) },
  { nom: 'pin à crochets', forme: .5, fait: q => rond(q, 21, { base: .16, lobes: 9, lobe: .5, creux: .5, tuile: F.pin, carte: .15, cartes: 150, tronc: .026, bois: gris, ombre: .4 }) },
  { nom: 'hêtre', forme: .7, fait: q => rond(q, 22, { base: .2, lobes: 9, lobe: .6, tuile: F.feuillu, carte: .13, cartes: 210, tronc: .02, bois: pale }) },
  { nom: 'peuplier', forme: .35, fait: q => colonne(q, 23, { base: .12, cartes: 130, carte: .15, libre: true, tuile: F.feuillu, tronc: .05, bois: pale }) },
  { nom: 'fruitier', forme: 1, fait: q => rond(q, 24, { base: .24, lobes: 6, lobe: .58, creux: .62, tuile: F.fruitier, carte: .17, cartes: 130, tronc: .034, bois: brun, ombre: .5 }) },
  { nom: 'eucalyptus', forme: .6, fait: q => rond(q, 25, { base: .32, lobes: 9, lobe: .45, creux: .75, tuile: F.longue, carte: .13, cartes: 150, tronc: .02, bois: pale, etire: 1.25, souple: .9 }) },
  { nom: 'mimosa', forme: .9, fait: q => rond(q, 26, { base: .24, lobes: 8, lobe: .55, tuile: F.longue, carte: .15, cartes: 150, tronc: .024, bois: gris, fleurs: [1.75, 1.45, .35, .4] }) },
  { nom: 'buisson', forme: 1.1, fait: q => buisson(q, 27, { lobes: 3, cartes: 54, carte: .25, tuile: F.chene }) },
  { nom: 'canne', forme: .8, fait: q => touffe(28, F.canne, q ? 6 : 3, { souple: .5, pied: .5 }) },
  { nom: 'laurier-rose', forme: 1.1, fait: q => buisson(q, 29, { lobes: 3, cartes: 60, carte: .25, tuile: F.fruitier, fleurs: [2.1, .8, 2.3, .34] }) },
];
/** Petite végétation posée seulement près du joueur. */
export const PETITS = {
  vigne: () => vigne(1, 31), rang: () => vigne(0, 32), herbe: () => touffe(33, F.herbe, 2), seche: () => touffe(34, F.seche, 2),
  romarin: () => buisson(1, 35, { lobes: 1, cartes: 14, carte: .36, tuile: F.buisson }), genet: () => buisson(1, 36, { lobes: 1, cartes: 14, carte: .34, tuile: F.buisson, fleurs: [2.3, 1.9, .5, .5] }), rocher: () => rocher(37),
};
