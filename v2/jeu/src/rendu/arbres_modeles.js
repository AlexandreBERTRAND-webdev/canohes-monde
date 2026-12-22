// Modèles de végétation, fabriqués au démarrage : troncs, branches et bouquets de feuilles (cases de l'atlas feuilles.jpg).
// Chaque modèle tient dans un gabarit de hauteur 1 et de largeur 1 : l'instance donne la vraie hauteur et la vraie largeur.
import * as THREE from 'three';

// cases de l'atlas (v2/generateur/nature_feuillage.py)
const F = {
  feuillu: 0,
  chene: 1,
  platane: 2,
  olivier: 3,
  pin: 4,
  sapin: 5,
  cypres: 6,
  palme: 7,
  vigne: 8,
  longue: 9,
  fruitier: 10,
  buisson: 11,
  herbe: 12,
  canne: 13,
  seche: 14,
  ecorce: 15,
};
const hasard = g => {
  let s = (g * 48271) % 2147483647 || 1;
  return (a = 0, b = 1) => {
    s = (s * 48271) % 2147483647;
    return a + ((b - a) * s) / 2147483647;
  };
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Accumulateur de triangles : position, normale, coordonnées dans l'atlas, teinte, et couple (souplesse au vent, rang de la carte dans le fondu). */
class Forme {
  constructor(graine) {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
    this.s = [];
    this.k = [];
    this.i = [];
    this.r = hasard(graine);
    this.nb = 0;
    this.grain = 0.5;
  }
  sommet(p, n, u, v, c, s, coin) {
    this.p.push(p.x, p.y, p.z);
    coin ? this.k.push(coin.x, coin.y, coin.z) : this.k.push(0, 0, 0);
    this.n.push(n.x, n.y, n.z);
    this.u.push(u, v);
    this.c.push(c[0], c[1], c[2]);
    this.s.push(s, this.grain);
    return this.nb++;
  }
  uv(t, u, v) {
    const m = 0.004;
    return [((t % 4) + m + u * (1 - 2 * m)) / 4, 1 - (((t / 4) | 0) + 1 - m - v * (1 - 2 * m)) / 4];
  }

  /** Carte de feuillage : centre c, axes a (droite) et b (haut) en demi-largeurs, normale douce n.
   *  libre : la carte garde ses proportions quand l'arbre est étiré (échelle uniforme, racine de largeur x hauteur). */
  carte(c, a, b, n, tuile, teinte, souple, libre) {
    this.grain = this.r(0.02, 0.98); // chaque carte apparaît et disparaît à son tour : pas de trame de points dans les fondus
    const k = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, y]) => {
      const e = V(a.x * x + b.x * y, a.y * x + b.y * y, a.z * x + b.z * y),
        q = libre ? c : c.clone().add(e),
        [u, v] = this.uv(tuile, (x + 1) / 2, (y + 1) / 2);
      const nn = n
        .clone()
        .addScaledVector(a, ((x * 0.9) / (a.length() + 1e-6)) * 0.35)
        .addScaledVector(b, (y * 0.35) / (b.length() + 1e-6))
        .normalize();
      return this.sommet(q, nn, u, v, teinte, souple, libre && e);
    });
    this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
    this.grain = 0.5;
  }

  /** Cylindre effilé le long d'une ligne de points, écorce répétée en hauteur. */
  tige(pts, r0, r1, cotes, teinte, souple = 0) {
    const anneaux = pts.map((p, k) => {
      const t = k / (pts.length - 1),
        r = r0 + (r1 - r0) * t,
        d = pts[Math.min(k + 1, pts.length - 1)]
          .clone()
          .sub(pts[Math.max(k - 1, 0)])
          .normalize(),
        x = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0),
        e = x.clone().cross(d).normalize(),
        f = d.clone().cross(e);
      return Array.from({ length: cotes + 1 }, (_, j) => {
        const a = (j / cotes) * 6.2832,
          n = e.clone().multiplyScalar(Math.cos(a)).addScaledVector(f, Math.sin(a)),
          [u, v] = this.uv(F.ecorce, j / cotes, k % 2);
        return this.sommet(p.clone().addScaledVector(n, r), n, u, v, teinte, souple * t);
      });
    });
    for (let k = 0; k + 1 < anneaux.length; k++)
      for (let j = 0; j < cotes; j++) {
        const a = anneaux[k][j],
          b = anneaux[k][j + 1],
          c = anneaux[k + 1][j + 1],
          d = anneaux[k + 1][j];
        this.i.push(a, b, c, a, c, d);
      }
  }

  /** Bouquet : cartes réparties à la surface d'une boule aplatie (centre, rayons), normales sphériques pour un feuillage doux. */
  bouquet(c, rx, ry, nb, taille, tuile, o) {
    const r = this.r,
      ton = o.ton || [1, 1, 1];
    for (let k = 0; k < nb; k++) {
      const y = 1 - (2 * (k + 0.5)) / nb,
        a = k * 2.39996 + r(0, 0.8),
        m = Math.sqrt(1 - y * y),
        d = V(Math.cos(a) * m, y, Math.sin(a) * m),
        s = r(0.62, 0.95);
      const p = V(c.x + d.x * rx * s, c.y + d.y * ry * s, c.z + d.z * rx * s),
        haut = o.centre ? p.clone().sub(o.centre) : d.clone();
      haut.y *= o.aplat || 1;
      haut.normalize();
      const n = d.clone().multiplyScalar(0.55).add(haut).normalize();
      n.y += 0.18;
      n.normalize();
      const face = d
          .clone()
          .add(V(r(-0.6, 0.6), r(-0.5, 0.6), r(-0.6, 0.6)))
          .normalize(),
        ref = Math.abs(face.y) > 0.93 ? V(1, 0, 0) : V(0, 1, 0),
        e = ref.clone().cross(face).normalize(),
        f = face.clone().cross(e),
        t = r(0, 6.283),
        ta = taille * r(0.8, 1.2);
      const dr = e.clone().multiplyScalar(Math.cos(t)).addScaledVector(f, Math.sin(t)).multiplyScalar(ta),
        ht = f
          .clone()
          .multiplyScalar(Math.cos(t))
          .addScaledVector(e, -Math.sin(t))
          .multiplyScalar(ta * (o.etire || 1));
      const ao = o.bas + (1 - o.bas) * Math.min(1, Math.max(0, (p.y - o.y0) / (o.y1 - o.y0)) * 0.7 + 0.3 * (d.y * 0.5 + 0.5) + 0.1),
        j = r(0.92, 1.08),
        q = o.fleurs && r() < o.fleurs[3] ? o.fleurs : [1, 1, 1];
      this.carte(p, dr, ht, n, tuile, [ao * j * q[0] * ton[0], ao * q[1] * ton[1], ao * (2 - j) * q[2] * ton[2]], o.souple ?? 0.6, true);
    }
  }

  /** Recale la couronne dans le gabarit (largeur 1, hauteur 1), cartes comprises : l'arbre dessiné a la taille mesurée au laser. */
  recale(carte, base, forme) {
    const marge = carte * 0.75,
      large = 0.5 - marge / Math.sqrt(forme),
      haut = 1 - marge * Math.sqrt(forme);
    let rayon = 0,
      cime = 0;
    for (let i = 0; i < this.nb; i++) {
      if (!this.k[i * 3] && !this.k[i * 3 + 1]) continue;
      rayon = Math.max(rayon, Math.hypot(this.p[i * 3], this.p[i * 3 + 2]));
      cime = Math.max(cime, this.p[i * 3 + 1]);
    }
    const e = Math.min(1, large / rayon),
      v = (haut - base) / (cime - base);
    for (let i = 0; i < this.nb; i++) {
      const y = this.p[i * 3 + 1],
        s = y > base * 0.9 ? e : 1;
      this.p[i * 3] *= s;
      this.p[i * 3 + 2] *= s;
      if (y > base) this.p[i * 3 + 1] = base + (y - base) * v;
    }
  }

  geometrie() {
    const g = new THREE.BufferGeometry(),
      f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.p, 3));
    g.setAttribute('normal', f(this.n, 3));
    g.setAttribute('uv', f(this.u, 2));
    g.setAttribute('teinte', f(this.c, 3));
    g.setAttribute('souple', f(this.s, 2));
    g.setAttribute('coin', f(this.k, 3));
    g.setIndex(this.i);
    g.userData.partage = true;
    return g;
  }
}

