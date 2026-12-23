// Guide de voie, sans rendu : reconnaît la route sous la voiture, prévoit la suite (carrefours, ronds-points), donne la ligne à suivre et la vitesse conseillée.
// Sert à l'aide à la conduite. N'utilise que les routes des blocs déjà chargés.
const CASE = 50,
  PASL = 2; // cases de l'index des routes (noyau/monde.js), pas de la ligne de voie
const borne = (v, a, b) => (v < a ? a : v > b ? b : v);
const ecartCap = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function creeGuide(monde) {
  const index = new WeakMap(); // bloc → { pts: Map(case de 4 m → bouts), noms: Map("x,y" → bouts) }
  let plan = [],
    anneau = null,
    ligne = null,
    sLigne = 0,
    refait = 0,
    perdu = 0;

  // ── bouts de routes, pour enchaîner les tronçons ──
  /** Le carrefour de ce bout. Un tronçon de quelques mètres a ses deux carrefours tout près : on prend celui de ce côté, sinon la ligne ferait demi-tour. */
  function noeud(r, bout) {
    const p = r.p,
      i = bout ? p.length - 3 : 0,
      j = bout ? 0 : p.length - 3;
    let mieux = null,
      ecart = 0;
    for (const k of [r.a, r.b]) {
      if (!k) continue;
      const [x, y] = k.split(',').map(Number),
        d = Math.hypot(x - p[i], y - p[i + 1]),
        q = d - Math.hypot(x - p[j], y - p[j + 1]);
      if (d < 14 && q < ecart) {
        ecart = q;
        mieux = k;
      }
    }
    return mieux;
  }
  function bouts(b) {
    let t = index.get(b);
    if (t) return t;
    t = { pts: new Map(), noms: new Map() };
    index.set(b, t);
    const met = (m, k, v) => {
      const q = m.get(k);
      q ? q.push(v) : m.set(k, [v]);
    };
    for (const r of b.meta.routes || []) {
      const p = r.p,
        n = p.length / 3;
      if (n < 2) continue;
      for (const bout of [0, 1]) {
        const i = bout ? n - 1 : 0,
          x = p[i * 3],
          y = p[i * 3 + 1],
          v = { r, bout, x, y, z: p[i * 3 + 2] };
        met(t.pts, Math.floor(x / 4) + ',' + Math.floor(y / 4), v);
        const k = noeud(r, bout);
        if (k) met(t.noms, k, v);
      }
    }
    return t;
  }
  function suites(r, bout) {
    // tronçons qui partent du bout donné
    const p = r.p,
      i = bout ? p.length / 3 - 1 : 0,
      x = p[i * 3],
      y = p[i * 3 + 1],
      z = p[i * 3 + 2],
      nom = noeud(r, bout),
      vus = new Set(),
      res = [];
    const prend = v => {
      const d = Math.hypot(v.x - x, v.y - y);
      if (vus.has(v.r) || Math.abs(v.z - z) > 3.5 || d > 14 || (v.r === r && (v.bout === bout || d > 2.5))) return;
      vus.add(v.r);
      res.push(v);
    };
    const blocs = new Set();
    for (const dx of [-3, 3])
      for (const dy of [-3, 3]) {
        const b = monde.blocEn(x + dx, y + dy);
        if (b) blocs.add(b);
      }
    for (const b of blocs) {
      const t = bouts(b),
        ci = Math.floor(x / 4),
        cj = Math.floor(y / 4);
      for (let a = -1; a <= 1; a++)
        for (let c = -1; c <= 1; c++) for (const v of t.pts.get(ci + a + ',' + (cj + c)) || []) if (Math.hypot(v.x - x, v.y - y) < 2.5) prend(v);
      for (const v of t.noms.get(nom) || []) prend(v);
    }
    return res;
  }

  // cap de la route à `d` mètres du bout, en s'éloignant du bout
  function capSortie(r, bout, d = 10) {
    const p = r.p,
      n = p.length / 3,
      pas = bout ? -1 : 1;
    let i = bout ? n - 1 : 0;
    const x = p[i * 3],
      y = p[i * 3 + 1];
    while (i + pas >= 0 && i + pas < n) {
      i += pas;
      if (Math.hypot(p[i * 3] - x, p[i * 3 + 1] - y) >= d) break;
    }
    return Math.atan2(p[i * 3 + 1] - y, p[i * 3] - x);
  }
  // Cette route mène-t-elle à une impasse ? (1 à 3 tronçons plus loin) : on évite d'y entrer sans y être invité.
  const memoImpasse = new WeakMap();
  function impasse(r, bout, prof = 3) {
    const m = memoImpasse.get(r);
    if (m && m[bout] !== undefined) return m[bout];
    const p = r.p,
      i = bout ? p.length / 3 - 1 : 0,
      x = p[i * 3],
      y = p[i * 3 + 1];
    for (const dx of [-6, 6]) for (const dy of [-6, 6]) if (!monde.blocEn(x + dx, y + dy)) return false; // bord du monde chargé : on ne sait pas
    const S = suites(r, bout).filter(v => v.r !== r && permis(v.r, v.bout ? -1 : 1)),
      v = !S.length || (prof > 1 && longueur(r) < 250 && S.length < 3 && S.every(q => impasse(q.r, q.bout ? 0 : 1, prof - 1)));
    if (prof === 3 || !S.length) {
      const t = m || [];
      t[bout] = v;
      memoImpasse.set(r, t);
    }
    return v;
  }
  const permis = (r, sens) => r.s === 0 || r.s === sens; // sens : 1 dans le sens des points, -1 à rebours

  /** Dans un rond-point : la sortie la plus proche du tout droit, parmi toutes celles de l'anneau. Sans elle, la voiture faisait un tour de trop. */
  function sortieVisee(e, cap) {
    let mieux = null,
      note = 9,
      q = e;
    for (let i = 0; i < 24 && q; i++) {
      let suite = null;
      for (const v of suites(q.r, q.sens > 0 ? 1 : 0)) {
        const sens = v.bout ? -1 : 1;
        if (!permis(v.r, sens)) continue;
        if (v.r.n === 4) {
          suite ||= { r: v.r, sens };
          continue;
        }
        const c = Math.abs(ecartCap(capSortie(v.r, v.bout, 22), cap)) + (v.r.n === 5 ? 0.9 : 0) + (impasse(v.r, v.bout ? 0 : 1) ? 1.3 : 0);
        if (c < note) {
          note = c;
          mieux = v.r;
        }
      }
      q = suite && suite.r !== e.r ? suite : null;
    }
    return mieux;
  }

  // Choix de la suite à un noeud. `envie` : -1 l'enfant tourne à droite, 1 à gauche, 0 rien.
  function choisit(e, envie, an) {
    const fin = e.sens > 0 ? 1 : 0,
      S = suites(e.r, fin);
    if (!S.length) return null;
    const arrive = capSortie(e.r, fin, 9) + Math.PI,
      vise = e.r.n === 4 && an ? sortieVisee(e, an.cap) : null;
    let mieux = null,
      cout = 1e9;
    for (const v of S) {
      const sens = v.bout ? -1 : 1,
        sort = capSortie(v.r, v.bout, 10),
        d = ecartCap(sort, arrive);
      if (!permis(v.r, sens)) continue;
      let c = Math.abs(d) - envie * d * 1.3;
      if (v.r.n === 5) c += 0.9;
      if (impasse(v.r, v.bout ? 0 : 1)) c += envie ? 0.4 : 1.3;
      if (e.r.n === 2 && v.r.n === 3) c += envie < 0 ? 0 : 0.6; // on reste sur l'autoroute
      if (v.r.num && v.r.num === e.r.num) c -= 0.12;
      if (v.r.nom && v.r.nom === e.r.nom) c -= 0.1;
      if (Math.abs(d) > 2.6) c += 3; // demi-tour : en dernier recours
      if (e.r.n === 4) {
        // dans un rond-point : tout droit, sauf envie contraire
        const tout = an ? an.tour > 1.05 : false;
        if (v.r.n === 4) c = envie > 0 && !tout ? -1 : 0.5;
        else c = envie < 0 || tout ? -2 : v.r === vise ? -0.5 : 2;
      }
      if (c < cout) {
        cout = c;
        mieux = { r: v.r, sens };
      }
    }
    return mieux;
  }

  // ── route sous la voiture : la plus proche dont la direction colle au cap ──
  function trouve(x, y, z, cap) {
    const b = monde.blocEn(x, y);
    if (!b || !b.cases) return null;
    const t = b.cases.get(Math.floor(x / CASE) * 100000 + Math.floor(y / CASE));
    if (!t) return null;
    let mieux = null,
      cout = 1e9;
    for (let k = 0; k < t.length; k += 2) {
      const r = t[k],
        q = monde.projette(r, t[k + 1], x, y);
      if (q.d > r.l / 2 + 10 || Math.abs(q.z - z) > 3) continue;
      const d = ecartCap(cap, q.cap),
        sens = Math.abs(d) < Math.PI / 2 ? 1 : -1,
        ang = sens > 0 ? Math.abs(d) : Math.PI - Math.abs(d);
      let c = Math.max(0, q.d - r.l / 2) * 0.35 + (q.d / r.l) * 0.5 + ang * 1.4 + (r.n === 5 ? 0.6 : 0) + (permis(r, sens) ? 0 : 0.5);
      if (plan.length && plan[0].r === r) c -= 0.35;
      else if (plan.length > 1 && plan[1].r === r) c -= 0.2;
      if (c < cout) {
        cout = c;
        mieux = { r, sens, q, ang, dehors: q.d - r.l / 2 };
      }
    }
    return mieux;
  }

  const longueur = r => r.cum[r.cum.length - 1];
  function decalage(r, x, lat) {
    // place dans la chaussée, vers la droite du sens de marche
    if (r.n === 4) return 0.3;
    const l = r.l;
    if (r.s === 0) return l < 3.6 ? 0 : borne(l / 4, 0, l / 2 - 1.15);
    const voies = Math.max(1, r.vo || Math.round(l / 3.5));
    if (voies < 2 || l < 6) return 0;
    const lv = l / voies,
      k = borne(Math.round((-lat + l / 2) / lv - 0.5), 0, voies - 1);
    return (k + 0.5) * lv - l / 2; // on garde sa file
  }

  // Construit la ligne de voie sur `dist` mètres.
  function trace(ici, dist, envie, portee, lat) {
    const k = plan.findIndex(p => p.r === ici.r && p.sens === ici.sens),
      e0 = k >= 0 ? plan[k] : { r: ici.r, sens: ici.sens };
    const suivi = k >= 0 ? plan.slice(k) : [e0];
    if (e0.r.n === 4) {
      if (!anneau) anneau = { cap: capSortie(e0.r, 0) + (e0.sens < 0 ? Math.PI : 0), tour: 0 };
    } else if (!suivi.some(p => p.r.n === 4)) anneau = null;
    let s0 = ici.sens > 0 ? ici.q.s : longueur(e0.r) - ici.q.s,
      reste = dist + s0,
      P = [],
      fini = false,
      an = anneau ? { ...anneau } : null,
      avant = 0;
    const neuf = [],
      fenetre = [Math.max(4 + portee.v * 0.6, (portee.v * portee.v - 30) / 9), 0];
    fenetre[1] = fenetre[0] + 22 + portee.v; // carrefours où l'on a le temps de tourner
    let dejaVoulu = envie !== 0 && suivi.some(p => p.voulu === envie);
    for (let i = 0; i < 40; i++) {
      let e;
      if (i === 0) e = e0;
      else {
        const loin = avant - s0,
          prec = neuf[i - 1];
        e = i < suivi.length ? suivi[i] : choisit(prec, 0, an);
        if (envie && !dejaVoulu && loin >= fenetre[0] && loin <= fenetre[1]) {
          const autre = choisit(prec, envie, an);
          if (autre && (!e || autre.r !== e.r)) {
            e = { ...autre, voulu: envie };
            suivi.length = 0;
            dejaVoulu = true;
          }
        }
        if (!e) {
          fini = true;
          break;
        }
        if (e.r.n === 4 && prec.r.n !== 4) {
          an = { cap: capSortie(prec.r, prec.sens > 0 ? 1 : 0, 18) + Math.PI, tour: 0 };
          anneau = anneau || { ...an };
        }
        if (e.r.n !== 4 && prec.r.n === 4) an = null;
      }
      neuf.push(e);
      const p = e.r.p,
        n = p.length / 3,
        d = decalage(e.r, 0, i === 0 ? lat : 0),
        L = longueur(e.r),
        prec = neuf[i - 1],
        change = !!prec && e.r.n !== 4 && Math.abs(ecartCap(capSortie(e.r, e.sens > 0 ? 0 : 1), capSortie(prec.r, prec.sens > 0 ? 1 : 0) + Math.PI)) > 0.6 && suites(prec.r, prec.sens > 0 ? 1 : 0).length > 1; // on change de rue au carrefour : c'est un choix, pas un virage de la route
      for (let j = 0; j < n; j++) {
        const q = e.sens > 0 ? j : n - 1 - j;
        P.push([p[q * 3], p[q * 3 + 1], d, e.r.l, change && j === 0]);
      }
      if (e.r.n === 4 && an) an.tour += L / (Math.PI * 2 * rayonAnneau(e.r));
      avant += L;
      reste -= L;
      if (reste <= 0) break;
    }
    plan = neuf;
    return lisse(P, s0, dist, fini);
  }
  function rayonAnneau(r) {
    // rayon estimé par la courbure du tronçon
    if (r.ray) return r.ray;
    const p = r.p,
      n = p.length / 3,
      L = longueur(r);
    let t = 0;
    for (let i = 1; i < n - 1; i++)
      t += Math.abs(
        ecartCap(Math.atan2(p[i * 3 + 4] - p[i * 3 + 1], p[i * 3 + 3] - p[i * 3]), Math.atan2(p[i * 3 + 1] - p[i * 3 - 2], p[i * 3] - p[i * 3 - 3])),
      );
    return (r.ray = borne(t > 0.05 ? L / t : 14, 6, 60));
  }

  // Rééchantillonne tous les 2 m à partir de la voiture, arrondit les angles, décale sur la voie, calcule la courbure.
  function lisse(P, s0, dist, fini) {
    const X = [],
      Y = [],
      D = [],
      W = [],
      choix = []; // mètres, le long de la ligne, des carrefours où elle change de rue
    let s = 0,
      vise = Math.max(0, s0 - 8);
    const debut = vise;
    for (let i = 0; i + 1 < P.length; i++) {
      const [x, y, d, l] = P[i],
        [x2, y2, d2] = P[i + 1],
        L = Math.hypot(x2 - x, y2 - y);
      if (P[i][4]) choix.push(s - debut);
      if (L < 1e-6) continue;
      while (vise <= s + L && X.length < 260) {
        const u = (vise - s) / L;
        X.push(x + (x2 - x) * u);
        Y.push(y + (y2 - y) * u);
        D.push(d + (d2 - d) * u);
        W.push(l);
        vise += PASL;
        if (vise - s0 > dist) break;
      }
      s += L;
      if (vise - s0 > dist) break;
    }
    const n = X.length;
    if (n < 3) return null;
    const floute = (T, tours) => {
      for (let k = 0; k < tours; k++) {
        let av = T[0];
        for (let i = 1; i < n - 1; i++) {
          const v = T[i];
          T[i] = (av + 2 * v + T[i + 1]) / 4;
          av = v;
        }
      }
    };
    // Route étroite : on arrondit moins, sinon la ligne coupe l'angle par l'herbe.
    floute(X, 3);
    floute(Y, 3);
    const X3 = X.slice(),
      Y3 = Y.slice();
    floute(X, 4);
    floute(Y, 4);
    floute(D, 14);
    const E = W.map(l => borne((5.6 - l) / 1.8, 0, 1));
    floute(E, 6);
    for (let i = 0; i < n; i++) {
      X[i] += (X3[i] - X[i]) * E[i];
      Y[i] += (Y3[i] - Y[i]) * E[i];
    }
    const U = new Float64Array(n),
      V = new Float64Array(n),
      K = new Float64Array(n),
      B = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1),
        b = Math.min(n - 1, i + 1),
        dx = X[b] - X[a],
        dy = Y[b] - Y[a],
        L = Math.hypot(dx, dy) || 1;
      U[i] = X[i] + (dy / L) * D[i];
      V[i] = Y[i] - (dx / L) * D[i];
      B[i] = W[i]; // décalage vers la droite
    }
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1),
        b = Math.min(n - 1, i + 1),
        m = i;
      if (m === a || m === b) continue;
      const c1 = Math.atan2(V[m] - V[a], U[m] - U[a]),
        c2 = Math.atan2(V[b] - V[m], U[b] - U[m]);
      K[i] = ecartCap(c2, c1) / (((b - a) / 2) * PASL);
    }
    return { n, X: U, Y: V, CX: X, CY: Y, K, l: B, choix, fini, longueur: (n - 1) * PASL, depart: s0 - debut };
  }

  // Projection de la voiture sur la ligne : indice réel, écart latéral (positif = à gauche), cap de la ligne.
  // Dans une épingle, les deux branches se touchent : on préfère celle qui va dans le sens de la voiture.
  function situe(x, y, i0, cap) {
    let mieux = 1e9,
      res = null;
    const L = ligne,
      a = Math.max(0, Math.floor(i0) - 4),
      b = Math.min(L.n - 2, Math.floor(i0) + 12);
    for (let i = a; i <= b; i++) {
      const dx = L.X[i + 1] - L.X[i],
        dy = L.Y[i + 1] - L.Y[i],
        l2 = dx * dx + dy * dy || 1e-9,
        u = borne(((x - L.X[i]) * dx + (y - L.Y[i]) * dy) / l2, 0, 1);
      const d = Math.hypot(x - L.X[i] - dx * u, y - L.Y[i] - dy * u);
      const l = Math.sqrt(l2),
        note = d + 2 * (1 - (Math.cos(cap) * dx + Math.sin(cap) * dy) / l);
      if (note < mieux) {
        mieux = note;
        res = { i: i + u, lat: (-(x - L.X[i]) * dy + (y - L.Y[i]) * dx) / l, cap: Math.atan2(dy, dx) };
      }
    }
    return res;
  }

  // Bien posée sur la ligne déjà tracée, avec de la route devant.
  function surLigne(e) {
    const q = situe(e.x, e.y, sLigne, e.cap);
    return !!q && Math.abs(q.lat) < 1.6 && Math.abs(ecartCap(e.cap, q.cap)) < 1 && (ligne.n - q.i) * PASL > 12 + Math.abs(e.v) * 2;
  }

  // Mise à jour : à appeler à chaque image. Rend null si aucune route n'est suivie, sinon la consigne de l'aide.
  // `suit` : la voiture suit la ligne toute seule, mains lâchées ; `place(aide)` : alors, à combien de mètres de la ligne (positif à gauche).
  function maj(dt, e, envie, suit, place) {
    refait -= dt;
    const av = Math.abs(e.v),
      dist = borne(30 + av * 4.6, 40, 330);
    if (refait <= 0 || !ligne) {
      refait = envie ? 0.12 : 0.25;
      const ici = trouve(e.x, e.y, e.z, e.cap);
      if (suit && ligne && !envie && surLigne(e) && !(ici && plan.some(p => p.r === ici.r && p.sens === ici.sens))) {
        refait = 0.08; // une autre route passe tout près (épingle, carrefour serré) : on garde la sienne
      } else if (!ici || ici.dehors > 9 || ici.ang > 1.25) {
        perdu += 0.25;
        if (perdu > 0.5) {
          ligne = null;
          plan = [];
          anneau = null;
        }
        if (!ligne) return null;
      } else {
        perdu = 0;
        if (anneau && ici.r.n !== 4 && plan.length && plan[0].r === ici.r) anneau = plan.some(p => p.r.n === 4) ? anneau : null;
        if (ici.r.n === 4 && anneau) anneau.tour += (av * refait) / (6.283 * rayonAnneau(ici.r));
        const n = trace(ici, dist, envie, { v: av }, ici.sens * ici.q.lateral);
        if (n) {
          ligne = n;
          sLigne = n.depart / PASL;
          ligne.route = ici.r;
          ligne.dehors = ici.dehors;
        }
      }
    }
    const q = ligne && situe(e.x, e.y, sLigne, e.cap);
    if (!q) return null;
    sLigne = q.i;
    // courbure de la ligne un peu en avant (le volant met un temps à tourner), corrigée par l'écart de cap et l'écart latéral
    const L = ligne,
      ecart = ecartCap(e.cap, q.cap),
      w = 1 / (1.7 + av * 0.27);
    const lat = q.lat - (suit && place ? place({ ligne: L, i: q.i }) : 0),
      courbure =
        courbureMoyenne(L, q.i + (av * 0.08) / PASL, q.i + (0.6 + av * 0.36) / PASL) - 2 * w * Math.sin(ecart) - w * w * borne(lat, -2.2, 2.2);
    const vVirage = vitesse(q.i, L),
      sens = sensVirage; // de quel côté tourne le virage qui fait ralentir : 1 gauche, -1 droite
    return {
      courbure,
      lat: q.lat,
      ecart,
      v: Math.max(Math.min(vVirage, 4), Math.min(vVirage, Math.abs(ecart) > 0.3 ? Math.max(3.2, Math.sqrt(4.4 / Math.max(1e-4, Math.abs(courbure)))) : 99)), // très de travers : on ne réaccélère pas
      vVirage,
      sens,
      vRoute: L.choix.length ? vitesse(q.i, L, L.choix) : vVirage, // la même, sans les carrefours où l'on peut aller tout droit
      l: L.l[Math.floor(q.i)] || L.route.l,
      i: q.i,
      ligne: L,
      route: L.route,
      voulu: envie !== 0 && plan.some(p => p.voulu === envie),
      tourne: prochainVirage(q.i, L, av),
      anneau: !!anneau,
      bout: L.fini ? (L.n - 1 - q.i) * PASL : 999,
    };
  }
  function courbureMoyenne(L, i0, i1) {
    let t = 0,
      n = 0;
    for (let i = Math.max(0, Math.floor(i0)); i <= Math.min(L.n - 1, Math.ceil(i1)); i++) {
      t += L.K[i];
      n++;
    }
    return n ? t / n : 0;
  }
  // Vitesse conseillée dans les virages (accélération latérale confortable), avec la distance pour ralentir. Une route qui s'arrête ne fait pas ralentir : on continue dans l'herbe.
  let sensVirage = 0;
  function vitesse(i0, L, sauf, ay = 3.9, frein = 3.1) {
    let v = 99;
    sensVirage = 0;
    const a = Math.max(1, Math.floor(i0));
    for (let i = a; i < L.n - 1; i++) {
      const k = Math.abs(L.K[i]);
      if (k < 0.002 || sauf?.some(m => Math.abs(m - i * PASL) < 14)) continue;
      const s = Math.max(0, (i - i0) * PASL - 3),
        w = Math.sqrt(Math.max(7, ay / k) + 2 * frein * s);
      if (w < v) {
        v = w;
        sensVirage = Math.sign(L.K[i]);
      }
    }
    return v;
  }
  // Clignotant : somme des changements de cap sur les prochaines secondes, si c'est un vrai changement de rue.
  function prochainVirage(i0, L, av) {
    let t = 0;
    const a = Math.floor(i0),
      b = Math.min(L.n - 1, a + Math.ceil((14 + av * 2) / PASL));
    for (let i = a; i < b; i++) if (Math.abs(L.K[i]) > 0.03) t += L.K[i] * PASL;
    return Math.abs(t) > 0.7 ? Math.sign(t) : 0;
  }

  const oublie = () => {
    plan = [];
    anneau = null;
    ligne = null;
    refait = 0;
    perdu = 0;
  };
  return {
    maj,
    oublie,
    trouve,
    suites,
    get plan() {
      return plan;
    },
    get ligne() {
      return ligne;
    },
  };
}
