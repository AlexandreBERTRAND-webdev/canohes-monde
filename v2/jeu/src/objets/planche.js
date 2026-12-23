// Planche de dessins d'une tuile : chaque plaque différente est dessinée une seule fois, puis toutes sont rangées dans une même texture.
// Les coordonnées de dessin des plaques sont connues à la fin seulement : on les corrige dans texture().
import * as THREE from 'three';

const BORD = 3,
  LIMITE = 2048,
  BANDE = 128; // lignes relues à la fois

/** Contours des plaques, convexes, dans un carré 0..1 (v vers le bas). */
const cercle = n => [...Array(n)].map((_, i) => [0.5 + 0.5 * Math.cos((-i * 2 * Math.PI) / n), 0.5 + 0.5 * Math.sin((-i * 2 * Math.PI) / n)]);
const arrondi = (r, k = 1) => {
  const P = [];
  for (const [cx, cy, a] of [
    [1 - r, 1 - r * k, 0],
    [r, 1 - r * k, 1],
    [r, r * k, 2],
    [1 - r, r * k, 3],
  ])
    for (let i = 0; i <= 2; i++) {
      const t = ((a + i / 2) * Math.PI) / 2;
      P.push([cx + r * Math.cos(t), cy + r * k * Math.sin(t)]);
    }
  return P.reverse();
};
const CONTOURS = {
  rect: d => arrondi(0.05 * Math.min(1, d.h / d.l), d.l / d.h),
  disque: () => cercle(26),
  octo: () => [...Array(8)].map((_, i) => [0.5 + 0.541 * Math.cos((-(i + 0.5) * Math.PI) / 4), 0.5 + 0.541 * Math.sin((-(i + 0.5) * Math.PI) / 4)]),
  tri: () => [
    [0.52, 0.005],
    [0.48, 0.005],
    [0.02, 0.93],
    [0.04, 0.995],
    [0.96, 0.995],
    [0.98, 0.93],
  ],
  triInverse: () => [
    [0.04, 0.005],
    [0.02, 0.07],
    [0.48, 0.995],
    [0.52, 0.995],
    [0.98, 0.07],
    [0.96, 0.005],
  ],
  losange: () => [
    [0.5, 0.01],
    [0.01, 0.5],
    [0.5, 0.99],
    [0.99, 0.5],
  ],
  flecheD: d => [
    [1 - d.pointe, 0],
    [0.01, 0],
    [0, 0.06],
    [0, 0.94],
    [0.01, 1],
    [1 - d.pointe, 1],
    [1, 0.5],
  ],
  flecheG: d => [
    [d.pointe, 0],
    [0, 0.5],
    [d.pointe, 1],
    [0.99, 1],
    [1, 0.94],
    [1, 0.06],
    [0.99, 0],
  ],
  borne: () => [
    [0.82, 0.03],
    [0.7, 0],
    [0.3, 0],
    [0.18, 0.03],
    [0.05, 0.14],
    [0, 0.3],
    [0, 1],
    [1, 1],
    [1, 0.3],
    [0.95, 0.14],
  ],
};

