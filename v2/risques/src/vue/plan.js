// Le plan à plat : visible tout de suite, avant le monde 3D et à sa place quand il ne peut pas s'afficher. Le département et ses 226 communes à toucher, ou la commune choisie pendant que la 3D se charge.
import { D, communeEn } from '../../../jeu/src/interface/donnees.js';
import { B } from '../bus.js';
import { L, choisisCommune, boiteDe } from '../lieu.js';
import { $ } from '../ui/commun.js';
import { place } from '../ui/place.js';

const H = {}; let g, vu = true, survol = null, T = null, tout = false;
const POLICE = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';
export const ouvert = () => vu;
/** oui : montre le département entier, pour choisir ; non : cache le plan. */
export function montre(oui) { vu = oui; tout = oui; H.racine.hidden = !oui; if (oui) dessine(); }
/** Une fois la 3D prête, choisir une commune referme le plan. */
export const apres = { ferme: false };
export const etat = t => { if (H.etat.textContent !== t) H.etat.textContent = t; H.etat.hidden = !t; };
export function construit() {
  H.toile = $('canvas', { role: 'img', 'aria-label': 'Carte des 226 communes des Pyrénées-Orientales. La même liste est dans le panneau.' }); g = H.toile.getContext('2d');
  H.etat = $('p', { class: 'r-etat', role: 'status', hidden: true });
  H.racine = $('div', { class: 'r-plan' }, H.toile, H.etat);
  const lieu = e => { if (!T) return null; const x = (e.clientX - T.dx) / T.k, y = -(e.clientY - T.dy) / T.k; return communeEn(x, y); };
  H.toile.addEventListener('pointermove', e => { const c = lieu(e); if (c !== survol) { survol = c; H.toile.style.cursor = c ? 'pointer' : ''; dessine(); } });
  H.toile.addEventListener('click', e => { const c = lieu(e); if (c) { tout = false; choisisCommune(c); if (apres.ferme) { montre(false); B.emet('carte'); } } });
  for (const n of ['lieu', 'etape', 'monde']) B.ecoute(n, () => requestAnimationFrame(dessine));
  addEventListener('resize', () => dessine());
  return H.racine;
}
const chemin = p => { for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](p[i] * T.k + T.dx, -p[i + 1] * T.k + T.dy); };
export function dessine() {
  if (!vu || !H.racine?.isConnected) return;
  const p = Math.min(2, devicePixelRatio || 1), F = place.libre(), c = tout ? null : L.commune;
  H.toile.width = Math.round(innerWidth * p); H.toile.height = Math.round(innerHeight * p); g.setTransform(p, 0, 0, p, 0, 0); g.fillStyle = '#e9eef2'; g.fillRect(0, 0, innerWidth, innerHeight);
  if (!D.communes.length) return;
  let [x0, y0, x1, y1] = c ? boiteDe(c) : D.communes.reduce((b, q) => { const r = boiteDe(q); return [Math.min(b[0], r[0]), Math.min(b[1], r[1]), Math.max(b[2], r[2]), Math.max(b[3], r[3])]; }, [1e9, 1e9, -1e9, -1e9]);
  const m = 34, bas = 70, k = Math.min((F.l - 2 * m) / (x1 - x0), (F.b - F.h - m - bas) / (y1 - y0));
  T = { k, dx: F.g + F.l / 2 - ((x0 + x1) / 2) * k, dy: (F.h + m + F.b - bas) / 2 + ((y0 + y1) / 2) * k };
  g.lineJoin = 'round';
  for (const q of D.communes) { g.beginPath(); for (const a of q.contours) { chemin(a); g.closePath(); } g.fillStyle = q === L.commune ? '#c9dcec' : q === survol ? '#dfe8d8' : '#fbfaf6'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#8b98a5'; g.stroke(); }
  if (D.carte) {
    g.strokeStyle = g.fillStyle = '#7fb0d6'; for (const e of D.carte.eaux) { g.beginPath(); chemin(e); g.closePath(); g.fill(); }
    for (const r of D.carte.routes) { if (+r.k > (c ? 3 : 1)) continue; g.beginPath(); chemin(r.p); g.lineWidth = c ? [5, 4, 2.6, 1.4][+r.k] : 2 - +r.k * 0.6; g.strokeStyle = +r.k < 2 ? '#b0762b' : '#a9a294'; g.stroke(); }
  }
  if (L.commune) { g.beginPath(); for (const a of L.commune.contours) { chemin(a); g.closePath(); } g.lineWidth = 3; g.strokeStyle = '#1b2733'; g.stroke(); }
  const pris = [], N = [...D.communes].sort((a, b) => (b === L.commune) - (a === L.commune) || (b === survol) - (a === survol) || (b.h || 0) - (a.h || 0));
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const q of N) { const x = q.x * k + T.dx, y = -q.y * k + T.dy, fort = q === L.commune || q === survol; g.font = `${fort ? 700 : 500} ${fort ? 17 : 14}px ${POLICE}`; const w = g.measureText(q.n).width; if (x - w / 2 < F.g + 4 || x + w / 2 > F.g + F.l - 4 || y < F.h + 10 || y > F.b - 30 || pris.some(b => Math.abs(b[0] - x) < (b[2] + w) / 2 + 6 && Math.abs(b[1] - y) < 19)) continue; pris.push([x, y, w]); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.9)'; g.strokeText(q.n, x, y); g.fillStyle = '#1b2733'; g.fillText(q.n, x, y); }
  let e = 1; for (let d = 0; d < 6; d++) for (const r of [1, 2, 5]) if (r * 10 ** d * k <= 160) e = r * 10 ** d;
  const X = F.g + F.l - 24 - e * k, Y = F.b - 22; g.fillStyle = '#1b2733'; g.fillRect(X, Y, e * k, 4); g.font = `600 14px ${POLICE}`; g.fillText(e >= 1000 ? `${e / 1000} km` : `${e} m`, X + (e * k) / 2, Y - 11); g.fillText('N', F.g + F.l - 26, F.h + 40); g.beginPath(); g.moveTo(F.g + F.l - 26, F.h + 12); g.lineTo(F.g + F.l - 19, F.h + 30); g.lineTo(F.g + F.l - 33, F.h + 30); g.fill();
  globalThis.__PLANVERS = nom => { const q = D.communes.find(e => e.n === nom); return [q.x * T.k + T.dx, -q.y * T.k + T.dy]; };
  globalThis.__PLAN = { commune: c?.n || null, communes: D.communes.length, t: performance.now() };
}