/** Arbre à couronne ronde : tronc, charpentières, lobes de feuillage. `q` : 1 de près, 0 à moyenne distance. */
function rond(q, graine, o) {
  const f = new Forme(graine),
    r = f.r,
    { base, large = 0.5, lobes, tuile, carte, tronc, bois } = o,
    h = 1 - base,
    c0 = V(0, base + h * (o.coeur || 0.5), 0),
    nl = q ? lobes : Math.min(lobes, 5);
  const L = [];
  for (let k = 0; k < nl; k++) {
    const y = o.plat ? r(-0.1, 0.25) : -0.62 + (1.55 * (k + 0.5)) / nl,
      a = k * 2.39996 + r(0, 0.6),
      m = Math.sqrt(Math.max(0.05, 1 - Math.min(1, y * y))) * r(0.72, 1) * (o.creux || 0.58),
      s = r(0.85, 1.15) * (o.plat ? 1 : 1 - 0.32 * y * y); // lobes plus petits en haut et en bas : une couronne ronde, pas une boîte
    L.push({ c: V(Math.cos(a) * m * large, c0.y + y * h * 0.35, Math.sin(a) * m * large), rx: large * o.lobe * s, ry: h * 0.5 * o.lobe * s * (o.plat || 1) });
  }
  const cime = o.plat ? 1 : 0.68;
  L.push({
    c: V(r(-0.05, 0.05), 1 - h * 0.5 * o.lobe * cime * (o.plat || 1), r(-0.05, 0.05)),
    rx: large * o.lobe * cime,
    ry: h * 0.5 * o.lobe * cime * (o.plat || 1),
  });
  const pied = V(0, -0.04, 0),
    fourche = V(r(-0.03, 0.03) + (o.penche || 0), base * 0.92, r(-0.03, 0.03));
  f.tige(q ? [pied, V(fourche.x * 0.3 + r(-0.015, 0.015), base * 0.45, fourche.z * 0.3), fourche] : [pied, fourche], tronc * 1.25, tronc * 0.8, q ? 7 : 4, bois);
  if (q)
    for (const l of L) {
      const m = fourche.clone().lerp(l.c, 0.5);
      m.y -= 0.02;
      f.tige([fourche, m, l.c], tronc * 0.5, tronc * 0.16, 4, bois, 0.3);
    }
  const nb = Math.round((q ? o.cartes : o.cartes * 0.18) / L.length),
    t = carte * (q ? 1 : 2);
  for (const l of L)
    f.bouquet(l.c, l.rx, l.ry, Math.max(q ? 6 : 3, nb), t, tuile, {
      centre: c0,
      y0: base,
      y1: 1,
      bas: o.ombre || 0.42,
      aplat: 1,
      etire: o.etire,
      fleurs: o.fleurs,
      souple: o.souple,
      ton: o.ton,
    });
  f.recale(t, base, o.forme);
  return f.geometrie();
}

