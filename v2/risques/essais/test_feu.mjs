// Contrôle du modèle de feu. node v2/risques/essais/test_feu.mjs
import { prepare, comportement, front, MODELES } from '../src/calcul/feu.js';
let rate = 0; const verifie = (n, ok, d) => { console.log(ok ? 'ok  ' : 'RATÉ', n, ':', d); if (!ok) rate++; };
// D2L2 : morts 6, 7, 8 % ; herbe 60 %, bois 90 % (scénario « sec » de Scott et Burgan)
const H = { mort1: 6, mort10: 7, mort100: 8, herbe: 60, bois: 90 };
for (const m of Object.keys(MODELES)) { const p = prepare(m, H), q = {}; const L = [0, 5, 10, 20].map(mi => { // vent à mi-flamme en mi/h
    const U = mi * 0.44704 * 1.0, r = comportement({ ...p }, U / (0.4 / 1.15), 1, 0, 0, 0, 0.4, null, 6, {}); return `${(r.v / 0.00558).toFixed(1)} ch/h ${(r.L / 0.3048).toFixed(1)} ft`; }); console.log(m.padEnd(4), L.join('  |  ')); }
// ellipse : un feu sans pente ni coupure suit la vitesse maximale et le rapport longueur sur largeur
{ const n = 301, N = n * n, f = x => new Float32Array(N).fill(x), lb = 3, e = Math.sqrt(lb * lb - 1) / lb, r = front({ nx: n, ny: n, dx: 25, v: f(0.5), ux: f(1), uy: f(0), e: f(e), I: f(1e4), departs: [150 * n + 100], tmax: 6000 });
  let xm = 0, ym = 0, aire = 0; for (let k = 0; k < N; k++) if (r.t[k] <= 6000) { xm = Math.max(xm, (k % n) - 100); ym = Math.max(ym, Math.abs(((k / n) | 0) - 150)); aire++; }
  verifie('avance du front', Math.abs(xm * 25 / 3000 - 1) < 0.02, `${xm * 25} m, 3000 attendus`);
  const L = 3000 * (1 + (1 - e) / (1 + e)) , W = L / lb; verifie('largeur', Math.abs(ym * 50 / W - 1) < 0.08, `${ym * 50} m, ${W.toFixed(0)} attendus`); verifie('surface', Math.abs(aire * 625 / (Math.PI * L * W / 4) - 1) < 0.08, `${(aire * 0.0625).toFixed(0)} ha, ${(Math.PI * L * W / 4e4).toFixed(0)} attendus`); }
console.log(rate ? `RATÉ : ${rate}` : 'Tout est bon'); process.exit(rate ? 1 : 0);
