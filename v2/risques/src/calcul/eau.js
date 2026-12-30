// Calcul de l'eau en deux dimensions (crue, submersion marine). Aucune image ici : ce fichier tourne dans un travailleur du navigateur et dans Node (essais).
//
// Schéma « inertiel local » de Bates, Horritt et Fewtrell (2010, J. Hydrology 387), celui de LISFLOOD-FP : équations de Saint-Venant sans le terme d'advection.
//   q(t+dt) = [ q - g h dt d(eta)/dx ] / [ 1 + g dt n² |q| / h^(7/3) ]        h : tirant d'eau au passage d'une case à l'autre
//   deta/dt = -div q + source
// Limiteur de Froude (Coulthard et al. 2013, CAESAR-Lisflood) : sur forte pente le schéma n'est pas fait pour les régimes torrentiels, on borne le débit.
// Conséquence à dire à l'utilisateur : en gorge ou sur versant raide, la vitesse est une estimation basse et le ressaut n'est pas représenté.
//
// Grille : nx colonnes (ouest-est), ny lignes (sud-nord), pas dx en m, indice j*nx+i. qx[k] : débit par mètre de large de la case k vers k+1 ; qy[k] : de k vers k+nx.
export const G = 9.81;
const SEC = 1e-3; // m : en dessous, la case ne donne pas d'eau
// h^(-7/3) lu dans une table au centimètre : la racine cubique prenait un tiers du temps de calcul
const NT = 4096,
  T73 = Float64Array.from({ length: NT + 2 }, (_, i) => Math.max(i, 0.1) ** (-7 / 3) * 100 ** (7 / 3));
const puis73 = h => {
  const x = h * 100;
  if (x < 20 || x >= NT) return h ** (-7 / 3);
  const i = x | 0;
  return T73[i] + (T73[i + 1] - T73[i]) * (x - i);
};

/**
 * @param o.z altitude du sol (Float32Array) ; o.est, o.nord : seuil entre deux cases (crête de digue), facultatifs ; o.n : Manning par case
 * @param o.mer Uint8Array (1 : case tenue au niveau de la mer) ; o.niveauMer(t) ; o.sources [{k, q(t) en m³/s}]
 * @param o.bord 'libre' (l'eau sort selon la pente du fond) ou 'ferme'
 */