/** Conifère touffu en cône arrondi (pin à crochets, pin sylvestre) : bouquets serrés, de plus en plus près du tronc vers la cime. */
function pyramide(q, graine, o) {
  const f = new Forme(graine),
    r = f.r,
    n = q ? o.cartes : Math.ceil(o.cartes * 0.2),
    carte = o.carte * (q ? 1 : 1.9),
    ton = o.ton || [1, 1, 1];
  f.tige([V(0, -0.03, 0), V(0.01, 0.5, 0), V(0, 0.95, 0)], o.tronc, 0.004, q ? 6 : 4, o.bois);
  for (let i = 0; i < n; i++) {
    const t = Math.pow((i + 0.5) / n, 1.35),
      a = i * 2.39996 + r(-0.3, 0.3),
      bosse = 1 + 0.16 * Math.sin(a * 3 + t * 21),
      R = 0.5 * Math.pow(1 - t, 0.72) * Math.min(1, 0.62 + t * 4) * bosse * r(0.72, 1),
      d = V(Math.cos(a), 0, Math.sin(a)),
      face = V(d.x + r(-0.5, 0.5), 0.55 + r(-0.3, 0.4), d.z + r(-0.5, 0.5)).normalize(),
      e = V(0, 1, 0).cross(face).normalize(),
      h = face.clone().cross(e),
      w = r(0, 6.28),
      g = carte * r(0.8, 1.2),
      ao = (0.42 + 0.58 * t) * r(0.88, 1.08) * (0.6 + 0.8 * R);
    f.carte(
      V(d.x * R, o.base + (1 - o.base) * t, d.z * R),
      e
        .clone()
        .multiplyScalar(Math.cos(w) * g)
        .addScaledVector(h, Math.sin(w) * g),
      h
        .clone()
        .multiplyScalar(Math.cos(w) * g)
        .addScaledVector(e, -Math.sin(w) * g),
      V(d.x, 0.55, d.z).normalize(),
      o.tuile,
      ton.map(k => k * Math.min(1.1, ao + 0.25)),
      0.4,
      true,
    );
  }
  f.recale(carte, o.base, o.forme);
  return f.geometrie();
}

