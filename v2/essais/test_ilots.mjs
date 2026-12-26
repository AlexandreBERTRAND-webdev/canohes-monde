// Trajets autour des îlots : node v2/essais/test_ilots.mjs <reseau.bin> <dossier de blocs>
// Le trafic et le pilote automatique suivent le même fil (conduite/fil.js) ; il vient des axes du réseau, pas du sol dessiné. Pour chaque anneau des blocs, un fil entre par chaque rue,
// ressort par chaque autre rue, puis fait le tour complet : une voiture de 1,9 m ne doit toucher aucun triangle de l'îlot (tout ce qui n'est pas la chaussée, à l'intérieur de l'axe de l'anneau).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const SRC = join(dirname(dirname(fileURLToPath(import.meta.url))), 'jeu', 'src'),
  mod = p => import(pathToFileURL(join(SRC, p)).href);
const { couche, decompresse, ouvre } = await mod('noyau/decode.js'),
  { prepareReseau } = await mod('conduite/reseau_prepare.js'),
  { construitFil } = await mod('conduite/fil.js');
const [RES, BLOCS] = process.argv.slice(2),
  z = gunzipSync(readFileSync(RES)),
  R = prepareReseau(z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength)),
  dernier = a => (a & 1 ? R.A[a >> 1] : R.B[a >> 1]),
  long = a => R.L[a >> 1],
  PAS = 0.25,
  DEMI = 0.95;

/** Anneaux du réseau : suites d'arcs de rond-point qui se referment, dans le sens où l'on roule. */
function anneaux(dans) {
  const vus = new Set(),
    A = [];
  for (let e = 0; e < R.ne; e++) {
    if (R.nat[e] !== 4 || !dans(R.X[R.A[e]], R.Y[R.A[e]])) continue;
    const a0 = R.ouvert[2 * e] ? 2 * e : 2 * e + 1;
    if (vus.has(a0)) continue;
    const L = [];
    let a = a0;
    for (let k = 0; k < 60; k++) {
      L.push(a);
      vus.add(a);
      const n = dernier(a);
      let b = -1;
      for (let i = R.S0[n]; i < R.S0[n + 1]; i++) if (R.nat[R.S[i] >> 1] === 4 && R.ouvert[R.S[i]] && R.S[i] !== (a ^ 1)) b = R.S[i];
      if (b < 0 || b === a0) {
        if (b === a0) A.push(L);
        break;
      }
      if (L.includes(b)) break;
      a = b;
    }
  }
  return A;
}
const trace = a => {
  const e = a >> 1,
    P = [];
  for (let i = R.D[e]; i < R.D[e + 1]; i++) P.push([R.PX[i], R.PY[i]]);
  return a & 1 ? P.reverse() : P;
};
const dedans = (P, x, y) => {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
  return c;
};

let ronds = 0,
  avec = 0,
  fils = [0, 0],
  coupes = [0, 0]; // [d'une rue à une autre, tour complet]
