// Domaine Conduite automatique : réseau routier du département, recherche de route, itinéraires A*, étapes parlées. Voir v2/CONTRAT.md.
// J.reseau = { pret, noeuds, plusProche(x, y, options), itineraire(depart, arrivee, options), dessine(boite, fn), charge (promesse) }
import { gunzipSync } from 'fflate';
import { prepareReseau, tampons } from './reseau_prepare.js';
import { etapes } from './etapes.js';
import { init as mesureLargeurs } from './largeurs.js';

export const PI2 = 2 * Math.PI,
  ecartCap = (a, b) => {
    let d = (b - a) % PI2;
    if (d > Math.PI) d -= PI2;
    else if (d < -Math.PI) d += PI2;
    return d;
  };
const DEMI_TOUR = 400,
  IMPASSE = 120,
  DEPART_ARRIERE = 60; // pénalités, en secondes ressenties

// ── chargement hors du fil principal ──
async function telecharge(url) {
  const rep = await fetch(url);
  if (!rep.ok) throw new Error('réseau routier : HTTP ' + rep.status);
  if (typeof DecompressionStream !== 'undefined') return new Response(rep.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return gunzipSync(new Uint8Array(await rep.arrayBuffer())).slice().buffer;
}
function enTravailleur(brut) {
  const code = `const prepareReseau = ${prepareReseau.toString()}; const tampons = ${tampons.toString()};
    self.onmessage = ({ data }) => {
      try { const R = prepareReseau(data); self.postMessage({ R }, [...tampons(R)]); }
      catch (e) { self.postMessage({ erreur: String(e) }); }
    };`;
  return new Promise((oui, non) => {
    const adresse = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })),
      w = new Worker(adresse);
    const fin = () => {
      w.terminate();
      URL.revokeObjectURL(adresse);
    };
    w.onmessage = ({ data }) => {
      fin();
      data.erreur ? non(new Error(data.erreur)) : oui(data.R);
    };
    w.onerror = e => {
      fin();
      non(new Error(e.message || 'travailleur refusé'));
    };
    w.postMessage(brut); // copie : le tampon reste disponible si le travailleur échoue
  });
}

export function init(J) {
  mesureLargeurs(J);
  J.reseau = { pret: false, noeuds: null, plusProche: () => null, itineraire: () => null, dessine: () => {} };
  J.reseau.charge = (async () => {
    const brut = await telecharge('donnees/reseau.bin');
    let R;
    try {
      R = await enTravailleur(brut);
    } catch (e) {
      console.warn('réseau : décodage sur le fil principal,', e.message);
      R = prepareReseau(brut);
    }
    fermeHorsCarte(R, J.monde);
    Object.assign(J.reseau, fabriqueReseau(R), { pret: true });
    J.bus.emet('reseau', J.reseau);
    return J.reseau;
  })().catch(e => {
    console.warn('Réseau routier indisponible :', e.message);
    J.reseau.erreur = e.message;
    return null;
  });
}

/** Pas de route au-delà des blocs construits : le pilote et le trafic ne s'engagent jamais dans le vide (version d'essai, frontières du département). */
export function fermeHorsCarte(R, monde) {
  if (!monde?.existe) return 0;
  const la = n => monde.existe(monde.cle(R.X[n], R.Y[n]));
  let n = 0;
  for (let e = 0; e < R.ne; e++)
    if (!la(R.A[e]) || !la(R.B[e])) {
      R.ouvert[2 * e] = R.ouvert[2 * e + 1] = 0;
      n++;
    }
  return n;
}