/** Buisson posé au sol. */
function buisson(q, graine, o) {
  const f = new Forme(graine),
    nb = q ? o.cartes : Math.ceil(o.cartes * 0.4);
  for (let k = 0; k < o.lobes; k++) {
    const a = k * 2.4 + f.r(0, 1),
      m = o.lobes > 1 ? 0.26 : 0;
    f.bouquet(V(Math.cos(a) * m, 0.42 + f.r(-0.06, 0.1), Math.sin(a) * m), 0.5 - m * 0.75, 0.46, Math.ceil(nb / o.lobes), o.carte * (q ? 1 : 1.4), o.tuile, {
      centre: V(0, 0.15, 0),
      y0: 0,
      y1: 1,
      bas: 0.38,
      fleurs: o.fleurs,
      souple: 0.35,
    });
  }
  return f.geometrie();
}

/** Conifère en étages : branches plates qui retombent, de plus en plus courtes vers la cime. */
function etages(q, graine, o) {
  const f = new Forme(graine),
    r = f.r,
    n = q ? o.etages : Math.ceil(o.etages * 0.5),
    par = q ? o.par : Math.ceil(o.par * 0.75);
  f.tige([V(0, -0.03, 0), V(0, 0.5, 0), V(0, 0.97, 0)], o.tronc, 0.004, q ? 6 : 4, o.bois);
  for (let k = 0; k < n; k++) {
    const t = k / n,
      y = o.base + (1 - o.base) * t,
      R = 0.5 * Math.pow(1 - t, o.profil) * r(0.88, 1.06) + 0.02;
    for (let j = 0; j < par; j++) {
      const a = ((j + (k % 2) * 0.5 + r(-0.15, 0.15)) / par) * 6.283,
        L = R * r(0.85, 1.1),
        pente = o.pente * (1 - t * 0.8),
        d = V(Math.cos(a), -pente, Math.sin(a)).normalize(),
        l = V(-Math.sin(a), 0, Math.cos(a)),
        c = V(0, y + 0.02, 0).addScaledVector(d, L * 0.52),
        n = V(Math.cos(a) * 0.75, 0.75, Math.sin(a) * 0.75).normalize(),
        ao = 0.5 + 0.5 * t + r(-0.05, 0.05);
      f.carte(
        c,
        d.clone().multiplyScalar(L * 0.54),
        l
          .clone()
          .multiplyScalar(L * (o.largeur || 0.55))
          .add(V(0, r(-0.02, 0.02), 0)),
        n,
        o.tuile,
        [ao, ao, ao],
        0.5,
      );
    }
  }
  for (let j = 0; j < 2; j++) {
    const a = j * 1.57;
    f.carte(V(0, 0.93, 0), V(0, 0.09, 0), V(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05), V(Math.cos(a), 0.6, Math.sin(a)).normalize(), o.tuile, [1, 1, 1], 0.6);
  }
  return f.geometrie();
}

