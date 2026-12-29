// Contrôle des deux calculs de l'eau contre des solutions exactes. node v2/risques/essais/test_eau.mjs
import { creeEau, G } from '../src/calcul/eau.js';
import { creeVague } from '../src/calcul/vague.js';
let rate = 0;
const verifie = (nom, ok, detail) => { console.log(ok ? 'ok  ' : 'RATÉ', nom, ':', detail); if (!ok) rate++; };
const plat = (n, v) => new Float32Array(n).fill(v);

// 1. Hauteur normale de Manning : canal rectiligne, pente S, débit q par mètre : h = (q n / sqrt(S))^(3/5)
{ const nx = 120, ny = 3, dx = 25, S = 0.002, man = 0.035, q = 2, N = nx * ny, z = new Float32Array(N);
  for (let k = 0; k < N; k++) z[k] = 50 - (k % nx) * dx * S;
  const E = creeEau({ nx, ny, dx, z, n: plat(N, man), sources: [0, 1, 2].map(j => ({ k: j * nx, q: () => q * dx })) });
  while (E.t < 6 * 3600) E.avance();
  const a = (q * man / Math.sqrt(S)) ** 0.6, m = E.h[nx + 60];
  verifie('hauteur normale de Manning', Math.abs(m / a - 1) < 0.03, `${m.toFixed(3)} m calculés, ${a.toFixed(3)} m attendus`);
  const v = E.vitesse(nx + 60); verifie('vitesse', Math.abs(v / (q / a) - 1) < 0.04, `${v.toFixed(2)} m/s, ${(q / a).toFixed(2)} attendus`);
  const bil = (E.entre - E.sorti - E.volume()) / E.entre; verifie('eau conservée (rivière)', Math.abs(bil) < 1e-3, `écart ${(bil * 100).toFixed(4)} %`); }

// 2. Lac au repos sur un fond quelconque
{ const nx = 60, ny = 60, N = nx * ny, z = Float32Array.from({ length: N }, (_, k) => 3 * Math.sin(k * 1.7) + 2 * Math.cos(k * 0.31));
  const E = creeEau({ nx, ny, dx: 25, z, n: plat(N, 0.03), bord: 'ferme' }); E.remplis(k => Math.max(0, 1 - z[k]));
  const V = creeVague({ nx, ny, dx: 25, z, n: plat(N, 0.03), bords: { o: 'mur', e: 'mur', s: 'mur', n: 'mur' } }); for (let k = 0; k < N; k++) V.h[k] = Math.max(0, 1 - z[k]);
  for (let i = 0; i < 500; i++) { E.avance(); V.avance(); }
  let a = 0, b = 0; for (let k = 0; k < N; k++) { a = Math.max(a, E.vitesse(k)); b = Math.max(b, V.vitesse(k)); }
  verifie('lac au repos (inertiel)', a < 1e-3, `vitesse maximale ${a.toExponential(1)} m/s`); verifie('lac au repos (complet)', b < 1e-3, `vitesse maximale ${b.toExponential(1)} m/s`); }

// 3. Rupture de barrage sur fond mouillé, solution exacte de Stoker : plateau entre les deux ondes
{ const hl = 6, hr = 1, nx = 400, ny = 1, dx = 5, N = nx; let hm = 3;
  for (let i = 0; i < 200; i++) { const f = 2 * (Math.sqrt(G * hl) - Math.sqrt(G * hm)) - (hm - hr) * Math.sqrt(G * (hm + hr) / (2 * hm * hr)); hm += f > 0 ? 0.01 : -0.01; }
  const V = creeVague({ nx, ny, dx, z: plat(N, 0), n: plat(N, 0), bords: { o: 'mur', e: 'mur', s: 'mur', n: 'mur' } }); for (let k = 0; k < N; k++) V.h[k] = k < 200 ? hl : hr;
  while (V.t < 40) V.avance();
  verifie('rupture de barrage (Stoker), hauteur', Math.abs(V.h[230] / hm - 1) < 0.02, `${V.h[230].toFixed(2)} m, ${hm.toFixed(2)} attendus`);
  const c = hm * 2 * (Math.sqrt(G * hl) - Math.sqrt(G * hm)) / (hm - hr); let i = nx - 1; while (V.h[i] < (hm + hr) / 2) i--;
  verifie('rupture de barrage, vitesse du front', Math.abs((i - 199.5) * dx / 40 / c - 1) < 0.03, `${((i - 199.5) * dx / 40).toFixed(2)} m/s, ${c.toFixed(2)} attendus`); }

// 4. Rupture sur fond sec (Ritter) : h(x=0) = 4/9 h0
{ const nx = 600, dx = 5, V = creeVague({ nx, ny: 1, dx, z: plat(nx, 0), n: plat(nx, 0), bords: { o: 'mur', e: 'mur', s: 'mur', n: 'mur' } }); for (let k = 0; k < 300; k++) V.h[k] = 10;
  while (V.t < 40) V.avance(); verifie('fond sec (Ritter), hauteur au barrage', Math.abs(V.h[300] / (40 / 9) - 1) < 0.04, `${V.h[300].toFixed(2)} m, ${(40 / 9).toFixed(2)} attendus`); }

// 5. Onde longue : célérité racine(g h) et loi de Green (amplitude en h^-1/4) sur un fond qui remonte doucement
{ const nx = 4000, dx = 50, z = new Float32Array(nx), T = 1500, A = 0.2; for (let i = 0; i < nx; i++) z[i] = -100 + 75 * Math.min(1, Math.max(0, (i - 1000) / 2000));
  const V = creeVague({ nx, ny: 1, dx, z, n: plat(nx, 0), bords: { o: t => (t < T ? A * Math.sin((Math.PI * t) / T) ** 2 : 0), e: 'libre', s: 'mur', n: 'mur' } }); for (let k = 0; k < nx; k++) V.h[k] = -z[k];
  const m1 = [0, 0], m2 = [0, 0]; while (V.t < 9000) { V.avance(); const a = V.h[500] + z[500], b = V.h[3500] + z[3500]; if (a > m1[0]) { m1[0] = a; m1[1] = V.t; } if (b > m2[0]) { m2[0] = b; m2[1] = V.t; } }
  verifie('loi de Green', Math.abs(m2[0] / m1[0] / 4 ** 0.25 - 1) < 0.06, `amplification ${(m2[0] / m1[0]).toFixed(3)}, ${(4 ** 0.25).toFixed(3)} attendue`);
  let d = 0; for (let i = 500; i < 3500; i++) d += dx / Math.sqrt(-G * z[i]); verifie('temps de trajet', Math.abs((m2[1] - m1[1]) / d - 1) < 0.02, `${(m2[1] - m1[1]).toFixed(0)} s, ${d.toFixed(0)} attendus`); }
console.log(rate ? `RATÉ : ${rate} contrôle(s)` : 'Tout est bon'); process.exit(rate ? 1 : 0);
