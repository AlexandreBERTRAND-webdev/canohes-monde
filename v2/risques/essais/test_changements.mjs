// Les changements en cours de scénario, avec le vrai travailleur : avant l'heure du changement rien ne bouge, après le résultat diffère (CDC-10, CDC-75).
// node v2/risques/essais/test_changements.mjs [reseau.bin]   (sans réseau routier : les routes ne sont pas contrôlées)
import { readFileSync, existsSync } from 'node:fs';
const D = new URL('../donnees/', import.meta.url).pathname, RESEAU = process.argv[2]; let rate = 0, panne = false; const verifie = (n, ok, d = '') => { console.log(ok ? 'ok  ' : 'RATÉ', n, d); if (!ok) rate++; };
globalThis.fetch = async u => { if (panne) throw new TypeError('connexion coupée'); const f = String(u).endsWith('donnees/reseau.bin') ? RESEAU : String(u).replace(/^.*risques\/donnees\//, D); return f && existsSync(f) ? new Response(readFileSync(f)) : new Response('', { status: 404 }); };
let M = []; globalThis.postMessage = m => M.push(m);
await import('../src/travailleur.js');
const envoie = async data => { M = []; await globalThis.onmessage({ data }); return M; }, un = t => M.find(m => m.type === t);
panne = true; await envoie({ type: 'base', base: 'http://x/' }); verifie('sans connexion, le travailleur le dit au lieu de se taire', un('erreur')?.fatale && un('erreur').reseau);
panne = false; await envoie({ type: 'base', base: 'http://x/' }); verifie('le travailleur démarre', !!un('pret'));
const P0 = [660071, 6179012], cadre = [651000, 6170000, 669000, 6188000], base = { type: 'calcule', risque: 'incendie', cadre, duree: 4, secheresse: 'sec', jeu: 'principal', debrousse: false, departs: [{ x: P0[0], y: P0[1], t: 0 }], vents: [{ t: 0, vent: 40, vient: 320 }] }; let id = 0;
const feu = async o => { await envoie({ ...base, ...o, id: ++id }); const f = un('feu'), d = un('domaine'); return { ...f, D: d.D, routes: un('routes') }; }, combien = (t, f) => { let n = 0; for (let k = 0; k < t.length; k++) if (f(t[k], k)) n++; return n; };
const A = await feu({}), ha = f => combien(f.t, t => t < Infinity) / 16; verifie('feu de départ', ha(A) > 100, `${ha(A).toFixed(0)} ha`);
{ const B = await feu({ vents: [...base.vents, { t: 2, vent: 40, vient: 140 }] }), avant = combien(A.t, (t, k) => (t <= 7200 || B.t[k] <= 7200) && t !== B.t[k]), apres = combien(A.t, (t, k) => (t < Infinity) !== (B.t[k] < Infinity)); verifie('vent retourné à H+2 : identique avant, différent après', avant === 0 && apres > 500, `${avant} cases avant, ${apres} après`); }
{ const B = await feu({ departs: [...base.departs, { x: P0[0] - 2500, y: P0[1] + 2500, t: 3600 }] }), avant = combien(B.t, (t, k) => t < 3600 && t !== A.t[k]), tard = combien(A.t, (t, k) => t < B.t[k]), plus = combien(B.t, (t, k) => t < Infinity && A.t[k] === Infinity); verifie('second départ à H+1 : rien avant, premier feu inchangé', avant === 0 && tard === 0 && plus > 100, `${plus} cases de plus`); }
{ // une ligne fermée tout autour : le feu n'en sort pas, même en sautant
  const r = 600, points = Array.from({ length: 25 }, (_, i) => [P0[0] + r * Math.cos((i * Math.PI) / 12), P0[1] + r * Math.sin((i * Math.PI) / 12)]), B = await feu({ lignes: [{ t: 0, points }] }), loin = combien(B.t, (t, k) => t < Infinity && Math.hypot(B.D.x0 + ((k % B.D.nx) + 0.5) * 25 - P0[0], B.D.y0 + (((k / B.D.nx) | 0) + 0.5) * 25 - P0[1]) > r + 60);
  verifie('ligne d’arrêt : le feu ne la traverse pas', loin === 0 && ha(B) > 10, `${ha(B).toFixed(0)} ha dedans, ${loin} cases dehors`); }
{ const C = { type: 'calcule', risque: 'crue', cadre: [702000, 6154000, 711000, 6163000], periode: 100, montee: 1, mer: 1.5, fin: false }, joue = async o => { await envoie({ ...C, ...o, id: ++id }); return { I: M.filter(m => m.type === 'image'), b: un('fin').bilan }; }, a = await joue({}), b = await joue({ debitsDates: [{ t: 3600, facteur: 2 }] });
  const memes = a.I.filter(i => i.t <= 3600).every((i, q) => i.t === b.I[q].t && i.h.every((h, k) => h === b.I[q].h[k])); verifie('débit doublé à H+1 : images identiques avant, plus d’eau après', memes && b.b.km2 > a.b.km2 * 1.05, `${a.b.km2.toFixed(2)} puis ${b.b.km2.toFixed(2)} km²`); }
if (RESEAU) {
  verifie('routes du feu', A.routes.traces?.length > 0 && A.routes.traces.every((t, i, L) => !i || t.t >= L[i - 1].t), `${A.routes.troncons} tronçons`);
  await envoie({ type: 'coupes', pour: 7, no: 1, cadre, base: A.routes.traces.map(t => ({ e: t.e, t: t.t })), points: [{ x: 661500, y: 6176500, t: 600 }] }); const c = un('coupes'); verifie('route coupée à la main : ajoutée sans refaire le feu', c.pour === 7 && !!c.noms[0] && c.troncons >= A.routes.troncons && c.traces.some(t => t.t === 600 && t.nom === c.noms[0]), JSON.stringify(c.noms));
  await envoie({ type: 'secours', pour: 7, no: 1, x: P0[0], y: P0[1], indisponibles: [] }); const s = un('secours'); verifie('premier centre de secours', s.s > 60 && s.s < 2400, `${s.nom}, ${(s.s / 60).toFixed(1)} min de route`);
  await envoie({ type: 'secours', pour: 7, no: 1, x: P0[0], y: P0[1], indisponibles: [s.nom] }); const s2 = un('secours'); verifie('centre indisponible : un autre, plus loin', s2.nom !== s.nom && s2.s >= s.s, `${s2.nom}, ${(s2.s / 60).toFixed(1)} min`);
} else { verifie('réseau absent : le résultat du feu tient, l’erreur des routes est dite', !!A.routes.erreur && !!A.bilan); }
console.log(rate ? `RATÉ : ${rate}` : 'Tout est bon'); process.exit(rate ? 1 : 0);