/** Colonne (cyprès, peuplier d'Italie). */
function colonne(q, graine, o) {
  const f = new Forme(graine),
    r = f.r,
    n = q ? o.cartes : Math.ceil(o.cartes * 0.3),
    k = q ? 1 : 1.6;
  f.tige([V(0, -0.03, 0), V(0, 0.3, 0)], o.tronc, o.tronc * 0.7, q ? 6 : 4, o.bois);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n,
      y = o.base + (1 - o.base) * t * 0.93,
      a = i * 2.39996,
      R = 0.5 * Math.min(1, Math.pow(Math.sin(Math.PI * Math.min(1, 0.14 + t * 0.86)), 0.62)) * 0.72,
      d = V(Math.cos(a), 0, Math.sin(a));
    if (o.libre) {
      const g = o.carte * k * r(0.8, 1.15),
        w = r(0, 6.28),
        e = V(-d.z, 0, d.x),
        t2 = 0.5 + 0.5 * t;
      f.carte(
        V(d.x * R, y, d.z * R),
        e
          .clone()
          .multiplyScalar(Math.cos(w) * g)
          .add(V(0, Math.sin(w) * g, 0)),
        e
          .clone()
          .multiplyScalar(-Math.sin(w) * g)
          .add(V(0, Math.cos(w) * g, 0)),
        V(d.x, 0.3, d.z).normalize(),
        o.tuile,
        [t2, t2, t2],
        0.5,
        true,
      );
      continue;
    }
    const h = o.haut * k * r(0.85, 1.15),
      l = o.carte * k * (0.55 + (0.45 * R) / 0.36),
      v = a + 1.57 + r(-0.4, 0.4),
      ao = 0.55 + 0.45 * t;
    f.carte(
      V(d.x * R, Math.min(y, 1 - h * 0.8), d.z * R),
      V(Math.cos(v) * l, 0, Math.sin(v) * l),
      V(-d.x * 0.1, h, -d.z * 0.1),
      V(d.x, 0.25, d.z).normalize(),
      o.tuile,
      [ao, ao, ao],
      0.35,
    );
  }
  return f.geometrie();
}