export class Planche {
  constructor(J) {
    this.J = J;
    this.cases = new Map();
    this.plages = [];
    this.metal = this.case({
      cle: 'metal',
      l: 0.4,
      h: 0.4,
      pxm: 80,
      dessine: g => {
        g.fillStyle = '#a3a8ab';
        g.fillRect(0, 0, 0.4, 0.4);
        for (let i = 0; i < 60; i++) {
          g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '60,66,72'},.10)`;
          g.fillRect(((i * 37) % 40) / 100, ((i * 61) % 40) / 100, 0.05 + (i % 5) / 60, 0.03);
        }
      },
    });
  }
  case(d) {
    let c = this.cases.get(d.cle);
    if (!c) this.cases.set(d.cle, (c = { d }));
    return c;
  }
  /** Réserve la plage de sommets [i0, i0 + n[ d'un tas pour le dessin c. */
  plage(c, i0, n) {
    this.plages.push(c, i0, n);
  }

  plaque(tas, d, x, y, z, face, { ep = 0.022, dos = true, recule = 0 } = {}) {
    const C = (CONTOURS[d.contour] || CONTOURS.rect)(d),
      n = C.length,
      nx = Math.cos(face),
      ny = Math.sin(face),
      ux = -ny,
      uy = nx,
      p = tas.pos,
      N = tas.nor,
      U = tas.uv,
      c = this.case(d);
    x += nx * recule;
    y += ny * recule;
    const sommet = (q, e, a, b, cc, u, v) => {
      const i = p.place(3),
        j = N.place(4),
        k = U.place(2),
        w = (q[0] - 0.5) * d.l;
      p.a[i] = x + ux * w + nx * e;
      p.a[i + 1] = z + (1 - q[1]) * d.h;
      p.a[i + 2] = -(y + uy * w + ny * e);
      N.a[j] = a * 127;
      N.a[j + 1] = b * 127;
      N.a[j + 2] = cc * 127;
      U.a[k] = u;
      U.a[k + 1] = v;
    };
    // face pleine en éventail ; pas > 1 : contour simplifié, vu de loin
    const eventail = (i0, sens, pas = 1) => {
      for (let i = 1; i < n - 1; i += pas) {
        const j = Math.min(i + pas, n - 1);
        sens ? tas.face(i0, i0 + i, i0 + j) : tas.face(i0, i0 + j, i0 + i);
      }
    };
    const i0 = tas.sommets;
    for (const q of C) sommet(q, ep / 2, nx, 0, -ny, q[0], q[1]);
    this.plage(c, i0, n);
    const i1 = tas.sommets;
    for (const q of C) sommet(q, -ep / 2, -nx, 0, ny, dos === 'dessin' ? 1 - q[0] : q[0], q[1]);
    this.plage(dos === 'dessin' ? c : this.metal, i1, n);
    const i2 = tas.sommets;
    for (let i = 0; i <= n; i++) {
      const q = C[i % n],
        a = (q[0] - 0.5) * d.l,
        b = (0.5 - q[1]) * d.h,
        L = Math.hypot(a, b) || 1;
      for (const e of [ep / 2, -ep / 2]) sommet(q, e, (ux * a) / L, b / L, (-uy * a) / L, 0.5, 0.5);
    }
    this.plage(this.metal, i2, (n + 1) * 2);
    const faces = pas => {
      eventail(i0, true, pas);
      if (dos) eventail(i1, false, pas);
    };
    tas.morceau(
      x,
      y,
      () => {
        faces(1);
        for (let i = i2; i < i2 + n * 2; i += 2) (tas.face(i, i + 1, i + 2), tas.face(i + 2, i + 1, i + 3));
      },
      () => faces(n > 11 ? 3 : 1),
    );
  }
  /** Forme nue (poteau, potence) en acier galvanisé, dans le même maillage que les plaques. */
  acier(tas, f, x, y, z, cap, o) {
    const i = tas.ajoute(f, x, y, z, cap, o),
      n = f.pos.length / 3,
      U = tas.uv.a;
    for (let k = i; k < i + n; k++) {
      U[k * 2] = 0.5;
      U[k * 2 + 1] = 0.5;
    }
    this.plage(this.metal, i, n);
  }

  /** Lueur de nuit de chaque sommet du tas des plaques : pleine sur les dessins marqués `lueur` (enseignes, affiches). */
  lueurs(n) {
    const L = new Uint8Array(n * 4);
    for (let k = 0; k < this.plages.length; k += 3) {
      const v = (this.plages[k].d.lueur || 0) * 255;
      if (v) for (let i = this.plages[k + 1], f = i + this.plages[k + 2]; i < f; i++) L[i * 4] = v;
    }
    return L;
  }

  /** Range les dessins par étages, les dessine peu à peu et renvoie la texture. */
  *texture(uv) {
    if (this.plages.length < 1) return null;
    const ech = this.J.qualite.niveau < 2 ? 0.8 : 1,
      L = [...this.cases.values()];
    for (const c of L) {
      const m = Math.min(1, 1000 / (c.d.l * c.d.pxm * ech));
      c.k = c.d.pxm * ech * m;
      c.w = Math.ceil(c.d.l * c.k);
      c.h = Math.ceil(c.d.h * c.k);
    }
    const aire = L.reduce((s, c) => s + (c.w + 2 * BORD) * (c.h + 2 * BORD), 0) * 1.12,
      W = aire > 700 * 1000 ? 2048 : 1024;
    L.sort((a, b) => b.h - a.h || b.w - a.w);
    const range = r => {
      let x = 0,
        y = 0,
        e = 0;
      for (const c of L) {
        const w = Math.ceil(c.w * r) + 2 * BORD,
          h = Math.ceil(c.h * r) + 2 * BORD;
        if (x + w > W) {
          x = 0;
          y += e;
          e = 0;
        }
        c.x = x + BORD;
        c.y = y + BORD;
        x += w;
        e = Math.max(e, h);
      }
      return y + e;
    };
    let r = 1,
      H = range(1);
    while (H > LIMITE) {
      r *= 0.85;
      H = range(r);
    }
    const HT = 2 ** Math.ceil(Math.log2(Math.max(64, H)));
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = HT;
    // Une toile confiée à la carte graphique ne fait que noter les dessins, puis les exécute tous à l'envoi de la texture : 30 à 45 ms d'un coup, image figée.
    // Au processeur, avec un pixel relu après chaque dessin, le travail se fait vraiment dans sa tranche.
    const g = cv.getContext('2d', { willReadFrequently: true }),
      relit = g.getContextAttributes?.().willReadFrequently; // vieux navigateur qui l'ignore : relire coûterait un aller-retour à la carte
    g.fillStyle = '#9ba0a3';
    g.fillRect(0, 0, W, HT);
    for (const c of L) {
      g.save();
      g.beginPath();
      g.rect(c.x - BORD, c.y - BORD, c.w * r + 2 * BORD, c.h * r + 2 * BORD);
      g.clip();
      g.translate(c.x, c.y);
      g.scale((c.w * r) / c.d.l, (c.h * r) / c.d.h);
      c.d.dessine(g);
      g.restore();
      if (relit) g.getImageData(0, 0, 1, 1);
      yield;
    }
    for (let k = 0; k < this.plages.length; k += 3) {
      const c = this.plages[k],
        i0 = this.plages[k + 1],
        n = this.plages[k + 2],
        m = c === this.metal ? 0.3 : 0;
      for (let q = i0; q < i0 + n; q++) {
        uv.a[q * 2] = (c.x + (m + uv.a[q * 2] * (1 - 2 * m)) * c.w * r) / W;
        uv.a[q * 2 + 1] = (c.y + (m + uv.a[q * 2 + 1] * (1 - 2 * m)) * c.h * r) / HT; // v vers le bas : la texture part sans être retournée
      }
    }
    yield;
    // la toile est relue par bandes : envoyée telle quelle, le navigateur la convertit et la retourne d'un seul coup (25 ms)
    const pixels = new Uint8Array(W * HT * 4);
    for (let y = 0; y < HT; y += BANDE) {
      pixels.set(g.getImageData(0, y, W, Math.min(BANDE, HT - y)).data, y * W * 4);
      yield;
    }
    cv.width = cv.height = 0;
    const t = new THREE.DataTexture(pixels, W, HT);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = this.J.qualite.tactile ? 4 : 8;
    t.generateMipmaps = true;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true;
    t.onUpdate = () => {
      Object.assign(t.image, { data: null, width: 0, height: 0 }); // partie sur la carte : la copie n'a plus de raison d'être
      t.onUpdate = null;
    };
    return t;
  }
}