export function creeEau(o) {
  const { nx, ny, dx, z, n } = o,
    N = nx * ny,
    h = new Float32Array(N),
    qx = new Float32Array(N),
    qy = new Float32Array(N),
    froude = o.froude ?? 1,
    alpha = o.alpha ?? 0.7,
    mer = o.mer || null,
    sources = o.sources || [],
    seuilX = new Float32Array(N),
    seuilY = new Float32Array(N);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      if (i < nx - 1) seuilX[k] = Math.max(z[k], z[k + 1], o.est ? o.est[k] : -1e9);
      if (j < ny - 1) seuilY[k] = Math.max(z[k], z[k + nx], o.nord ? o.nord[k] : -1e9);
    }
  // pavés de 16 x 16 cases : seuls ceux qui ont de l'eau, et leurs voisins, sont calculés
  const P = 16,
    px = Math.ceil(nx / P),
    py = Math.ceil(ny / P),
    mouille = new Uint8Array(px * py),
    actif = new Uint8Array(px * py),
    segments = new Int32Array(ny * (px + 1) * 2); // plages [début, fin[ de cases à calculer
  let ns = 0;
  const marque = k => {
    mouille[(((k / nx) | 0) >> 4) * px + ((k % nx) >> 4)] = 1;
  };
  function segmente() {
    actif.fill(0);
    for (let b = 0; b < py; b++)
      for (let a = 0; a < px; a++)
        if (mouille[b * px + a]) {
          actif[b * px + a] = 1;
          if (a) actif[b * px + a - 1] = 1;
          if (a < px - 1) actif[b * px + a + 1] = 1;
          if (b) actif[(b - 1) * px + a] = 1;
          if (b < py - 1) actif[(b + 1) * px + a] = 1;
        }
    ns = 0;
    for (let j = 0; j < ny; j++) {
      const r = (j >> 4) * px;
      for (let a = 0; a < px; a++) {
        if (!actif[r + a]) continue;
        const d = a;
        while (a < px && actif[r + a]) a++;
        segments[ns++] = j * nx + d * P;
        segments[ns++] = j * nx + Math.min(nx, a * P);
      }
    }
  }
  const E = { t: 0, pas: 0, h, qx, qy, entre: 0, sorti: 0, mer: 0, hmax: 0, marque };
  /** Eau déjà là (mer au repos, retenue). */
  E.remplis = f => {
    for (let k = 0; k < N; k++) {
      const v = f(k);
      if (v > 0) {
        h[k] = v;
        marque(k);
      }
    }
  };
  /** Repart d'un état connu : heure t, tirants d'eau en centimètres entiers. Les débits se déduisent de la pente de l'eau (Manning) : c'est l'équilibre vers lequel le schéma revient en quelques dizaines de secondes. */
  E.reprend = (t, cm) => {
    E.t = t;
    for (let k = 0; k < N; k++) { h[k] = mer && mer[k] ? Math.max(0, o.niveauMer(t) - z[k]) : cm[k] ? (cm[k] + 0.5) / 100 : 0; if (h[k] > SEC && !(mer && mer[k])) marque(k); }
    const q = (k, m, seuil) => { const a = z[k] + h[k], b = z[m] + h[m], hf = Math.max(a, b) - seuil, d = a - b; if (hf <= SEC || (h[k] <= SEC && h[m] <= SEC)) return 0; return Math.sign(d) * Math.min(froude * hf * Math.sqrt(G * hf), (hf ** (5 / 3) * Math.sqrt(Math.abs(d) / dx)) / (0.5 * (n[k] + n[m]))); };
    for (let k = 0; k < N; k++) { qx[k] = k % nx < nx - 1 ? q(k, k + 1, seuilX[k]) : 0; qy[k] = k < N - nx ? q(k, k + nx, seuilY[k]) : 0; }
  };
  // la mer est tenue à son niveau : seule sa lisière compte, peu profonde pour ne pas ralentir le calcul
  const lisiere = mer && new Uint8Array(N);
  if (mer)
    for (let k = 0; k < N; k++) {
      if (!mer[k]) continue;
      z[k] = Math.max(z[k], -2);
      const i = k % nx;
      if ((i && !mer[k - 1]) || (i < nx - 1 && !mer[k + 1]) || (k >= nx && !mer[k - nx]) || (k < N - nx && !mer[k + nx])) {
        lisiere[k] = 1;
        marque(k);
      }
      h[k] = Math.max(0, o.niveauMer(0) - z[k]);
    }
  for (const s of sources) marque(s.k);
  E.avance = function (dtMax = 60) {
    if (E.pas % 8 === 0) segmente();
    // pas de temps : condition de Courant sur la plus grande profondeur
    let hm = 0.05;
    for (let s = 0; s < ns; s += 2) for (let k = segments[s], f = segments[s + 1]; k < f; k++) if (h[k] > hm) hm = h[k];
    const dt = Math.min(dtMax, (alpha * dx) / Math.sqrt(G * hm));
    E.hmax = hm;
    // débits entre cases
    const gdt = G * dt;
    for (let s = 0; s < ns; s += 2)
      for (let k = segments[s], f = segments[s + 1], j = (k / nx) | 0, i = k - j * nx; k < f; k++, i++) {
        const ek = z[k] + h[k];
        if (i < nx - 1) {
          const m = k + 1,
            em = z[m] + h[m],
            hf = Math.max(ek, em) - seuilX[k];
          if (hf > SEC && (h[k] > SEC || h[m] > SEC)) qx[k] = debit(qx[k], hf, ek - em, n[k] + n[m]);
          else qx[k] = 0;
        }
        if (j < ny - 1) {
          const m = k + nx,
            em = z[m] + h[m],
            hf = Math.max(ek, em) - seuilY[k];
          if (hf > SEC && (h[k] > SEC || h[m] > SEC)) qy[k] = debit(qy[k], hf, ek - em, n[k] + n[m]);
          else qy[k] = 0;
        }
      }
    function debit(q, hf, d, nn) {
      const man = nn * 0.5,
        v = (q + (gdt * hf * d) / dx) / (1 + gdt * man * man * Math.abs(q) * puis73(hf)),
        lim = froude * hf * Math.sqrt(G * hf);
      return v > lim ? lim : v < -lim ? -lim : v;
    }
    // une case ne donne jamais plus d'eau qu'elle n'en a : ses débits sortants sont réduits ensemble, sinon le calcul créerait de l'eau
    const plein = dx / dt;
    for (let s = 0; s < ns; s += 2)
      for (let k = segments[s], f = segments[s + 1], j = (k / nx) | 0, i = k - j * nx; k < f; k++, i++) {
        if (h[k] <= 0) continue;
        const e = qx[k] > 0 ? qx[k] : 0,
          w = i && qx[k - 1] < 0 ? -qx[k - 1] : 0,
          nn = qy[k] > 0 ? qy[k] : 0,
          su = j && qy[k - nx] < 0 ? -qy[k - nx] : 0,
          somme = e + w + nn + su;
        if (somme <= h[k] * plein || somme === 0) continue;
        const c = (h[k] * plein) / somme;
        if (e) qx[k] *= c;
        if (w) qx[k - 1] *= c;
        if (nn) qy[k] *= c;
        if (su) qy[k - nx] *= c;
      }
    // bilan
    const t1 = E.t + dt,
      r = dt / dx,
      niv = mer ? o.niveauMer(t1) : 0;
    mouille.fill(0);
    for (let s = 0; s < ns; s += 2)
      for (let k = segments[s], f = segments[s + 1], j = (k / nx) | 0, i = k - j * nx; k < f; k++, i++) {
        let v = h[k] - r * ((i < nx - 1 ? qx[k] : 0) - (i ? qx[k - 1] : 0) + (j < ny - 1 ? qy[k] : 0) - (j ? qy[k - nx] : 0));
        if (mer && mer[k]) {
          const u = Math.max(0, niv - z[k]);
          E.mer += (u - v) * dx * dx;
          v = u;
        } else if (o.bord !== 'ferme' && v > SEC && (i === 0 || j === 0 || i === nx - 1 || j === ny - 1)) {
          // bord du calcul : écoulement uniforme de Manning, pente du fond lue sur les quatre cases en amont. Terrain plat ou qui monte vers le bord : rien ne sort.
          const p = i === 0 ? 1 : i === nx - 1 ? -1 : j === 0 ? nx : -nx,
            m = nx > 5 && ny > 5 ? 4 : 1,
            fond = (z[k + p * m] - z[k]) / (m * dx),
            pente = fond <= 1e-5 ? 0 : Math.min(0.05, Math.max(3e-4, fond)),
            q = Math.min((v ** (5 / 3) * Math.sqrt(pente)) / n[k], v * Math.sqrt(G * v), (v * dx) / (2 * dt));
          v -= r * q;
          E.sorti += q * dx * dt;
        }
        if (v < 0) v = 0;
        h[k] = v;
        if (mer && mer[k] ? lisiere[k] : v > SEC) mouille[(j >> 4) * px + (i >> 4)] = 1;
      }
    for (const s of sources) {
      const v = s.q(t1) * dt;
      h[s.k] += v / (dx * dx);
      E.entre += v;
      marque(s.k);
    }
    E.t = t1;
    E.pas++;
    return dt;
  };
  E.volume = () => {
    let s = 0;
    for (let k = 0; k < N; k++) s += h[k];
    return s * dx * dx;
  };
  /** Vitesse moyenne sur la verticale au centre de la case, en m/s. */
  E.vitesse = k => {
    if (h[k] < 0.02) return 0;
    const i = k % nx,
      u = 0.5 * (qx[k] + (i ? qx[k - 1] : 0)),
      v = 0.5 * (qy[k] + (k >= nx ? qy[k - nx] : 0));
    return Math.hypot(u, v) / h[k];
  };
  return E;
}