function palmier(q, graine) {
  const f = new Forme(graine),
    r = f.r,
    bois = [0.95, 0.85, 0.7],
    n = q ? 26 : 13;
  f.tige([V(0, -0.03, 0), V(0.012, 0.35, 0), V(0, 0.74, 0)], 0.05, 0.04, q ? 8 : 5, bois);
  f.tige([V(0, 0.7, 0), V(0, 0.77, 0)], 0.06, 0.05, q ? 8 : 5, [0.8, 0.75, 0.5]);
  for (let k = 0; k < n; k++) {
    const t = k / n,
      a = k * 2.39996,
      mont = 1.15 - 1.75 * t + r(-0.1, 0.1),
      L = 0.5 * r(0.92, 1.05),
      seg = q ? 4 : 2,
      l = V(-Math.sin(a), 0, Math.cos(a)),
      P = [];
    let p = V(0, 0.76, 0),
      an = mont;
    for (let s = 0; s <= seg; s++) {
      P.push(p.clone());
      p.add(V(((Math.cos(a) * Math.cos(an) * L) / seg) * 1.05, ((Math.sin(an) * L) / seg) * 0.62, ((Math.sin(a) * Math.cos(an) * L) / seg) * 1.05));
      an -= (1.5 + 0.3 * t) / seg;
    }
    const idx = P.map((c, s) => {
      const u = s / seg,
        lg = 0.13,
        ao = (0.62 + 0.38 * (1 - t)) * (0.8 + 0.2 * u),
        nn = V(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3).normalize(),
        tt = t > 0.9 ? [1.25 * ao, ao * 0.95, ao * 0.7] : [ao, ao, ao];
      return [-1, 1].map(w => {
        const [uu, vv] = f.uv(F.palme, u, (w + 1) / 2),
          q2 = c.clone().addScaledVector(l, w * lg);
        q2.y -= 0.012 * u;
        return f.sommet(q2, nn, uu, vv, tt, 0.3 + 0.7 * u);
      });
    });
    for (let s = 0; s < seg; s++) f.i.push(idx[s][0], idx[s + 1][0], idx[s + 1][1], idx[s][0], idx[s + 1][1], idx[s][1]);
  }
  return f.geometrie();
}

/** Touffe : cartes verticales croisées, posées au sol. */
function touffe(graine, tuile, n, o = {}) {
  const f = new Forme(graine);
  for (let k = 0; k < n; k++) {
    const a = (Math.PI * k) / n + f.r(-0.2, 0.2),
      d = n > 2 ? 0.16 : 0,
      c = V(Math.cos(a + 1.57) * d * (k % 2 ? 1 : -1), 0.5, Math.sin(a + 1.57) * d * (k % 2 ? 1 : -1)),
      b0 = f.nb;
    f.carte(c, V(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5), V(0, 0.5, 0), V(0, 1, 0), tuile, [1, 1, 1], 0);
    for (let j = 0; j < 4; j++) {
      const h = j > 1;
      f.s[(b0 + j) * 2] = h ? (o.souple ?? 1) : 0;
      for (let e = 0; e < 3; e++) f.c[(b0 + j) * 3 + e] = h ? 1 : (o.pied ?? 0.62);
      f.n[(b0 + j) * 3] = 0;
      f.n[(b0 + j) * 3 + 1] = 1;
      f.n[(b0 + j) * 3 + 2] = 0;
    }
  }
  return f.geometrie();
}

/** Pied de vigne palissé : l'instance donne la longueur du tronçon (largeur, le long de x) et la hauteur. */
function vigne(q, graine) {
  const f = new Forme(graine),
    r = f.r,
    t = (x, y) => {
      const a = 0.62 + 0.42 * y;
      return [a * r(0.95, 1.05), a, a * 0.95];
    };
  if (q) {
    f.tige([V(-0.02, -0.05, 0), V(0.03, 0.2, 0.01), V(0, 0.46, 0)], 0.035, 0.02, 4, [0.62, 0.52, 0.42]);
    for (let k = 0; k < 7; k++) {
      const x = -0.42 + (0.84 * (k + 0.5)) / 7,
        y = 0.66 + r(-0.12, 0.12),
        z = r(-0.1, 0.1),
        a = k % 3 === 1 ? r(0.8, 1.3) : r(-0.45, 0.45), // une carte sur trois en travers : le rang garde son épaisseur vu dans son axe
        s = r(0.19, 0.25);
      f.carte(V(x, y, z), V(Math.cos(a) * s, 0, Math.sin(a) * s), V(0, s * 1.05, r(-0.05, 0.05)), V(z * 3, 0.75, k % 2 ? 0.6 : -0.6).normalize(), F.vigne, t(x, y), 0.3);
    }
    for (let k = 0; k < 3; k++) f.carte(V(-0.33 + 0.33 * k, 0.84, r(-0.05, 0.05)), V(0.17, 0, 0), V(0, 0.13, 0.11), V(0, 1, 0.2), F.vigne, [1.04, 1.04, 1], 0.4);
  } else {
    for (let k = 0; k < 4; k++)
      f.carte(
        V(-0.375 + 0.25 * k, 0.62, ((k % 2) - 0.5) * 0.12),
        V(0.19, 0, 0),
        V(0, 0.36, 0),
        V(0, 0.7, k % 2 ? 0.7 : -0.7).normalize(),
        F.vigne,
        [0.9, 0.9, 0.88],
        0.1,
      );
    f.carte(V(0, 0.86, 0), V(0.5, 0, 0), V(0, 0, 0.16), V(0, 1, 0), F.vigne, [1, 1, 0.96], 0.1);
  }
  return f.geometrie();
}