// ── services sur le réseau décodé ──
export function fabriqueReseau(R) {
  const { X, Y, Z, A, B, D, PX, PY, L, S, S0, ouvert, capD, capF, degre, cout, grille: g } = R,
    dernier = d => (d & 1 ? A[d >> 1] : B[d >> 1]),
    premier = d => (d & 1 ? B[d >> 1] : A[d >> 1]);
  const interdit = new Map();
  for (let i = 0; i < R.interdits.length; i += 2) {
    const k = R.interdits[i];
    if (!interdit.has(k)) interdit.set(k, new Set());
    interdit.get(k).add(R.interdits[i + 1]);
  }

  // projection d'un point sur une arête : distance, position le long du tracé (depuis A), cap, écart latéral (gauche positif)
  function projette(e, x, y) {
    let best = Infinity,
      r = null,
      cum = 0;
    for (let i = D[e]; i < D[e + 1] - 1; i++) {
      const dx = PX[i + 1] - PX[i],
        dy = PY[i + 1] - PY[i],
        l2 = dx * dx + dy * dy,
        l = Math.sqrt(l2);
      if (!l) continue;
      const u = Math.max(0, Math.min(1, ((x - PX[i]) * dx + (y - PY[i]) * dy) / l2)),
        qx = PX[i] + dx * u,
        qy = PY[i] + dy * u,
        d = Math.hypot(x - qx, y - qy);
      if (d < best) {
        best = d;
        r = { e, d, s: cum + l * u, x: qx, y: qy, cap: Math.atan2(dy, dx), lateral: ((y - PY[i]) * dx - (x - PX[i]) * dy) / l };
      }
      cum += l;
    }
    return r;
  }

  // Route la plus proche. Options : rayon (m), cap (préfère une route dans ce sens), z (préfère le bon étage),
  // boucle (seulement les routes d'où l'on peut aller partout), filtre(e)
  function plusProche(x, y, o = {}) {
    const rayon = o.rayon || 3000;
    let best = null,
      note = Infinity;
    for (let a = 0; a * g.CASE <= rayon + g.CASE; a++) {
      if (best && note < (a - 1) * g.CASE) break;
      const ci = Math.floor((x - g.x0) / g.CASE),
        cj = Math.floor((y - g.y0) / g.CASE);
      for (let j = cj - a; j <= cj + a; j++)
        for (let i = ci - a; i <= ci + a; i++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== a || i < 0 || j < 0 || i >= g.nc || j >= g.nl) continue;
          const k = j * g.nc + i;
          for (let q = g.G0[k]; q < g.G0[k + 1]; q++) {
            const e = g.G[q];
            if (!ouvert[2 * e] && !ouvert[2 * e + 1]) continue; // rue en escalier (largeurs.js)
            if (o.boucle && R.drap[e] & 4) continue;
            if (o.filtre && !o.filtre(e)) continue;
            const p = projette(e, x, y);
            if (!p || p.d > rayon) continue;
            let n = Math.max(0, p.d - R.larg[e] / 20) + p.d * 0.1 + (R.nat[e] === 5 ? 6 : 0);
            if (o.cap !== undefined) {
              const c = Math.cos(p.cap - o.cap),
                bon = (c >= 0 ? ouvert[2 * e] : ouvert[2 * e + 1]) ? Math.abs(c) : -Math.abs(c);
              n += 4 * (1 - bon);
            }
            if (o.z !== undefined && Math.abs(Z[A[e]] + ((Z[B[e]] - Z[A[e]]) * p.s) / L[e] - o.z) > 6) n += 25;
            if (n < note) {
              note = n;
              best = p;
            }
          }
        }
    }
    if (best) best.sens = o.cap === undefined ? (ouvert[2 * best.e] ? 1 : -1) : Math.cos(best.cap - o.cap) >= 0 ? 1 : -1;
    return best;
  }

  // ── coût du passage d'un arc à un autre au même noeud ──
  function tourne(a, b) {
    const n = dernier(a);
    if (b === (a ^ 1)) return degre[n] === 1 ? IMPASSE : DEMI_TOUR;
    const e = a >> 1,
      f = b >> 1,
      t = interdit.get(e);
    if (t && t.has(f)) return Infinity;
    if (degre[n] <= 2) return 0;
    const d = ecartCap(capF[a], capD[b]),
      m = Math.abs(d),
      rond = R.nat[e] === 4 || R.nat[f] === 4;
    if (rond) return m > 2.6 ? 30 : 0;
    return m > 2.35 ? 30 : m < 0.6 ? 0 : d < 0 ? 2.5 : 5;
  }

  // ── A* sur les arcs, avec repères ──
  const gCout = new Float32Array(R.nd),
    pere = new Int32Array(R.nd),
    marque = new Uint32Array(R.nd),
    clos = new Uint32Array(R.nd);
  let tour = 0;
  let tas = new Uint32Array(1 << 16),
    clef = new Float32Array(1 << 16),
    nt = 0;
  const pousse = (n, c) => {
    if (nt === tas.length) {
      const t = new Uint32Array(nt * 2),
        k = new Float32Array(nt * 2);
      t.set(tas);
      k.set(clef);
      tas = t;
      clef = k;
    }
    let i = nt++;
    while (i) {
      const p = (i - 1) >> 1;
      if (clef[p] <= c) break;
      clef[i] = clef[p];
      tas[i] = tas[p];
      i = p;
    }
    clef[i] = c;
    tas[i] = n;
  };
  const retire = () => {
    const n = tas[0],
      c = clef[--nt],
      m = tas[nt];
    let i = 0;
    for (;;) {
      let k = 2 * i + 1;
      if (k >= nt) break;
      if (k + 1 < nt && clef[k + 1] < clef[k]) k++;
      if (clef[k] >= c) break;
      clef[i] = clef[k];
      tas[i] = tas[k];
      i = k;
    }
    clef[i] = c;
    tas[i] = m;
    return n;
  };

  function cherche(e0, s0, e1, s1, o) {
    const w = o.poids,
      prix = e => (w ? cout[e] * w[e] : cout[e]),
      buts = [2 * e1, 2 * e1 + 1].filter(a => ouvert[a]).map(a => ({ a, n: premier(a), c: (prix(e1) * (a & 1 ? L[e1] - s1 : s1)) / L[e1] }));
    const estime = n => {
      let m = Infinity;
      for (const b of buts) {
        let h = 0;
        for (const r of R.reperes) {
          const u = r.de[b.n] - r.de[n],
            v = r.vers[n] - r.vers[b.n];
          if (u > h && u < 1e9) h = u;
          if (v > h && v < 1e9) h = v;
        }
        if (h < m) m = h;
      }
      return m;
    };
    tour++;
    nt = 0;
    let best = Infinity,
      fin = -1,
      finPere = -1,
      vus = 0;
    for (const a of o.arc0 !== undefined ? [o.arc0] : [2 * e0, 2 * e0 + 1]) {
      // arc0 : on roule déjà dans ce sens
      if (!ouvert[a] && a !== o.arc0) continue;
      const long = a & 1 ? s0 : L[e0] - s0;
      let c = (prix(e0) * long) / L[e0];
      if (o.cap !== undefined) {
        const cap = capA(a, a & 1 ? L[e0] - s0 : s0),
          k = Math.cos(cap - o.cap);
        if (k < -0.2) c += o.demiTour ?? DEPART_ARRIERE;
      }
      if (e0 === e1 && (a & 1 ? s1 <= s0 : s1 >= s0)) {
        const v = (prix(e0) * Math.abs(s1 - s0)) / L[e0] + (c - (prix(e0) * long) / L[e0]);
        if (v < best) {
          best = v;
          fin = a;
          finPere = -1;
        }
      }
      gCout[a] = c;
      pere[a] = -1;
      marque[a] = tour;
      pousse(a, c + estime(dernier(a)));
    }
    while (nt) {
      const f = clef[0],
        a = retire();
      if (f >= best) break;
      if (clos[a] === tour) continue;
      clos[a] = tour;
      vus++;
      const n = dernier(a),
        c0 = gCout[a];
      for (let k = S0[n]; k < S0[n + 1]; k++) {
        const b = S[k],
          e = b >> 1;
        if (!ouvert[b] || clos[b] === tour) continue;
        const t = tourne(a, b);
        if (t === Infinity) continue;
        if (e === e1)
          for (const q of buts)
            if (q.a === b && c0 + t + q.c < best) {
              best = c0 + t + q.c;
              fin = b;
              finPere = a;
            }
        const c = c0 + t + prix(e);
        if (marque[b] === tour && c >= gCout[b]) continue;
        gCout[b] = c;
        pere[b] = a;
        marque[b] = tour;
        pousse(b, c + estime(dernier(b)));
      }
    }
    if (fin < 0) return null;
    const arcs = [fin];
    for (let a = finPere; a >= 0; a = pere[a]) arcs.push(a);
    return { arcs: arcs.reverse(), cout: best, vus };
  }

  // cap d'un arc à la distance s de son début
  function capA(d, s) {
    const e = d >> 1;
    let i = D[e],
      c = 0;
    const u = d & 1 ? L[e] - s : s;
    for (; i < D[e + 1] - 2; i++) {
      const l = Math.hypot(PX[i + 1] - PX[i], PY[i + 1] - PY[i]);
      if (c + l >= u) break;
      c += l;
    }
    const k = Math.atan2(PY[i + 1] - PY[i], PX[i + 1] - PX[i]);
    return d & 1 ? k + Math.PI : k;
  }

  // points d'une suite d'arcs, du point s0 du premier (compté depuis A) au point s1 du dernier
  function trace(arcs, s0, s1) {
    const P = [],
      ajoute = (x, y) => {
        const q = P[P.length - 1];
        if (!q || Math.abs(q[0] - x) + Math.abs(q[1] - y) > 0.05) P.push([x, y]);
      };
    arcs.forEach((a, k) => {
      const e = a >> 1,
        av = !(a & 1),
        l = L[e],
        de = k === 0 ? (av ? s0 : l - s0) : 0,
        vers = k === arcs.length - 1 ? (av ? s1 : l - s1) : l;
      let c = 0;
      const n = D[e + 1] - D[e];
      for (let q = 0; q < n; q++) {
        const i = av ? D[e] + q : D[e + 1] - 1 - q;
        if (q) {
          const j = av ? i - 1 : i + 1,
            dx = PX[i] - PX[j],
            dy = PY[i] - PY[j],
            m = Math.hypot(dx, dy) || 1e-9;
          if (de > c && de < c + m) ajoute(PX[j] + (dx * (de - c)) / m, PY[j] + (dy * (de - c)) / m);
          if (vers >= c && vers < c + m) {
            ajoute(PX[j] + (dx * (vers - c)) / m, PY[j] + (dy * (vers - c)) / m);
            break;
          }
          c += m;
        }
        if (c >= de) ajoute(PX[i], PY[i]);
      }
    });
    return P;
  }

  // depart : { x, y, cap?, z?, arc? (déjà engagé sur cet arc) } ; arrivee : { x, y } ;
  // options : poids (Float32Array >= 1 par arête), demiTour (pénalité au départ), sansEtapes
  function itineraire(depart, arrivee, o = {}) {
    const p1 =
      arrivee.e !== undefined
        ? arrivee
        : plusProche(arrivee.x, arrivee.y, { boucle: true, filtre: e => R.nat[e] !== 5 && R.nat[e] !== 4 && R.nat[e] !== 2 }) ||
          plusProche(arrivee.x, arrivee.y, { boucle: true, rayon: 20000 });
    if (!p1) return null;
    for (const boucle of [false, true]) {
      const p0 =
        depart.arc !== undefined
          ? projette(depart.arc >> 1, depart.x, depart.y)
          : plusProche(depart.x, depart.y, { cap: depart.cap, z: depart.z, boucle, rayon: boucle ? 20000 : 400 });
      if (!p0) continue;
      const r = cherche(p0.e, p0.s, p1.e, p1.s, { ...o, cap: depart.cap, arc0: depart.arc });
      if (!r) continue;
      let longueur = 0,
        duree = 0;
      r.arcs.forEach((a, k) => {
        const e = a >> 1,
          av = !(a & 1);
        let l = L[e];
        if (k === 0) l -= av ? p0.s : l - p0.s;
        if (k === r.arcs.length - 1) l -= av ? L[e] - p1.s : p1.s;
        l = Math.max(0, l);
        longueur += l;
        duree += l / Math.max(2, Math.min(R.lim[e], R.prat[e] + 8) / 3.6);
      });
      const it = {
        longueur,
        duree,
        arcs: r.arcs,
        s0: p0.s,
        s1: p1.s,
        depart: p0,
        arrivee: p1,
        vus: r.vus,
        loin: boucle,
        points: trace(r.arcs, p0.s, p1.s),
      };
      it.etapes = o.sansEtapes ? [] : etapes(R, it, arrivee.nom);
      return it;
    }
    return null;
  }

  // Vitesse autorisée ici, en km/h (route la plus proche à moins de 15 m, dans le sens de la marche), ou 0
  function limiteEn(x, y, cap, z) {
    const r = plusProche(x, y, { rayon: 15, cap, z });
    return r ? R.lim[r.e] : 0;
  }

  // ── la rue où l'on est, pour l'affichage ──
  // Un petit bout sans nom ni numéro prend ceux de la rue qu'il prolonge (deux tronçons au plus, presque tout droit).
  const herite = new Map();
  const nomme = e => R.nom[e] || R.num[e];
  function prolonge(d) {
    for (let pas = 0, a = d, long = 0; pas < 3 && long < 160; pas++) {
      let suite = -1,
        best = 0.45;
      const n = dernier(a);
      for (let k = S0[n]; k < S0[n + 1]; k++) {
        const b = S[k],
          t = Math.abs(ecartCap(capF[a], capD[b]));
        if (b >> 1 !== a >> 1 && R.nat[b >> 1] !== 5 && t < best) {
          best = t;
          suite = b;
        }
      }
      if (suite < 0) return -1;
      if (nomme(suite >> 1)) return suite >> 1;
      long += L[suite >> 1];
      a = suite;
    }
    return -1;
  }
  function source(e) {
    if (nomme(e) || R.nat[e] >= 2) return e;
    if (!herite.has(e)) {
      const av = prolonge(2 * e),
        ar = prolonge(2 * e + 1),
        bon = av >= 0 && ar >= 0 ? (R.nom[av] === R.nom[ar] || R.num[av] === R.num[ar] ? av : L[e] < 60 ? av : e) : e;
      herite.set(e, bon);
    }
    return herite.get(e);
  }
  /** { nom, num, nat, imp, lim, peage, vers } de la route sous la voiture, ou null loin de toute route connue. Vide = on ne sait pas. */
  function rueEn(x, y, cap, z) {
    const p = plusProche(x, y, { rayon: 16, cap, z });
    if (!p) return null;
    const e = p.e,
      q = source(e);
    return {
      e,
      nom: R.noms[R.nom[q]],
      num: R.nums[R.num[q]],
      nat: R.nat[e],
      imp: R.imp[e],
      lim: R.lim[e],
      peage: !!(R.drap[e] & 32),
      vers: vers(R.dirs[R.dir[e]]),
    };
  }
  /** « Andorre;Prades;Thuir » devient « Prades » : la première ville que l'enfant peut trouver sur la carte, sinon la première écrite. */
  function vers(t) {
    if (!t) return '';
    const l = t.split(';').map(v => v.trim());
    return l.find(v => R.villes.some(q => q[0] === v)) || l[0];
  }

  // Dessin pour les cartes. boite = [x0, y0, x1, y1] (ou objet) ;
  // fn(points [x, y, x, y, ...], { e, imp, nat, urb, num, nom, larg }) ;
  // importance : ne garde que les routes de cette importance ou plus grandes
  const vues = new Uint32Array(R.ne);
  let passe = 0;
  function dessine(boite, fn, importance = 6) {
    const [x0, y0, x1, y1] = Array.isArray(boite) ? boite : [boite.x0, boite.y0, boite.x1, boite.y1];
    passe++;
    const lim = (v, m) => Math.max(0, Math.min(m - 1, v)),
      ia = lim(Math.floor((x0 - g.x0) / g.CASE), g.nc),
      ib = lim(Math.floor((x1 - g.x0) / g.CASE), g.nc),
      ja = lim(Math.floor((y0 - g.y0) / g.CASE), g.nl),
      jb = lim(Math.floor((y1 - g.y0) / g.CASE), g.nl);
    for (let j = ja; j <= jb; j++)
      for (let i = ia; i <= ib; i++) {
        const k = j * g.nc + i;
        for (let q = g.G0[k]; q < g.G0[k + 1]; q++) {
          const e = g.G[q];
          if (vues[e] === passe || R.imp[e] > importance) continue;
          vues[e] = passe;
          const P = new Array((D[e + 1] - D[e]) * 2);
          for (let v = D[e], n = 0; v < D[e + 1]; v++) {
            P[n++] = PX[v];
            P[n++] = PY[v];
          }
          fn(P, { e, imp: R.imp[e], nat: R.nat[e], urb: !!(R.drap[e] & 1), num: R.nums[R.num[e]], nom: R.noms[R.nom[e]], larg: R.larg[e] / 10 });
        }
      }
  }

  // clé « x,y » d'un noeud (champs a et b de meta.routes) vers son numéro
  let cles = null;
  const noeud = k => {
    if (!cles) {
      cles = new Map();
      for (let i = 0; i < R.nn; i++) cles.set(Math.floor(X[i] + 0.5) + ',' + Math.floor(Y[i] + 0.5), i);
    }
    return cles.get(k);
  };
  return {
    R,
    noeuds: { n: R.nn, x: X, y: Y, z: Z, trouve: noeud },
    villes: R.villes,
    projette,
    plusProche,
    itineraire,
    dessine,
    limiteEn,
    rueEn,
    tourne,
    capA,
    trace,
    premier,
    dernier,
  };
}
