// Matières et textures des véhicules : peintures brillantes avec reflet du ciel, vitres, feux, plaques « 66 » et marquages dessinés au canvas.
import * as THREE from 'three';

// Couleurs de la version légère (sRGB) ; « peinture » est remplacée par la couleur du véhicule.
export const TEINTES = {
  peinture: 0xffffff,
  peinture2: 0xf2f2ee,
  blanc: 0xf2f2ee,
  noir: 0x1b1c1e,
  noirmat: 0x151617,
  pneu: 0x1c1d1f,
  jante: 0xb4b9bf,
  acier: 0x8d9298,
  chrome: 0xc9cdd2,
  verre: 0x22303b,
  verrefonce: 0x18222b,
  interieur: 0x2a2c30,
  siege: 0x3a3d44,
  phare: 0xf6f3e2,
  lueurstop: 0xb3141a,
  feufond: 0x5e0b10,
  lueurcligG: 0xd98a1c,
  lueurcligD: 0xd98a1c,
  lueurjour: 0xfdfdf5,
  lueurgyro: 0x2f6bff,
  lueurrecul: 0xe8e8e8,
  peau: 0xe8b48c,
  habit: 0x2f6fb4,
  casquette: 0xf2b705,
  cheveux: 0x5a3b22,
  rouge: 0xc4161c,
  jaune: 0xf4b91a,
  bleu: 0x1f4fa3,
  orange: 0xe8701a,
  vert: 0x3c8d3a,
  gris: 0x7d8288,
  bois: 0x8a6238,
  helice: 0x24262a,
};

// Reflets : petit ciel dessiné une fois (dégradé, soleil, horizon de collines), transformé en carte d'environnement.
export function creeEnvironnement(renderer) {
  const s = new THREE.Scene(),
    n = 128,
    c = document.createElement('canvas');
  c.width = 256;
  c.height = n;
  const k = c.getContext('2d'),
    g = k.createLinearGradient(0, 0, 0, n);
  for (const [t, v] of [
    [0, '#3f7fc4'],
    [0.3, '#86b7e2'],
    [0.46, '#c3d6e4'],
    [0.5, '#cfd3cd'],
    [0.505, '#7f8b6c'],
    [0.62, '#6f6d5c'],
    [1, '#4c4a45'],
  ])
    g.addColorStop(t, v);
  k.fillStyle = g;
  k.fillRect(0, 0, 256, n);
  k.fillStyle = '#71836a';
  for (let x = 0; x < 256; x += 4) {
    const h = 3 + 3 * Math.sin(x * 0.11) + 2 * Math.sin(x * 0.29 + 1);
    k.fillRect(x, n / 2 - h, 4, h + 1);
  }
  k.fillStyle = 'rgba(255,255,255,.75)';
  for (const [x, y, w, h] of [
    [30, 30, 46, 6],
    [120, 22, 60, 5],
    [190, 40, 40, 5],
    [70, 44, 40, 3],
  ]) {
    k.beginPath();
    k.ellipse(x, y, w / 2, h / 2, 0, 0, 7);
    k.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
  const soleil = new THREE.Mesh(new THREE.SphereGeometry(3.4, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 12.6, 10) }));
  soleil.position.set(-17, 34, 24);
  s.add(soleil);
  const pm = new THREE.PMREMGenerator(renderer),
    r = pm.fromScene(s, 0.02);
  pm.dispose();
  t.dispose();
  r.texture.userData.partage = true;
  return r.texture;
}