/** Rocher arrondi : boule bosselée, coordonnées pour la texture de roche répétée. */
function rocher(graine) {
  const g = new THREE.IcosahedronGeometry(0.5, 2),
    p = g.attributes.position,
    f = new Forme(graine),
    r = f.r,
    ondes = Array.from({ length: 6 }, () => [V(r(-1, 1), r(-1, 1), r(-1, 1)).multiplyScalar(7), r(0, 6)]);
  const b = v => {
    const d = v.clone().normalize();
    let k = 1;
    for (const [w, h] of ondes) k += 0.055 * Math.sin(d.dot(w) + h);
    d.multiplyScalar(0.5 * k);
    d.y = d.y * 0.8 + 0.22;
    return d;
  };
  for (let i = 0; i < p.count; i += 3) {
    const t = [0, 1, 2].map(j => b(V(p.getX(i + j), p.getY(i + j), p.getZ(i + j)))),
      n = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).normalize();
    const k = t.map(q => {
      const m = q
          .clone()
          .sub(V(0, 0.22, 0))
          .normalize()
          .multiplyScalar(1.2)
          .add(n)
          .normalize(),
        a = 0.72 + 0.5 * Math.max(0, q.y);
      return f.sommet(q, m, q.x * 0.7 + q.z * 0.35, q.y * 0.8 + q.z * 0.6, [1.28 * a, 1.24 * a, 1.16 * a], 0);
    });
    f.i.push(...k);
  }
  return f.geometrie();
}

const gris = [0.95, 0.95, 0.98],
  brun = [0.85, 0.8, 0.76],
  pale = [1.45, 1.5, 1.5],
  rouge = [1.15, 0.8, 0.62];
/** Essences, dans l'ordre du générateur (nature_arbres.py) : nom, largeur / hauteur type, modèle, réglages.
 *  base : bas de la couronne ; lobes, lobe, creux : boules de feuillage ; carte, cartes : taille et nombre des bouquets. */
