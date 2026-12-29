// Équations de Saint-Venant complètes en deux dimensions (tsunami, front raide) : volumes finis, flux HLL (Harten, Lax, van Leer 1983 ; ondes d'Einfeldt),
// reconstruction hydrostatique d'Audusse et al. (2004, SIAM J. Sci. Comput. 25) : la mer au repos reste au repos sur un fond quelconque et une profondeur ne devient jamais négative.
// Premier ordre en espace et en temps : robuste, mais les vagues courtes s'amortissent trop (à dire). Frottement de Manning implicite.
export const G = 9.81;
const SEC = 1e-3;

/** o : { nx, ny, dx, z, n, bords: { o, e, s, n } : 'libre' | 'mur' | t => niveau de l'eau imposé (m) } */
export function creeVague(o) {
  const { nx, ny, dx, z, n } = o,
    N = nx * ny,
    h = new Float64Array(N),
    hu = new Float64Array(N),
    hv = new Float64Array(N),
    dh = new Float64Array(N),
    du = new Float64Array(N),
    dv = new Float64Array(N),
    cfl = o.cfl ?? 0.45,
    bords = { o: 'libre', e: 'libre', s: 'libre', n: 'libre', ...o.bords };
  const E = { t: 0, pas: 0, h, hu, hv };
  const F = new Float64Array(3);
  let vmax = 0;
  /** Flux normal entre un état gauche et un état droit ; un, ut : vitesses normale et tangente. */
  function hll(hl, ul, tl, hr, ur, tr) {
    if (hl <= 0 && hr <= 0) {
      F[0] = F[1] = F[2] = 0;
      return;
    }
    const cl = Math.sqrt(G * hl),
      cr = Math.sqrt(G * hr),
      rl = Math.sqrt(hl),
      rr = Math.sqrt(hr),
      um = (rl * ul + rr * ur) / (rl + rr),
      cm = Math.sqrt(0.5 * G * (hl + hr)),
      sl = hl <= 0 ? ur - 2 * cr : hr <= 0 ? ul - cl : Math.min(ul - cl, um - cm),
      sr = hr <= 0 ? ul + 2 * cl : hl <= 0 ? ur + cr : Math.max(ur + cr, um + cm),
      s = Math.max(Math.abs(sl), Math.abs(sr));
    if (s > vmax) vmax = s;
    const f0 = hl * ul,
      g0 = hr * ur,
      f1 = f0 * ul + 0.5 * G * hl * hl,
      g1 = g0 * ur + 0.5 * G * hr * hr;
    if (sl >= 0) {
      F[0] = f0;
      F[1] = f1;
    } else if (sr <= 0) {
      F[0] = g0;
      F[1] = g1;
    } else {
      const d = 1 / (sr - sl);
      F[0] = (sr * f0 - sl * g0 + sl * sr * (hr - hl)) * d;
      F[1] = (sr * f1 - sl * g1 + sl * sr * (g0 - f0)) * d;
    }
    F[2] = F[0] > 0 ? F[0] * tl : F[0] * tr;
  }
  const vit = (q, a) => (a > SEC ? q / a : 0);
  function face(a, b, normale) {
    if (h[a] <= SEC && h[b] <= SEC) return;
    const zf = Math.max(z[a], z[b]),
      ha = Math.max(0, h[a] + z[a] - zf),
      hb = Math.max(0, h[b] + z[b] - zf),
      qa = normale ? hv : hu,
      qt = normale ? hu : hv,
      da = normale ? dv : du,
      dt_ = normale ? du : dv;
    hll(ha, vit(qa[a], h[a]), vit(qt[a], h[a]), hb, vit(qa[b], h[b]), vit(qt[b], h[b]));
    dh[a] -= F[0];
    dh[b] += F[0];
    da[a] -= F[1] + 0.5 * G * (h[a] * h[a] - ha * ha);
    da[b] += F[1] + 0.5 * G * (h[b] * h[b] - hb * hb);
    dt_[a] -= F[2];
    dt_[b] += F[2];
  }
  /** Bord : sens = +1 si l'extérieur est du côté des coordonnées croissantes. */
  function limite(k, normale, sens, type) {
    if (h[k] <= SEC && typeof type !== 'function') return;
    const q = normale ? hv : hu,
      w = normale ? hu : hv,
      un = vit(q[k], h[k]) * sens,
      ut = vit(w[k], h[k]);
    let hg = h[k],
      ug = un;
    if (type === 'mur') ug = -un;
    else if (typeof type === 'function') {
      hg = Math.max(0, type(E.t) - z[k]);
      // onde entrante connue, onde sortante libre : invariant de Riemann
      ug = un - 2 * (Math.sqrt(G * hg) - Math.sqrt(G * h[k]));
    }
    hll(h[k], un, ut, hg, ug, ut);
    dh[k] -= F[0];
    (normale ? dv : du)[k] -= F[1] * sens;
    (normale ? du : dv)[k] -= F[2];
  }
  E.avance = function (dtMax = 30) {
    dh.fill(0);
    du.fill(0);
    dv.fill(0);
    vmax = 1e-6;
    for (let j = 0; j < ny; j++)
      for (let i = 0, k = j * nx; i < nx; i++, k++) {
        if (i < nx - 1) face(k, k + 1, false);
        if (j < ny - 1) face(k, k + nx, true);
      }
    for (let j = 0; j < ny; j++) {
      limite(j * nx, false, -1, bords.o);
      limite(j * nx + nx - 1, false, 1, bords.e);
    }
    for (let i = 0; i < nx; i++) {
      limite(i, true, -1, bords.s);
      limite((ny - 1) * nx + i, true, 1, bords.n);
    }
    // deux dimensions sans découpage : condition de stabilité CFL <= 0,5
    const dt = Math.min(dtMax, (cfl * dx) / vmax),
      r = dt / dx;
    for (let k = 0; k < N; k++) {
      if (dh[k] === 0 && h[k] === 0) continue;
      const a = Math.max(0, h[k] + r * dh[k]);
      h[k] = a;
      if (a <= SEC) {
        hu[k] = hv[k] = 0;
        continue;
      }
      let u = hu[k] + r * du[k],
        v = hv[k] + r * dv[k];
      const s = Math.hypot(u, v) / a,
        fr = 1 / (1 + (dt * G * n[k] * n[k] * s) / a ** (4 / 3));
      hu[k] = u * fr;
      hv[k] = v * fr;
    }
    E.t += dt;
    E.pas++;
    return dt;
  };
  E.volume = () => h.reduce((s, v) => s + v, 0) * dx * dx;
  E.vitesse = k => (h[k] > 0.02 ? Math.hypot(hu[k], hv[k]) / h[k] : 0);
  return E;
}