const pires = [];
for (const c of readdirSync(BLOCS).filter(c => /^\d+_\d+$/.test(c) && existsSync(join(BLOCS, c, 'd.bin')))) {
  const [ix, iy] = c.split('_').map(v => +v * 2000),
    d = await ouvre(await decompresse(new Response(readFileSync(join(BLOCS, c, 'd.bin'))))),
    T = [];
  for (const k of d.entete.couches) {
    if (k.nom !== 'trottoir') continue;
    for (const q of couche(k, d.tab))
      for (let i = 0; i < q.tab.pos.length; i += 9) {
        const t = [];
        for (let s = 0; s < 3; s++) t.push(ix + q.o[0] + (q.e[0] * q.tab.pos[i + s * 3]) / 65535, iy - (q.o[2] + (q.e[2] * q.tab.pos[i + s * 3 + 2]) / 65535));
        T.push(t);
      }
  }
  let sansIlot = 0;
  for (const arcs of anneaux((x, y) => x > ix + 60 && x < ix + 1940 && y > iy + 60 && y < iy + 1940)) {
    const P = arcs.flatMap(a => trace(a).slice(0, -1)),
      xs = P.map(p => p[0]),
      ys = P.map(p => p[1]),
      x0 = Math.min(...xs),
      y0 = Math.min(...ys),
      nx = Math.ceil((Math.max(...xs) - x0) / PAS) + 1,
      ny = Math.ceil((Math.max(...ys) - y0) / PAS) + 1,
      G = new Uint8Array(nx * ny);
    let plein = 0;
    for (const t of T) {
      const cx = (t[0] + t[2] + t[4]) / 3,
        cy = (t[1] + t[3] + t[5]) / 3;
      if (cx < x0 || cy < y0 || cx > x0 + nx * PAS || cy > y0 + ny * PAS || !dedans(P, cx, cy)) continue;
      const D = (t[2] - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (t[3] - t[1]);
      if (Math.abs(D) < 1e-4) continue;
      const a = Math.max(0, Math.floor((Math.min(t[0], t[2], t[4]) - x0) / PAS)),
        b = Math.min(nx - 1, Math.ceil((Math.max(t[0], t[2], t[4]) - x0) / PAS)),
        e = Math.max(0, Math.floor((Math.min(t[1], t[3], t[5]) - y0) / PAS)),
        f = Math.min(ny - 1, Math.ceil((Math.max(t[1], t[3], t[5]) - y0) / PAS));
      for (let j = e; j <= f; j++)
        for (let i = a; i <= b; i++) {
          const x = x0 + i * PAS,
            y = y0 + j * PAS,
            u = ((x - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (y - t[1])) / D,
            v = ((t[2] - t[0]) * (y - t[1]) - (x - t[0]) * (t[3] - t[1])) / D;
          if (u >= 0 && v >= 0 && u + v <= 1 && !G[j * nx + i]) {
            G[j * nx + i] = 1;
            plein++;
          }
        }
    }
    ronds++;
    if (plein * PAS * PAS < 4) {
      sansIlot++;
      continue;
    }
    avec++;
    const aire = plein * PAS * PAS;
    if (aire < 25) continue; // pastille au ras de la chaussée : on la franchit (routes_surface._pastille)
    const touche = (x, y) => {
      const i = Math.round((x - x0) / PAS),
        j = Math.round((y - y0) / PAS);
      return i >= 0 && j >= 0 && i < nx && j < ny && G[j * nx + i];
    };
    const tour = arcs.map((_, k) => {
      const n = dernier(arcs[(k + arcs.length - 1) % arcs.length]), // noeud d'où part l'arc k
        V = [];
      for (let i = R.S0[n]; i < R.S0[n + 1]; i++) if (R.nat[R.S[i] >> 1] !== 4) V.push(R.S[i]);
      return { entre: V.filter(v => R.ouvert[v ^ 1]).map(v => v ^ 1), sort: V.filter(v => R.ouvert[v]) };
    });
    tour.forEach(({ entre }, k) => {
      for (const ent of entre)
        for (let m = 1; m <= arcs.length; m++)
          for (const sort of tour[(k + m) % arcs.length].sort)
            for (const o of [{ gare: false }, { gare: false, gauche: true }, { gare: false, rapide: true, vmaxFusee: 60 }]) {
              const suite = [ent, ...Array.from({ length: m }, (_, i) => arcs[(k + i) % arcs.length]), sort],
                F = construitFil(R, suite, { s0: ent & 1 ? long(ent) : 0, s1: sort & 1 ? 0 : long(sort), ...o }),
                plein = m === arcs.length ? 1 : 0;
              if (!F) continue;
              fils[plein]++;
              let pire = 0;
              for (let i = 0; i < F.n; i++)
                for (let w = -DEMI; w <= DEMI; w += 0.19) if (touche(F.x[i] - Math.sin(F.cap[i]) * w, F.y[i] + Math.cos(F.cap[i]) * w)) pire = Math.max(pire, DEMI - Math.abs(w) + 0.05);
              if (pire > 0.1) {
                coupes[plein]++;
                pires.push([pire, `${c} ${P[0].map(v => v.toFixed(0)).join(':')} ${plein ? 'tour complet' : 'traversée'} : mord de ${pire.toFixed(2)} m, îlot de ${(aire).toFixed(0)} m2, largeur ${R.larg[arcs[0] >> 1] / 10}`]);
              }
            }
    });
  }
  console.log(`${c} : anneaux sans îlot dessiné ${sansIlot}`);
}
console.log(`${ronds} ronds-points, ${avec} avec un îlot ; d'une rue à une autre ${fils[0]} trajets, ${coupes[0]} mordent un îlot ; tour complet ${fils[1]}, ${coupes[1]}`);
const vu = new Set();
for (const [, t] of pires.sort((a, b) => b[0] - a[0])) if (!vu.has(t.slice(0, 40)) && vu.add(t.slice(0, 40)) && vu.size <= 15) console.log('  ' + t);
if (coupes[0] > 0.01 * fils[0]) process.exitCode = 1;