const TABLE = [
  ['feuillu', 0.8, rond, { base: 0.2, lobes: 9, lobe: 0.58, tuile: F.feuillu, carte: 0.108, cartes: 340, tronc: 0.022, bois: brun }],
  ['chêne vert', 0.85, rond, { base: 0.17, lobes: 10, lobe: 0.56, tuile: F.chene, carte: 0.105, cartes: 350, tronc: 0.026, bois: gris, ombre: 0.4 }],
  ['chêne liège', 0.9, rond, { base: 0.25, lobes: 8, lobe: 0.52, creux: 0.7, tuile: F.chene, carte: 0.115, cartes: 270, tronc: 0.036, bois: rouge }],
  ['platane', 0.8, rond, { base: 0.27, lobes: 11, lobe: 0.52, tuile: F.platane, carte: 0.1, cartes: 380, tronc: 0.027, bois: pale }],
  ['olivier', 1, rond, { base: 0.26, lobes: 8, lobe: 0.52, creux: 0.68, tuile: F.olivier, carte: 0.13, cartes: 230, tronc: 0.05, bois: gris, penche: 0.05, ombre: 0.5 }],
  ['pin d’Alep', 0.7, rond, { base: 0.36, lobes: 11, lobe: 0.42, creux: 0.72, tuile: F.pin, carte: 0.095, cartes: 330, tronc: 0.021, bois: rouge, penche: 0.04 }],
  [
    'pin parasol',
    1,
    rond,
    { base: 0.55, lobes: 12, lobe: 0.42, creux: 0.82, plat: 0.95, coeur: 0.55, tuile: F.pin, carte: 0.09, cartes: 360, tronc: 0.024, bois: rouge },
  ],
  ['cyprès', 0.2, colonne, { base: 0.03, cartes: 64, carte: 0.34, haut: 0.085, tuile: F.cypres, tronc: 0.06, bois: gris }],
  ['palmier', 0.7, palmier, {}],
  ['sapin', 0.4, etages, { base: 0.06, etages: 15, par: 9, profil: 0.85, pente: 0.42, tuile: F.sapin, tronc: 0.035, bois: gris }],
  ['pin à crochets', 0.5, pyramide, { base: 0.1, tuile: F.pin, carte: 0.085, cartes: 330, tronc: 0.03, bois: gris, ton: [0.66, 0.82, 0.86] }],
  ['hêtre', 0.7, rond, { base: 0.2, lobes: 10, lobe: 0.56, tuile: F.feuillu, carte: 0.1, cartes: 370, tronc: 0.02, bois: pale }],
  ['peuplier', 0.35, colonne, { base: 0.12, cartes: 200, carte: 0.115, libre: true, tuile: F.feuillu, tronc: 0.05, bois: pale }],
  ['fruitier', 1, rond, { base: 0.24, lobes: 7, lobe: 0.54, creux: 0.62, tuile: F.fruitier, carte: 0.14, cartes: 180, tronc: 0.034, bois: brun, ombre: 0.5 }],
  [
    'eucalyptus',
    0.6,
    rond,
    { base: 0.32, lobes: 11, lobe: 0.4, creux: 0.75, tuile: F.longue, carte: 0.1, cartes: 280, tronc: 0.02, bois: pale, etire: 1.25, souple: 0.9 },
  ],
  ['mimosa', 0.9, rond, { base: 0.24, lobes: 9, lobe: 0.52, tuile: F.longue, carte: 0.12, cartes: 220, tronc: 0.024, bois: gris, fleurs: [4.5, 2.9, 0.5, 0.25] }],
  ['buisson', 1.1, buisson, { lobes: 3, cartes: 84, carte: 0.2, tuile: F.chene }],
  ['canne', 0.8, q => touffe(28, F.canne, q ? 6 : 3, { souple: 0.5, pied: 0.5 }), {}],
  ['laurier-rose', 1.1, buisson, { lobes: 3, cartes: 84, carte: 0.2, tuile: F.longue, fleurs: [6, 1.1, 9, 0.3] }],
];
export const ESSENCES = TABLE.map(([nom, forme, modele, o], i) => ({ nom, forme, fait: q => modele(q, 11 + i, { ...o, forme }) }));

/** Petite végétation posée seulement près du joueur. */
export const PETITS = {
  vigne: () => vigne(1, 31),
  rang: () => vigne(0, 32),
  herbe: () => touffe(33, F.herbe, 2),
  seche: () => touffe(34, F.seche, 2),
  romarin: () => buisson(1, 35, { lobes: 1, cartes: 14, carte: 0.36, tuile: F.buisson }),
  genet: () => buisson(1, 36, { lobes: 1, cartes: 14, carte: 0.34, tuile: F.buisson, fleurs: [4.5, 3.1, 0.6, 0.45] }),
  rocher: () => rocher(37),
};
