// Décodage du réseau routier (donnees/reseau.bin) : exécuté dans un travailleur créé à la volée, ou directement dans Node.
// ATTENTION : prepareReseau est recopiée telle quelle dans le travailleur (toString). Elle ne doit rien utiliser d'extérieur.

export function prepareReseau(brut) {
  const lj = new DataView(brut).getUint32(0, true),
    T = JSON.parse(new TextDecoder().decode(new Uint8Array(brut, 4, lj)));
  const base = Math.ceil((4 + lj) / 4) * 4,
    TAB = { i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array, f32: Float32Array };
  const tab = r => new TAB[r[2]](brut.slice(base + r[0], base + r[0] + r[1] * TAB[r[2]].BYTES_PER_ELEMENT));
  // entiers rangés en plans d'octets ; z(v) défait le codage signé
  const plans = r => {
    const b = tab(r.b),
      h = tab(r.h),
      t = r.t && tab(r.t),
      v = new Int32Array(b.length);
    for (let i = 0; i < v.length; i++) v[i] = b[i] + h[i] * 256 + (t ? t[i] * 65536 : 0);
    return v;
  };
  const z = v => (v & 1 ? -(v + 1) / 2 : v / 2);
  const nn = T.nn,
    ne = T.ne,
    pas = T.pas;

  // ── noeuds ──
  const X = new Float64Array(nn),
    Y = new Float64Array(nn),
    Z = new Float32Array(nn);
  {
    const nx = plans(T.nx),
      ny = plans(T.ny),
      nz = plans(T.nz);
    let x = T.x0,
      y = T.y0,
      h = T.z0;
    for (let i = 0; i < nn; i++) {
      x += z(nx[i]);
      y += z(ny[i]);
      h += z(nz[i]);
      X[i] = x / 10;
      Y[i] = y / 10;
      Z[i] = h / 2;
    }
  }

  // ── arêtes : tracé complet (noeuds compris) dans P, de D[e] à D[e + 1] ──
  const A = new Uint32Array(ne),
    B = new Uint32Array(ne),
    D = new Uint32Array(ne + 1),
    L = new Float32Array(ne);
  const da = plans(T.a),
    db = plans(T.b),
    np = plans(T.np),
    px = plans(T.px),
    py = plans(T.py);
  for (let e = 0, a = 0; e < ne; e++) {
    a += da[e];
    A[e] = a;
    B[e] = a + z(db[e]);
    D[e + 1] = D[e] + np[e] + 2;
  }
  const PX = new Float64Array(D[ne]),
    PY = new Float64Array(D[ne]);
  for (let e = 0, q = 0; e < ne; e++) {
    let k = D[e],
      x = 0,
      y = 0;
    const x0 = X[A[e]],
      y0 = Y[A[e]];
    PX[k] = x0;
    PY[k++] = y0;
    for (let i = 0; i < np[e]; i++, q++) {
      x += z(px[q]);
      y += z(py[q]);
      PX[k] = x0 + x * pas;
      PY[k++] = y0 + y * pas;
    }
    PX[k] = X[B[e]];
    PY[k] = Y[B[e]];
    let l = 0;
    for (let i = D[e] + 1; i <= k; i++) l += Math.hypot(PX[i] - PX[i - 1], PY[i] - PY[i - 1]);
    L[e] = Math.max(0.1, l);
  }
  const R = { nn, ne, X, Y, Z, A, B, D, PX, PY, L };
  for (const k of ['lim', 'prat', 'imp', 'nat', 'sens', 'larg', 'voies', 'niv', 'drap']) R[k] = tab(T[k]);
  for (const k of ['nom', 'num', 'dir']) R[k] = plans(T[k]);
  R.noms = T.noms;
  R.nums = T.nums;
  R.dirs = T.dirs;
  R.villes = T.villes;
  R.signaux = tab(T.signaux);
  R.interdits = tab(T.interdits);
  R.rails = T.rails.map(r => ({ nom: r.nom, p: tab(r.p), niv: tab(r.niv) }));

  // ── arcs orientés : d = 2e (de A vers B) ou 2e + 1 (de B vers A). Ouvert, cap au début et à la fin (mesurés sur 7 m) ──
  const nd = 2 * ne,
    ouvert = new Uint8Array(nd),
    capD = new Float32Array(nd),
    capF = new Float32Array(nd);
  const aDistance = (e, avant) => {
    // point à 7 m d'une extrémité, le long du tracé
    let i = avant ? D[e] : D[e + 1] - 1,
      reste = 7;
    const s = avant ? 1 : -1,
      fin = avant ? D[e + 1] - 1 : D[e];
    while (i !== fin) {
      const l = Math.hypot(PX[i + s] - PX[i], PY[i + s] - PY[i]);
      if (l >= reste) {
        const u = reste / l;
        return [PX[i] + (PX[i + s] - PX[i]) * u, PY[i] + (PY[i + s] - PY[i]) * u];
      }
      reste -= l;
      i += s;
    }
    return [PX[fin], PY[fin]];
  };
  for (let e = 0; e < ne; e++) {
    ouvert[2 * e] = R.sens[e] >= 1 ? 1 : 0;
    ouvert[2 * e + 1] = R.sens[e] <= 1 ? 1 : 0;
    const p = aDistance(e, true),
      q = aDistance(e, false),
      a = A[e],
      b = B[e];
    capD[2 * e] = Math.atan2(p[1] - Y[a], p[0] - X[a]);
    capF[2 * e] = Math.atan2(Y[b] - q[1], X[b] - q[0]);
    capD[2 * e + 1] = Math.atan2(q[1] - Y[b], q[0] - X[b]);
    capF[2 * e + 1] = Math.atan2(Y[a] - p[1], X[a] - p[0]);
  }
  // arcs sortants de chaque noeud (S de S0[n] à S0[n + 1])
  const S0 = new Uint32Array(nn + 1),
    S = new Uint32Array(nd),
    degre = new Uint8Array(nn);
  for (let e = 0; e < ne; e++) {
    S0[A[e] + 1]++;
    S0[B[e] + 1]++;
    degre[A[e]]++;
    degre[B[e]]++;
  }
  for (let i = 0; i < nn; i++) S0[i + 1] += S0[i];
  {
    const k = S0.slice();
    for (let e = 0; e < ne; e++) {
      S[k[A[e]]++] = 2 * e;
      S[k[B[e]]++] = 2 * e + 1;
    }
  }
  Object.assign(R, { nd, ouvert, capD, capF, S0, S, degre });

  // ── coût de base d'une arête, en secondes ressenties (les grands axes sont préférés) ──
  const PREF = [1, 1, 1, 1, 1.12, 1.45, 2.2],
    cout = (R.cout = new Float32Array(ne));
  for (let e = 0; e < ne; e++) {
    const v = Math.max(8, Math.min(R.lim[e], R.prat[e] + 8)) / 3.6;
    // drapeau 16 : rue très raide (calade, ruelle en escalier), prise seulement s'il n'y a pas d'autre chemin
    cout[e] = (L[e] / v) * PREF[R.imp[e]] * (R.nat[e] === 5 ? 5 : 1) * (R.larg[e] < 35 ? 1.3 : 1) * (R.drap[e] & 16 ? 12 : 1);
  }

  // ── index spatial : cases de 200 m ──
  const CASE = 200;
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (let i = 0; i < PX.length; i++) {
    if (PX[i] < x0) x0 = PX[i];
    if (PX[i] > x1) x1 = PX[i];
    if (PY[i] < y0) y0 = PY[i];
    if (PY[i] > y1) y1 = PY[i];
  }
  const nc = Math.floor((x1 - x0) / CASE) + 1,
    nl = Math.floor((y1 - y0) / CASE) + 1,
    G0 = new Uint32Array(nc * nl + 1),
    vues = new Int32Array(nc * nl).fill(-1);
  const parcours = f => {
    vues.fill(-1);
    for (let e = 0; e < ne; e++)
      for (let i = D[e]; i < D[e + 1] - 1; i++) {
        const ia = Math.floor((Math.min(PX[i], PX[i + 1]) - x0) / CASE),
          ib = Math.floor((Math.max(PX[i], PX[i + 1]) - x0) / CASE),
          ja = Math.floor((Math.min(PY[i], PY[i + 1]) - y0) / CASE),
          jb = Math.floor((Math.max(PY[i], PY[i + 1]) - y0) / CASE);
        for (let j = ja; j <= jb; j++)
          for (let c = ia; c <= ib; c++) {
            const k = j * nc + c;
            if (vues[k] !== e) {
              vues[k] = e;
              f(k, e);
            }
          }
      }
  };
  parcours(k => {
    G0[k + 1]++;
  });
  for (let k = 0; k < nc * nl; k++) G0[k + 1] += G0[k];
  const G = new Uint32Array(G0[nc * nl]),
    rem = G0.slice();
  parcours((k, e) => {
    G[rem[k]++] = e;
  });
  R.grille = { CASE, x0, y0, nc, nl, G0, G };

  // ── repères pour A* : distances exactes (en coût de base) depuis et vers 8 noeuds éloignés les uns des autres ──
  const tas = new Uint32Array(nd + nn + 8),
    clef = new Float32Array(nd + nn + 8);
  let nt = 0;
  const pousse = (n, c) => {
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
  const dijkstra = (n0, retour) => {
    const d = new Float32Array(nn).fill(Infinity);
    d[n0] = 0;
    nt = 0;
    pousse(n0, 0);
    while (nt) {
      const c = clef[0],
        n = retire();
      if (c > d[n]) continue;
      for (let k = S0[n]; k < S0[n + 1]; k++) {
        const a = S[k],
          e = a >> 1;
        if (!ouvert[retour ? a ^ 1 : a]) continue;
        const m = a & 1 ? A[e] : B[e],
          v = c + cout[e];
        if (v < d[m]) {
          d[m] = Math.fround(v);
          pousse(m, d[m]);
        }
      }
    }
    return d;
  };
  const boucle = new Uint8Array(nn);
  for (let e = 0; e < ne; e++) if (!(R.drap[e] & 4)) boucle[A[e]] = boucle[B[e]] = 1;
  const extreme = f => {
    let m = -1,
      best = -Infinity;
    for (let i = 0; i < nn; i++)
      if (boucle[i]) {
        const v = f(i);
        if (v > best) {
          best = v;
          m = i;
        }
      }
    return m;
  };
  const reperes = [];
  if (ne)
    for (const [cx, cy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]) {
      const n = extreme(i => ((X[i] - x0) / (x1 - x0 + 1)) * cx + ((Y[i] - y0) / (y1 - y0 + 1)) * cy);
      if (n >= 0 && !reperes.includes(n)) reperes.push(n);
    }
  R.reperes = reperes.map(n => ({ n, de: dijkstra(n, false), vers: dijkstra(n, true) }));
  return R;
}

// Tampons à céder sans copie quand le résultat change de fil.
export function tampons(o, t = new Set()) {
  if (ArrayBuffer.isView(o)) t.add(o.buffer);
  else if (Array.isArray(o)) {
    if (typeof o[0] === 'object') for (const v of o) tampons(v, t);
  } else if (o && typeof o === 'object') for (const v of Object.values(o)) tampons(v, t);
  return t;
}