const dessin = (l, h, f) => {
  const c = document.createElement('canvas');
  c.width = l;
  c.height = h;
  f(c.getContext('2d'), l, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.userData.partage = true;
  return t;
};
const police = (k, taille, gras = 800) => {
  k.font = `${gras} ${taille}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
  k.textAlign = 'center';
  k.textBaseline = 'middle';
};

function blason(k, x, y, l, h) {
  // sang et or : quatre pals de gueules sur or
  k.save();
  k.beginPath();
  k.moveTo(x, y);
  k.lineTo(x + l, y);
  k.lineTo(x + l, y + h * 0.6);
  k.quadraticCurveTo(x + l, y + h * 0.9, x + l / 2, y + h);
  k.quadraticCurveTo(x, y + h * 0.9, x, y + h * 0.6);
  k.closePath();
  k.clip();
  k.fillStyle = '#fcdd09';
  k.fillRect(x, y, l, h);
  k.fillStyle = '#da121a';
  for (let i = 0; i < 4; i++) k.fillRect(x + (l * (1 + 2 * i)) / 9, y, l / 9, h);
  k.restore();
}
export const TEXTURES = {
  plaque: () =>
    dessin(512, 112, (k, l, h) => {
      k.fillStyle = '#f7f7f2';
      k.fillRect(0, 0, l, h);
      k.fillStyle = '#1d3f9b';
      k.fillRect(0, 0, 50, h);
      k.fillRect(l - 50, 0, 50, h);
      k.fillStyle = '#ffd400';
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        k.beginPath();
        k.arc(25 + 14 * Math.cos(a), 34 + 14 * Math.sin(a), 2.6, 0, 7);
        k.fill();
      }
      k.fillStyle = '#fff';
      police(k, 34);
      k.fillText('F', 25, 84);
      blason(k, l - 41, 12, 32, 42);
      k.fillStyle = '#fff';
      police(k, 32);
      k.fillText('66', l - 25, 84);
      k.fillStyle = '#131313';
      police(k, 82, 700);
      k.fillText('CA-066-NT', l / 2, h / 2 + 5);
      k.strokeStyle = '#131313';
      k.lineWidth = 3;
      k.strokeRect(1.5, 1.5, l - 3, h - 3);
    }),
  police: () =>
    dessin(1024, 192, (k, l, h) => {
      k.clearRect(0, 0, l, h);
      k.fillStyle = '#123a8c';
      k.fillRect(0, 36, l, 120);
      k.fillStyle = '#d2141c';
      k.fillRect(0, 160, l, 20);
      k.fillStyle = '#fff';
      k.fillRect(0, 156, l, 5);
      k.fillStyle = '#fff';
      police(k, 104, 900);
      k.fillText('POLICE', l / 2, 100);
    }),
  policeCapot: () =>
    dessin(512, 128, (k, l, h) => {
      k.clearRect(0, 0, l, h);
      k.fillStyle = '#123a8c';
      police(k, 104, 900);
      k.fillText('POLICE', l / 2, h / 2 + 4);
    }),
  pompiers: () =>
    dessin(1024, 128, (k, l, h) => {
      k.clearRect(0, 0, l, h);
      k.fillStyle = '#fff';
      police(k, 74, 900);
      k.fillText('SAPEURS-POMPIERS  66', l / 2, h / 2 + 4);
    }),
  pompiersAvant: () =>
    dessin(512, 96, (k, l, h) => {
      k.clearRect(0, 0, l, h);
      k.fillStyle = '#fff';
      police(k, 72, 900);
      k.fillText('POMPIERS 18', l / 2, h / 2 + 4);
    }),
  volet: () =>
    dessin(128, 256, (k, l, h) => {
      k.fillStyle = '#c3c8cc';
      k.fillRect(0, 0, l, h);
      for (let y = 0; y < h; y += 14) {
        k.fillStyle = '#dfe3e6';
        k.fillRect(0, y, l, 5);
        k.fillStyle = '#8f959a';
        k.fillRect(0, y + 11, l, 3);
      }
      k.fillStyle = '#5b6065';
      k.fillRect(0, h - 12, l, 12);
      k.fillStyle = '#2a2c2e';
      k.fillRect(l * 0.3, h - 28, l * 0.4, 8);
    }),
  busFlanc: () =>
    dessin(1536, 200, (k, l, h) => {
      k.clearRect(0, 0, l, h);
      k.fillStyle = '#c4161c';
      for (let i = 0; i < 4; i++) k.fillRect(0, 22 + i * 40, 420 - i * 60, 20);
      k.fillStyle = '#8c1016';
      police(k, 150, 900);
      k.fillText('LE BUS À 1 €', l * 0.54, h / 2 + 8);
      blason(k, l * 0.9, 16, 126, 162);
    }),
  busGirouette: () =>
    dessin(1024, 128, (k, l, h) => {
      k.fillStyle = '#101010';
      k.fillRect(0, 0, l, h);
      k.fillStyle = '#ffb51e';
      police(k, 92, 700);
      k.fillText('66  CANOHÈS - PERPIGNAN', l / 2, h / 2 + 4);
    }),
  busCote: () =>
    dessin(512, 96, (k, l, h) => {
      k.fillStyle = '#101010';
      k.fillRect(0, 0, l, h);
      k.fillStyle = '#ffb51e';
      police(k, 66, 700);
      k.fillText('66 PERPIGNAN', l / 2, h / 2 + 3);
    }),
  utilitaire: () =>
    dessin(1024, 256, (k, l, h) => {
      k.clearRect(0, 0, l, h);
      blason(k, 40, 34, 140, 186);
      k.fillStyle = '#1b3f7d';
      police(k, 104, 900);
      k.textAlign = 'left';
      k.fillText('Fruits du 66', 215, 100);
      k.fillStyle = '#c4161c';
      police(k, 60, 700);
      k.textAlign = 'left';
      k.fillText('Abricots et pêches', 218, 190);
    }),
  secu: () =>
    dessin(1024, 128, (k, l, h) => {
      k.clearRect(0, 0, l, h);
      k.fillStyle = '#17375e';
      police(k, 88, 800);
      k.fillText('SÉCURITÉ CIVILE', l / 2, h / 2 + 4);
    }),
  dragon: () =>
    dessin(1024, 160, (k, l, h) => {
      k.clearRect(0, 0, l, h);
      k.fillStyle = '#c4161c';
      police(k, 128, 900);
      k.fillText('DRAGON 66', l / 2, h / 2 + 6);
    }),
  immat: () =>
    dessin(512, 128, (k, l, h) => {
      k.clearRect(0, 0, l, h);
      k.fillStyle = '#17375e';
      police(k, 104, 800);
      k.fillText('F-CATA', l / 2, h / 2 + 4);
    }),
  numero: () =>
    dessin(256, 256, (k, l, h) => {
      k.clearRect(0, 0, l, h);
      k.fillStyle = '#17375e';
      police(k, 210, 900);
      k.fillText('66', l / 2, h / 2 + 10);
    }),
  blason: () =>
    dessin(256, 336, (k, l, h) => {
      k.clearRect(0, 0, l, h);
      blason(k, 4, 4, l - 8, h - 8);
    }),
  sangetor: () =>
    dessin(64, 256, (k, l, h) => {
      k.fillStyle = '#fcdd09';
      k.fillRect(0, 0, l, h);
      k.fillStyle = '#da121a';
      for (let i = 0; i < 4; i++) k.fillRect(0, (h * (1 + 2 * i)) / 9, l, h / 9);
    }),
  cadran: () =>
    dessin(512, 192, (k, l, h) => {
      k.fillStyle = '#0c0e11';
      k.fillRect(0, 0, l, h);
      for (const x of [120, 392]) {
        k.strokeStyle = '#dfe7ee';
        k.lineWidth = 5;
        k.beginPath();
        k.arc(x, 104, 74, 2.4, 7.02);
        k.stroke();
        for (let i = 0; i <= 10; i++) {
          const a = 2.4 + i * 0.462;
          k.lineWidth = i % 2 ? 3 : 6;
          k.beginPath();
          k.moveTo(x + 72 * Math.cos(a), 104 + 72 * Math.sin(a));
          k.lineTo(x + 58 * Math.cos(a), 104 + 58 * Math.sin(a));
          k.stroke();
        }
      }
      k.fillStyle = '#66d17a';
      police(k, 26, 700);
      k.fillText('66', 256, 60);
    }),
};

// Fabrique de matières pour un véhicule. `partagees` : matières communes à tous ; peinture et feux sont propres à chaque véhicule (couleur, allumage).
export function creeMatieres(env, detail) {
  let ciel = env;
  const suivies = new Set(),
    suit = m => {
      suivies.add(m);
      return m;
    };
  const partagees = new Map(),
    textures = new Map(),
    P = THREE.MeshStandardMaterial;
  const mat = o => {
    const m = suit(new P({ envMap: ciel, envMapIntensity: 0.9, ...o }));
    m.userData.partage = true;
    return m;
  };
  const texture = n => {
    if (!textures.has(n)) textures.set(n, TEXTURES[n]());
    return textures.get(n);
  };
  const REGLES = {
    blanc: { color: 0xf2f2ee, roughness: 0.32, metalness: 0.05 },
    noir: { color: 0x17181a, roughness: 0.55, metalness: 0.1 },
    feufond: { color: 0x5a0a0f, roughness: 0.07, metalness: 0.25, envMapIntensity: 1.1 },
    noirmat: { color: 0x141516, roughness: 0.95, envMapIntensity: 0.3 },
    pneu: { color: 0x1a1b1d, roughness: 0.93, envMapIntensity: 0.35 },
    jante: { color: 0xb9bec5, roughness: 0.28, metalness: 0.85 },
    acier: { color: 0x7f858c, roughness: 0.42, metalness: 0.8 },
    chrome: { color: 0xdfe3e8, roughness: 0.12, metalness: 1 },
    interieur: { color: 0x26282c, roughness: 0.9, envMapIntensity: 0.25 },
    siege: { color: 0x3b3e46, roughness: 0.85, envMapIntensity: 0.3 },
    verre: { color: 0x3c4f5c, roughness: 0.04, metalness: 0.35, transparent: true, opacity: 0.42, envMapIntensity: 1.5, depthWrite: false },
    verrefonce: { color: 0x141d25, roughness: 0.06, metalness: 0.5, envMapIntensity: 1.3 },
    helice: { color: 0x202226, roughness: 0.5 },
    bois: { color: 0x8a6238, roughness: 0.7 },
  };
  function commune(n) {
    if (partagees.has(n)) return partagees.get(n);
    let m;
    if (n.startsWith('image:')) {
      const t = texture(n.slice(6));
      m = mat({ map: t, transparent: true, roughness: 0.4, metalness: 0.05, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -2 });
    } else if (n === 'image2:cadran') m = mat({ map: texture('cadran'), emissiveMap: texture('cadran'), emissive: 0xffffff, emissiveIntensity: 0.5 });
    else
      m = mat(
        REGLES[n] || {
          color: TEINTES[n] ?? 0xff00ff,
          roughness: /^(peau|habit|casquette|cheveux)/.test(n) ? 0.8 : 0.38,
          metalness: 0.05,
          envMapIntensity: /^(peau|habit|casquette|cheveux)/.test(n) ? 0.35 : 0.8,
        },
      );
    partagees.set(n, m);
    return m;
  }
  const verni = detail >= 2,
    Peint = verni ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  function pour(couleur, couleur2, satine = false) {
    // jeu de matières d'un véhicule
    const propres = new Map(),
      faire = {
        peinture: () =>
          new Peint({
            color: couleur,
            roughness: verni ? 0.52 : 0.34,
            metalness: 0.12,
            envMap: ciel,
            envMapIntensity: 0.6,
            ...(verni ? { clearcoat: satine ? 0.22 : 0.75, clearcoatRoughness: satine ? 0.35 : 0.06 } : {}),
          }),
        peinture2: () => new P({ color: couleur2 ?? 0xf2f2ee, roughness: 0.3, metalness: 0.12, envMap: ciel, envMapIntensity: 0.9 }),
        phare: () =>
          new P({
            color: 0x59636b,
            roughness: 0.08,
            metalness: 0.6,
            envMap: ciel,
            envMapIntensity: 1.2,
            emissive: 0xfff3cf,
            emissiveIntensity: 0.05,
          }),
        lueurjour: () => new P({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 1.1, roughness: 0.3 }),
        lueurstop: () => new P({ color: 0xb0161b, roughness: 0.18, metalness: 0.1, envMap: ciel, emissive: 0xff1410, emissiveIntensity: 0.12 }),
        lueurrecul: () => new P({ color: 0xdadada, roughness: 0.2, envMap: ciel, emissive: 0xffffff, emissiveIntensity: 0 }),
        lueurcligG: () => new P({ color: 0xc87416, roughness: 0.2, envMap: ciel, emissive: 0xff8a00, emissiveIntensity: 0 }),
        lueurcligD: () => new P({ color: 0xc87416, roughness: 0.2, envMap: ciel, emissive: 0xff8a00, emissiveIntensity: 0 }),
        lueurgyro: () => new P({ color: 0x2b5fd8, roughness: 0.2, envMap: ciel, emissive: 0x2f6bff, emissiveIntensity: 0.15 }),
      };
    return n => {
      if (!faire[n]) return commune(n);
      if (!propres.has(n)) propres.set(n, suit(faire[n]()));
      return propres.get(n);
    };
  }
  /** Remplace le petit ciel dessiné par le vrai ciel du jeu (J.envCiel) dans toutes les matières déjà faites et à venir. */
  function changeCiel(t) {
    if (t === ciel) return;
    for (const m of suivies) if (m.envMap === ciel) m.envMap = t;
    ciel = t;
  }
  return {
    commune,
    pour,
    texture,
    suit,
    changeCiel,
    get ciel() {
      return ciel;
    },
  };
}
