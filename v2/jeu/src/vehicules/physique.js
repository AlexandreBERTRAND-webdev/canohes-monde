// Physique de conduite, sans rendu : utilisée par le jeu (voiture.js) et par les essais Node (essais/test_conduite.mjs).
// Modèle bicyclette à pas fixe, pneus à adhérence limitée, stabilisation, suspension, gravité dans les pentes, collisions par cercles.
// Repère : x est, y nord, cap trigonométrique ; latéral et direction positifs vers la gauche ; roulis positif = penche à droite ; tangage positif = nez en haut.
import { SURFACES } from './catalogue.js';
import { creeSolLisse } from './sol_lisse.js';
import { niveauEau, estEau } from './niveau_eau.js';
import { creeMurs } from './murs.js';
import { creeBasCote } from './bas_cote.js';

export const PAS = 1 / 120;
const G = 9.81,
  GUE = 0.7, // m d'eau : au-delà la voiture flotte
  VSERRE = 8; // m/s : volant tenu à fond, elle ralentit jusque-là pour prendre un angle de rue
const borne = (v, a, b) => (v < a ? a : v > b ? b : v);
const versZero = (v, d) => (Math.abs(v) <= d ? 0 : v - Math.sign(v) * d);

export function creeVoiture(monde) {
  const e = {
    // état du véhicule
    x: 0,
    y: 0,
    z: undefined,
    cap: 0,
    v: 0,
    vy: 0,
    r: 0,
    dir: 0,
    frein: 0,
    vz: 0,
    tangage: 0,
    roulis: 0,
    tangSol: 0,
    roulSol: 0,
    tangDyn: 0,
    vTangDyn: 0,
    roulDyn: 0,
    vRoulDyn: 0,
    acc: 0,
    ay: 0,
    roues: [0, 0, 0, 0],
    surface: SURFACES.route,
    surRoute: true,
    route: null,
    glisse: 0,
    enLair: false,
    enEau: 0,
    fond: 0, // hauteur d'eau sous la voiture
    surface0: null,
    contact: 0,
    choc: 0,
    bloque: 0,
    touche: 0, // 0,5 au contact d'un mur, puis retombe
    face: 0, // attaque de ce mur : 0 on le longe, 1 on est nez dedans
    nxMur: 0, // direction qui en sort
    nyMur: 0,
    appui: 0, // 0..1 : volant tenu à fond, la voiture mord et tourne court
    recule: 0,
    dureeArret: 0,
    distance: 0,
    vCible: 0,
  };
  const profil = creeSolLisse(monde),
    basCote = (monde.basCote ||= creeBasCote(monde)), // déjà créé par objets/tuiles.js : le mobilier, les clôtures et les piétons s'en servent aussi
    murs = creeMurs(monde),
    sain = { x: 0, y: 0, cap: 0 }, // dernière place sûre, hors des murs
    tient = { x: 0, y: 0, cap: 0 }, // dernière place où elle tient, contre un mur ou non
    fil = []; // les places libres d'où elle vient, la dernière à la fin : le chemin de sortie quand elle est prise au fond d'un passage étroit
  let F = null,
    n = 0;

  function pose(x, y, cap, v = 0, z) {
    Object.assign(e, {
      x,
      y,
      cap,
      v,
      vy: 0,
      r: 0,
      dir: 0,
      appui: 0,
      frein: 0,
      vz: 0,
      tangDyn: 0,
      vTangDyn: 0,
      roulDyn: 0,
      vRoulDyn: 0,
      enLair: false,
      enEau: 0,
      fond: 0,
      surface0: null,
      contact: 0,
      choc: 0,
      bloque: 0,
      touche: 0,
      face: 0,
      recule: 0,
      dureeArret: 0,
    });
    Object.assign(sain, { x, y, cap });
    Object.assign(tient, sain);
    fil.length = 0;
    e.z = monde.hauteurEn(x, y, z);
    lisSol(true);
    e.z = sol.z;
    e.tangage = e.tangSol;
    e.roulis = e.roulSol;
    lisSurface();
  }
  const regle = f => {
    F = f;
  };

  // Courbure (1/m) obtenue volant à fond à la vitesse v : grande en ville, douce à haute vitesse. L'accélération latérale reste confortable.
  const courbureMax = (v = e.v, adh = e.surface.adh) => {
    const serre = Math.tan(F.braquage) / F.empattement,
      a = Math.min(F.ay, 0.82 * G * F.adh * adh) * (1 + 0.55 * e.appui);
    return Math.min(serre, a / Math.max(1, v * v));
  };

  // ── sol sous les quatre roues ──
  const sol = { z: 0, pente: 0, haut: [0, 0, 0, 0] };
  const L = [0, 0, 0, 0];
  let pasSol = 2 * PAS,
    guide = false; // conduite automatique
  // Un pneu enveloppe une marche isolée (bord de chaussée, trottoir) : la hauteur lue ne varie jamais plus vite qu'une forte pente parcourue à cette vitesse.
  function lisSol(net) {
    const vif = (0.7 + Math.abs(e.v) * (e.surRoute ? 0.24 : 0.4)) * pasSol;
    const c = Math.cos(e.cap),
      s = Math.sin(e.cap),
      av = F.av,
      ar = F.empattement - F.av,
      d = F.voie / 2;
    profil.prepare(e, net);
    for (let i = 0; i < 4; i++) {
      const a = i < 2 ? av : -ar,
        b = i & 1 ? -d : d; // 0 avant gauche, 1 avant droite, 2 arrière gauche, 3 arrière droite
      const x = e.x + c * a - s * b,
        y = e.y + s * a + c * b,
        dessus = guide ? undefined : basCote(x, y, e.z), // trottoir ou accotement dessiné au-dessus du relief
        brut = dessus === undefined || monde.routeEn(x, y, e.z, 0) ? undefined : dessus,
        h = brut === undefined ? profil.corrige(e, a, monde.hauteurEn(x, y, e.z)) : Math.max(brut, profil.corrige(e, a, brut));
      const bas = e.surface0 === null ? h : Math.max(h, e.surface0 - 0.5 + 0.05 * Math.sin(n * 0.018 + i * 1.3)); // dans l'eau, la voiture flotte un instant
      const q = bas - L[i],
        m = vif + (guide ? 0 : Math.max(0, Math.abs(q) - 0.3) * 0.15); // longue montée raide : la roue rattrape le sol au lieu de s'y enfoncer
      L[i] = net || Math.abs(h - L[i]) > 3.5 ? bas : L[i] + borne(q * 0.55, -m, m);
    }
    const hav = (L[0] + L[1]) / 2,
      har = (L[2] + L[3]) / 2;
    sol.z = har + ((hav - har) * ar) / F.empattement;
    const t = Math.atan2(hav - har, F.empattement),
      r = Math.atan2((L[0] + L[2] - L[1] - L[3]) / 2, F.voie),
      k = net ? 1 : 0.17;
    e.tangSol += (borne(t, -0.7, 0.7) - e.tangSol) * k;
    e.roulSol += (borne(F.penche ? 0 : r, -0.5, 0.5) - e.roulSol) * k;
  }
  function lisSurface() {
    const q = monde.routeEn(e.x, e.y, e.z, 0.4);
    e.route = q;
    e.surRoute = !!q && q.r.n !== 5;
    e.surface = q ? (q.r.n === 5 ? SURFACES.chemin : SURFACES.route) : SURFACES[monde.natureEn(e.x, e.y)] || SURFACES[0];
  }

  // ── longitudinal : moteur, freins, pente, air ──
  function longitudinal(dt, cmd, aide) {
    const s = e.surface,
      vmax = Math.min((cmd.vmax || 90) / 3.6, F.vmax / 3.6);
    let cible = Math.min(vmax, e.enEau > 0 ? (e.fond > GUE ? 3 : 8) : 99); // dans l'eau peu profonde, on passe à gué ; ailleurs, le terrain ne limite rien
    if (aide && aide.v < cible) cible = Math.max(0, aide.v);
    e.vCible = cible;
    e.frein += (cmd.frein - e.frein) * Math.min(1, dt * (cmd.frein > e.frein ? 9 : 16)); // pédale de frein progressive
    const pousse = Math.max(cmd.elan ? 4 : 0, Math.min(F.amax * Math.min(1, s.adh + 0.15), (F.kW * 1000) / (F.masse * Math.max(2.5, Math.abs(e.v))))), // elan : décoller d'un mur, même à vélo ou en tracteur
      adh = F.frein * s.adh;
    let a = 0,
      retient = 0; // a : pousse ; retient : freine sans jamais inverser
    const pente = e.enLair ? 0 : -G * Math.sin(e.tangSol),
      grimpe = v => borne((Math.min(cible, 4) - v) / 1.5, 0, 1); // talus, fossé, montagne : on monte partout, au pas s'il le faut
    if (cmd.gaz > 0.02) {
      if (e.v < -0.2) retient += Math.max(adh, 3 + Math.max(0, -pente)) * cmd.gaz;
      else a += Math.max(pousse * borne((cible - e.v) / 1.6, 0, 1), (1.6 - pente) * grimpe(e.v)) * cmd.gaz;
    }
    if (e.v > cible) retient += Math.min(5.8 * s.adh, 0.3 + (e.v - cible) * 4); // limiteur, ou virage annoncé par l'aide
    if (cmd.gaz <= 0.02 && cmd.frein <= 0.02) retient += 1.15 + 0.012 * Math.abs(e.v); // frein moteur
    if (cmd.leve && e.v > VSERRE) {
      // il tient le volant à fond : la voiture ralentit d'elle-même, franchement, pour tourner vraiment
      const f = cmd.leve * Math.min(1, (e.v - VSERRE) / 3);
      a *= 1 - f;
      retient += 10 * s.adh * f;
    }
    if (e.v > 0.4 || !cmd.recule) retient += adh * e.frein;
    else if (cmd.frein > 0.3) a -= Math.max(Math.min(pousse, cmd.vif ? 4.2 : 2.6) * borne(((cmd.elan ? Math.max(15, F.vmaxAR) : F.vmaxAR) / 3.6 + e.v) / 1.2, 0, 1), (1.6 + pente) * grimpe(-e.v)) * cmd.frein;
    retient += cmd.main * 6.5 * s.adh;
    if (cmd.pivote && e.v * (cmd.recule ? -1 : 1) < 0) retient += 14; // manoeuvre : on change de sens sans attendre
    retient += 0.12 + ((0.5 * 1.2 * F.aireCx) / F.masse) * e.v * e.v;
    if (Math.abs(e.v) < 0.35 && cmd.gaz <= 0.02 && a === 0) retient += Math.max(3.6, Math.abs(pente) + 0.5); // à l'arrêt, la voiture tient dans la côte
    if (e.enLair) {
      a = 0;
      retient = 0;
    }
    const v0 = e.v,
      libre = e.v + (a + pente) * dt;
    e.v = versZero(libre, retient * dt);
    e.acc += ((e.v - v0) / dt - e.acc) * Math.min(1, dt * 14);
  }

  // Dégagement contre un mur (conducteur.js) : la voiture tourne plus court que son braquage, pour repartir vite.
  const pivote = (dt, cmd) => {
    if (cmd.pivote) e.r += (cmd.pivote - e.r) * Math.min(1, dt * 9);
  };

  // ── latéral : bicyclette, pneus saturés, stabilisation ; cinématique pure à très basse vitesse ──
  const pneu = a => Math.sin(1.45 * Math.atan(11 * a));
  function lateral(dt, dirVoulue, cmd) {
    const v = e.v,
      av = Math.abs(v),
      vite = 3.6 - 1.4 * Math.min(1, av / 40); // vitesse de rotation du volant : plus calme quand on roule vite
    const pas = (Math.abs(dirVoulue) < Math.abs(e.dir) || dirVoulue * e.dir < 0 ? 1.7 : 1) * vite * dt;
    e.dir += borne(dirVoulue - e.dir, -pas, pas);
    e.appui += borne((v > 0 ? cmd.serre || 0 : 0) - e.appui, -6 * dt, 4 * dt);
    const mu = F.adh * e.surface.adh * (1 + 0.55 * e.appui),
      k = e.dir * courbureMax(v),
      a = F.av,
      b = F.empattement - F.av,
      rVoulu = v * k;
    const rc = rVoulu,
      vyc = b * rc; // cinématique : l'essieu arrière suit
    if (av < 2.5 || F.penche) {
      e.r += (rc - e.r) * Math.min(1, dt * 14);
      e.vy += (vyc * (av < 2.5 ? 1 : 0.2) - e.vy) * Math.min(1, dt * 12);
      e.glisse = 0;
      pivote(dt, cmd);
      e.ay = v * e.r;
      return;
    }
    const delta = Math.atan(k * F.empattement),
      sg = Math.sign(v),
      lache = cmd.main > 0.4 ? 0.45 : 1;
    const af = Math.atan2(e.vy + a * e.r, av) - delta * sg,
      ar = Math.atan2(e.vy - b * e.r, av);
    const Ff = -mu * G * (b / F.empattement) * pneu(af),
      Fr = -mu * G * (a / F.empattement) * pneu(ar) * lache; // forces par kilo
    const Iz = a * b * 1.05; // inertie en lacet par kilo
    e.vy += (Ff + Fr - v * e.r) * dt;
    e.r += ((a * Ff - b * Fr) / Iz) * dt + (rVoulu - e.r) * Math.min(1, dt * (lache < 1 ? 1.2 : 5)); // stabilisation électronique
    const m = borne((av - 2.5) / 4, 0, 1); // fondu avec la cinématique entre 9 et 23 km/h
    e.r += (rc - e.r) * (1 - m) * Math.min(1, dt * 14);
    e.vy += (vyc - e.vy) * (1 - m) * Math.min(1, dt * 12);
    e.vy *= 1 - dt * 0.8;
    pivote(dt, cmd);
    e.ay = Ff + Fr;
    e.glisse = Math.abs(ar) > 0.12 ? Math.min(1, (Math.abs(ar) - 0.12) * 5) : 0;
  }

  // ── collisions : cercles le long du véhicule contre le contour des murs (murs.js) ; on glisse, on ne traverse pas ──
  const cercles = () => {
    const R = Math.min(F.larg / 2 + 0.05, 1.1),
      n = Math.max(2, Math.ceil((F.long - 2 * R) / 0.9) + 1),
      t = [];
    for (let i = 0; i < n; i++) t.push([-F.long / 2 + R + ((F.long - 2 * R) * i) / (n - 1), R, i === n - 1 ? 1 : i ? 0 : -1]);
    return t;
  };
  let CER = null,
    cerPour = null;
  const obst = (x, y) => murs.obst(x, y, e.z);
  function collisions(dt, cmd) {
    if (cerPour !== F) {
      CER = cercles();
      cerPour = F;
    }
    murs.rafraichit(e.z);
    let touche = false,
      serre = 0,
      nx = 0,
      ny = 0;
    for (let tour = 0; tour < 2; tour++)
      for (const [a, R, bout] of CER) {
        const c = Math.cos(e.cap),
          s = Math.sin(e.cap),
          p = murs.penetre(e.x + c * a, e.y + s * a, R, e.z);
        if (!p) continue;
        touche = true;
        if (p.dedans) {
          echappe();
          return;
        }
        // les flancs sont droits : un poteau ou un angle de maison glisse le long, il ne s'accroche pas entre deux cercles
        const long = c * p.nx + s * p.ny,
          lat = -s * p.nx + c * p.ny;
        if ((bout > 0 ? long > 0 : bout < 0 ? long < 0 : true) && Math.abs(lat) > 0.3) {
          p.nx = -s * Math.sign(lat);
          p.ny = c * Math.sign(lat);
        }
        if (tour) serre = Math.max(serre, p.prof);
        nx += p.nx;
        ny += p.ny;
        heurte(p.nx, p.ny, Math.min(p.prof, 0.3), a, cmd);
      }
    // Prise entre deux murs (elle pivote dans un couloir, ou entre dans un entonnoir) : elle ne va pas plus loin.
    if (serre > 0.2) Object.assign(e, tient, { v: e.v * 0.5, vy: 0, r: 0 });
    else {
      tient.x = e.x;
      tient.y = e.y;
      tient.cap = e.cap;
    }
    const l = Math.hypot(nx, ny);
    if (l > 0.05) Object.assign(e, { nxMur: nx / l, nyMur: ny / l, touche: 0.5 });
    if (!touche) {
      sain.x = e.x;
      sain.y = e.y;
      sain.cap = e.cap;
      const f = fil.at(-1);
      if (!f || Math.hypot(f.x - e.x, f.y - e.y) > 0.4 || Math.abs(f.cap - e.cap) > 0.15) {
        fil.push({ x: e.x, y: e.y, cap: e.cap });
        if (fil.length > 60) fil.shift();
      }
      e.touche = Math.max(0, e.touche - dt);
    }
    if (e.touche > 0.3) longe(dt, cmd);
    else e.face = 0;
    e.contact = touche ? Math.min(1, e.contact + dt * 8) : Math.max(0, e.contact - dt * 1.5);
  }
  /** Touché à `a` mètres devant le centre : on ressort de `prof` dans la direction (nx, ny), et seule la vitesse qui va vers l'obstacle est perdue.
      Sert aussi au trafic : (ox, oy) est alors la vitesse de l'autre voiture. */
  function heurte(nx, ny, prof, a, cmd, ox = 0, oy = 0) {
    e.x += nx * prof;
    e.y += ny * prof;
    const c = Math.cos(e.cap),
      s = Math.sin(e.cap),
      vx = c * e.v - s * e.vy - s * e.r * a - ox,
      vy = s * e.v + c * e.vy + c * e.r * a - oy,
      vn = vx * nx + vy * ny; // vitesse du point touché
    if (vn >= 0) return;
    const bras = a * (c * ny - s * nx),
      libre = cmd && bras * cmd.dir * (e.v < 0 ? -1 : 1) < 0, // il braque pour s'éloigner : l'arrière qui frotte ne l'en empêche pas
      Iz = (F.long * F.long) / 10,
      j = -vn / (1 + (libre ? 0 : (bras * bras) / Iz)), // choc mou
      vt = -vx * ny + vy * nx,
      f = -Math.sign(vt) * Math.min(Math.abs(vt), 0.1 * j); // frottement : presque rien en rasant, davantage si on appuie
    const wx = c * e.v - s * e.vy + nx * j - ny * f,
      wy = s * e.v + c * e.vy + ny * j + nx * f;
    const v0 = Math.abs(e.v);
    e.v = c * wx + s * wy;
    e.vy = -s * wx + c * wy;
    if (v0 > 0.5) e.vz *= Math.min(1, Math.abs(e.v) / v0); // arrêtée en pleine montée, elle ne s'envole pas
    if (!libre) e.r = borne(e.r + (bras * j) / Iz, -2.2, 2.2);
    if (-vn > 0.8) e.choc = Math.max(e.choc, -vn);
  }
  /** Contre un mur et pied sur l'accélérateur : le nez (ou l'arrière en marche arrière) tourne doucement pour longer le mur au lieu de pousser dedans. */
  function longe(dt, cmd) {
    const sens = cmd.recule ? -1 : 1,
      mx = Math.cos(e.cap) * sens,
      my = Math.sin(e.cap) * sens,
      face = -(mx * e.nxMur + my * e.nyMur), // 1 : droit dans le mur ; 0 : on le longe
      cote = Math.sign(mx * e.nyMur - my * e.nxMur) || 1; // de quel côté tourner pour le longer
    e.face = Math.max(0, face);
    if (cmd.pivote || (cmd.recule ? cmd.frein : cmd.gaz) < 0.2 || face < -0.03) return;
    const attaque = Math.asin(borne(face, -1, 1)),
      vise = attaque > 1.1 ? 0.35 : borne(attaque * 5 + 0.25, 0, 2.1); // nez dans le mur : la marche arrière fera mieux
    if (e.r * cote < vise) e.r += (vise * cote - e.r) * Math.min(1, dt * 20);
  }
  /** Prise entre des murs : elle ressort en arrière par où elle est entrée. Ces places étaient libres : rien à toucher en chemin. */
  function rebrousse(dt) {
    let reste = 3.2 * dt,
      angle = 2.6 * dt;
    e.v = -3.2;
    while (fil.length && reste > 0 && angle > 0) {
      const f = fil.at(-1),
        d = Math.hypot(f.x - e.x, f.y - e.y),
        dc = Math.atan2(Math.sin(f.cap - e.cap), Math.cos(f.cap - e.cap)),
        part = Math.min(1, reste / Math.max(1e-6, d), angle / Math.max(1e-6, Math.abs(dc)));
      e.x += (f.x - e.x) * part;
      e.y += (f.y - e.y) * part;
      e.cap += dc * part;
      e.distance += d * part;
      reste -= d * part;
      angle -= Math.abs(dc) * part;
      if (part < 1) break;
      fil.pop();
    }
    e.vy = e.r = e.contact = e.touche = e.bloque = 0;
    for (const p of [sain, tient]) Object.assign(p, { x: e.x, y: e.y, cap: e.cap });
  }
  const libreEn = (x, y, cap) => {
    const c = Math.cos(cap),
      s = Math.sin(cap);
    murs.rafraichit(e.z);
    return (CER || cercles()).every(([a, R]) => !(murs.penetre(x + c * a, y + s * a, R, e.z)?.prof > 0.05));
  };
  /** Un cercle de la largeur de la voiture, posé là, touche-t-il un mur ? */
  const mord = (x, y) => !!murs.penetre(x, y, Math.min(F.larg / 2 + 0.05, 1.1), e.z) || !!(autres.touche && autres.touche(x, y));
  const autres = { touche: null }; // voitures du trafic, renseigné par voiture.js
  /** 0..1 : va-t-on droit dans le mur trouvé en (x, y), ou ne fait-on que le frôler ? */
  const deFace = (x, y, cap) => {
    const n = murs.sens(x - Math.cos(cap) * 0.6, y - Math.sin(cap) * 0.6, e.z);
    return n ? Math.max(0, -(Math.cos(cap) * n[0] + Math.sin(cap) * n[1])) : 1;
  };
  function echappe() {
    // vraiment dans un mur : la dernière place sûre si elle est tout près, sinon la place libre la plus proche
    const pose = (x, y, cap) => Object.assign(e, { x, y, cap, v: 0, vy: 0, r: 0 }) && Object.assign(tient, { x, y, cap });
    if (Math.hypot(sain.x - e.x, sain.y - e.y) < 4 && libreEn(sain.x, sain.y, sain.cap)) return !!pose(sain.x, sain.y, sain.cap);
    for (let r = 0.5; r <= 14; r += 0.5)
      for (let k = 0; k < 16; k++) {
        const a = (k * Math.PI) / 8,
          x = e.x + Math.cos(a) * r,
          y = e.y + Math.sin(a) * r;
        if (libreEn(x, y, e.cap)) return !!pose(x, y, e.cap);
      }
    return false;
  }

  // ── suspension : la caisse suit le plan des roues sans vibrer, plonge au freinage, penche en virage ──
  function suspension(dt) {
    const w = 8,
      h = sol.z,
      vSol = e.v * Math.tan(e.tangSol),
      ecart = e.z - h;
    if (ecart < -1.6 || ecart > 60) {
      e.z = h;
      e.vz = vSol;
    }
    if (ecart > 0.5 || (e.enLair && ecart > 0.03)) {
      e.enLair = true;
      e.vz -= G * dt;
    } // la voiture décolle d'une bosse et retombe
    else {
      if (e.enLair) {
        e.enLair = false;
        const chute = vSol - e.vz;
        if (chute > 4) e.choc = Math.max(e.choc, chute * 0.35);
      }
      e.vz += borne(w * w * borne(h - e.z, -0.4, 0.4) + 1.8 * w * (vSol - e.vz), -9.8, h - e.z > 0.14 ? 90 : 34) * dt; // vers le bas, jamais plus fort que la gravité
    }
    e.z += e.vz * dt;
    if (e.z < h - 0.3) {
      e.z = h - 0.3;
      e.vz = Math.max(e.vz, vSol);
    } // butée de suspension
    const rude = e.surface.rude * Math.min(1, Math.abs(e.v) / 9) * 0.011,
      t = e.distance; // hors-piste : balancement lent, jamais de vibration
    const tv = borne(e.acc, -9, 7) * F.tangage + rude * Math.sin(t * 0.55),
      rv = borne(e.ay, -9, 9) * F.roulis + rude * 1.3 * Math.sin(t * 0.41 + 1.3);
    e.vTangDyn += (70 * (tv - e.tangDyn) - 10.5 * e.vTangDyn) * dt;
    e.tangDyn += e.vTangDyn * dt;
    e.vRoulDyn += (60 * (rv - e.roulDyn) - 9.5 * e.vRoulDyn) * dt;
    e.roulDyn += e.vRoulDyn * dt;
    if (F.penche) e.roulDyn += (-Math.atan((e.v * e.r) / G) * 0.95 - e.roulDyn) * Math.min(1, dt * 6); // deux-roues : penche dans le virage
    e.tangage = e.tangSol + e.tangDyn;
    e.roulis = e.roulSol + e.roulDyn;
    const c = F.voie / 2,
      av = F.av,
      ar = F.empattement - F.av,
      tt = Math.tan(e.tangSol),
      tr = Math.tan(e.roulSol);
    for (let i = 0; i < 4; i++) {
      const a = i < 2 ? av : -ar,
        b = i & 1 ? -c : c;
      e.roues[i] = borne(L[i] - (e.z + a * tt + b * tr), -0.12, 0.12);
    }
  }

  // ── eau et blocage ──
  function eauEtBlocage(dt, cmd) {
    const eau = (!e.route || monde.crue?.(e.x, e.y) > e.z + 0.1) && estEau(monde, e.x, e.y); // une route inondée est dans l'eau, un pont au-dessus non
    if (eau) {
      e.enEau += dt;
      if (e.surface0 === null || n % 12 === 0) {
        e.surface0 = niveauEau(monde, e.x, e.y);
        e.fond = e.surface0 === null ? 0 : e.surface0 - monde.solEn(e.x, e.y);
      }
      e.v -= e.v * Math.min(1, dt * (e.fond > GUE ? 1.4 : e.fond > 0.1 ? 0.35 : 0));
    } else {
      e.enEau = Math.max(0, e.enEau - dt * 2);
      e.surface0 = null;
    }
    const veut = cmd.gaz > 0.3 || (cmd.frein > 0.3 && cmd.recule);
    if (veut && Math.abs(e.v) < 0.9 && !e.enLair && (e.vCible > 1 || cmd.recule)) e.bloque += dt; // arrêtée derrière une voiture, elle n'est pas bloquée
    else if (Math.abs(e.v) > 1.6) e.bloque = Math.max(0, e.bloque - dt * 3);
  }
  // Tout autour, est-ce de l'eau ? (au large : il faut ramener la voiture)
  const auLarge = () =>
    estEau(monde, e.x, e.y) && [0, 1, 2, 3].every(k => estEau(monde, e.x + 6 * Math.cos(k * 1.571), e.y + 6 * Math.sin(k * 1.571)));

  // Un pas de 1/120 s. cmd : { gaz, frein, dir, main, vmax, recule } ; aide : { v } vitesse conseillée ou null.
  function pas(cmd, aide) {
    const dt = PAS;
    n++;
    if (cmd.rebrousse && fil.length) rebrousse(dt);
    else {
      longitudinal(dt, cmd, aide);
      lateral(dt, borne(cmd.dir, -1, 1), cmd);
      const c = Math.cos(e.cap),
        s = Math.sin(e.cap),
        ct = Math.cos(e.tangSol);
      e.x += (c * e.v * ct - s * e.vy) * dt;
      e.y += (s * e.v * ct + c * e.vy) * dt;
      e.cap += e.r * dt;
      e.distance += Math.abs(e.v) * dt;
      collisions(dt, cmd);
    }
    if (n & 1) lisSol(false);
    if (n % 6 === 0) lisSurface();
    suspension(dt);
    eauEtBlocage(dt, cmd);
  }
  // Piloté de l'extérieur (conduite automatique) : la position est imposée, on ne calcule que le contact au sol et la suspension.
  let vuCap = 0,
    vuV = 0;
  function suit(x, y, cap, v, dt, dir = 0, z) {
    if (Math.hypot(x - e.x, y - e.y) > 60 + Math.abs(v) * dt * 3) {
      pose(x, y, cap, v, z); // grand saut : la hauteur dit si l'on arrive sur le pont ou dessous
      vuCap = cap;
      vuV = v;
      return;
    }
    const net = Math.max(1e-3, dt),
      dc = Math.atan2(Math.sin(cap - vuCap), Math.cos(cap - vuCap)),
      a = borne((v - vuV) / net, -9, 6),
      r = dc / net;
    vuCap = cap;
    vuV = v;
    e.x = x;
    e.y = y;
    e.cap = cap;
    e.v = v;
    e.vy = 0;
    e.distance += Math.abs(v) * dt;
    e.dir += (dir - e.dir) * Math.min(1, dt * 8);
    e.acc += (a - e.acc) * Math.min(1, dt * 5);
    e.r += (r - e.r) * Math.min(1, dt * 8);
    e.ay = borne(v * e.r, -7, 7);
    e.frein = e.acc < -0.8 ? 0.5 : 0;
    e.contact = 0;
    e.bloque = 0;
    e.enEau = 0;
    e.appui = 0;
    e.glisse = 0;
    lisSurface();
    const n = Math.max(1, Math.round(dt / PAS)),
      pasGarde = pasSol;
    pasSol = dt;
    guide = true;
    lisSol(false);
    guide = false;
    pasSol = pasGarde;
    for (let i = 0; i < n; i++) suspension(dt / n);
  }
  return {
    etat: e,
    obst,
    pas,
    suit,
    pose,
    regle,
    courbureMax,
    libreEn,
    echappe,
    heurte,
    mord,
    autres,
    deFace,
    auLarge,
    fil,
    get fiche() {
      return F;
    },
  };
}
