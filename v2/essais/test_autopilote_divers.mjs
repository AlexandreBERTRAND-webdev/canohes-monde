// Suite de test_autopilote.mjs (option --divers) : promenade sans but, départs hors de la route, reprise en main, avion.
import { couloirLibre, enVol } from '../jeu/src/vehicules/envol.js';
const ecart = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export async function essaie(E) {
  const { J, V, h, opt, patiente, livre, auHasard, pilote, trafic, horloge } = E,
    S = J.joueur,
    ips = +(opt.ips || 20),
    dt = 1 / ips;
  const veut = n => !opt.seul || opt.seul === n;
  let arrivee = null;
  J.bus.ecoute('arrivee', e => (arrivee = e));

  // Fait tourner le jeu pendant n secondes, ou jusqu'à ce que stop() soit vrai ; note les extrêmes
  async function roule(n, { stop, entrees, chaque } = {}) {
    const M = { t: 0, saut: 0, aMax: 0, fMax: 0, wMax: 0, arret: 0, arretMax: 0, m: 0, immobile: 0 };
    let v0 = S.v,
      x0 = S.x,
      y0 = S.y,
      c0 = S.cap;
    for (; M.t < n && !(stop && stop()); M.t += dt) {
      horloge.avance(dt * 1000);
      await livre();
      J.monde.maj(dt, horloge.lit());
      if (opt.trafic) trafic.maj(J, dt, horloge.lit());
      Object.assign(J.entrees, { gaz: 0, frein: 0, dir: 0, monte: 0, main: 0 }, entrees ? entrees(M.t) : null);
      pilote.maj(J, dt, horloge.lit());
      const ds = Math.hypot(S.x - x0, S.y - y0),
        a = (S.v - v0) / dt;
      M.m += ds;
      if (ds > S.v * dt * 1.6 + 0.4) M.saut++;
      M.aMax = Math.max(M.aMax, a);
      M.fMax = Math.min(M.fMax, a);
      M.wMax = Math.max(M.wMax, Math.abs(ecart(c0, S.cap)) / dt);
      M.immobile = S.v < 0.3 ? M.immobile + dt : 0;
      M.arretMax = Math.max(M.arretMax, M.immobile);
      if (chaque) chaque(M);
      ((v0 = S.v), (x0 = S.x), (y0 = S.y), (c0 = S.cap));
    }
    return M;
  }
  async function place(x, y, cap, mode = 'voiture') {
    J.auto.arrete({ net: true });
    Object.assign(S, { x, y, cap, v: 0, z: undefined, mode });
    await patiente(3000);
    S.z = J.monde.hauteurEn(x, y);
    if (!Number.isFinite(S.z)) S.z = 0;
    // en montagne ou en ville, le jeu fait partir l'avion déjà en vol (vehicules/envol.js)
    if (mode === 'avion' && J.lointain && !couloirLibre(J.monde, x, y, cap)) Object.assign(S, enVol(J.monde, x, y, cap, J.lointain.solEn), { v: 58 });
    arrivee = null;
  }
  const dit = (nom, M, plus) =>
    console.log(
      [
        `${nom} : ${(M.m / 1000).toFixed(1)} km en ${(M.t / 60).toFixed(1)} min`,
        `accélération ${M.aMax.toFixed(1)} / ${M.fMax.toFixed(1)}, rotation ${M.wMax.toFixed(2)}`,
        `sauts ${M.saut}, plus long arrêt ${M.arretMax.toFixed(0)} s`,
        plus || '',
      ].join(', '),
    );

  if (veut('promenade'))
    for (const allure of ['tortue', 'lievre', 'fusee'])
      for (const [nom, p] of [
        ['Canohès', { x: 686576, y: 6172664 }],
        ['Font-Romeu', V['Font-Romeu-Odeillo-Via']],
      ]) {
        await place(p.x, p.y, 0);
        const lieux = [];
        J.auto.lance({ allure });
        const M = await roule(allure !== 'tortue' ? 900 : 1800, {
          stop: () => !J.auto.actif,
          chaque: () => {
            const d = J.auto.voiture.P.destination;
            if (d && lieux.at(-1) !== d.nom) lieux.push(d.nom);
          },
        });
        dit(`promenade ${allure} depuis ${nom}`, M, `${J.auto.actif ? '' : 'ARRÊTÉE '}[${lieux.join(' > ')}]`);
      }

  if (veut('hors')) {
    const bilan = { n: 0, partis: 0, sauts: 0, obstacles: 0, wMax: 0, lent: 0 };
    for (let i = 0; i < 40; i++) {
      const p = auHasard(),
        a = h() * 6.283,
        d = 5 + h() * 60;
      await place(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, h() * 6.283);
      bilan.n++;
      const ok = J.auto.lance({ destination: { nom: 'Canohès', x: 686576, y: 6172664 } });
      if (!ok) {
        console.log('  refus', S.x | 0, S.y | 0);
        continue;
      }
      let touche = 0;
      const M = await roule(60, {
        chaque: () => {
          if (J.monde.obstacleEn && J.monde.obstacleEn(S.x, S.y)) touche++;
        },
      });
      if (M.m > 60) bilan.partis++;
      else console.log('  peu avancé', S.x | 0, S.y | 0, M.m.toFixed(0), J.auto.attente, J.auto.actif);
      bilan.sauts += M.saut;
      bilan.obstacles += touche ? 1 : 0;
      bilan.wMax = Math.max(bilan.wMax, M.wMax);
    }
    console.log('départs hors de la route :', JSON.stringify(bilan));
  }

  if (veut('reprise'))
    for (const allure of ['tortue', 'lievre', 'fusee']) {
      await place(691280, 6177917, 0.8);
      J.auto.lance({ destination: V['Le Perthus'], allure });
      await roule(allure !== 'tortue' ? 200 : 240, { stop: () => S.v > (allure !== 'tortue' ? 45 : 14) });
      const v = S.v,
        M = await roule(12, { stop: () => !J.auto.actif, entrees: () => ({ dir: 0.8 }) });
      dit(
        `reprise en main ${'en ' + allure} à ${(v * 3.6).toFixed(0)} km/h, rendue à ${(S.v * 3.6).toFixed(0)} km/h`,
        M,
        `en ${M.t.toFixed(1)} s, actif ${J.auto.actif}`,
      );
    }

  if (veut('avion'))
    for (const allure of ['tortue', 'lievre', 'fusee']) {
      const B = { n: 0, arrive: 0, hMin: 1e9, sauts: 0, vz: 0, decolle: 0 };
      const suivi = () => {
        let z0 = S.z;
        return M => {
          if (M.t > 25) B.hMin = Math.min(B.hMin, S.hauteurSol);
          const vz = Math.abs(S.z - z0) / dt;
          if (M.t > 25) B.vz = Math.max(B.vz, vz);
          else if (M.t > 0.1) B.decolle = Math.max(B.decolle, vz);
          if (opt.detail && vz > 30 && M.t > 0.1)
            console.log(
              `vz ${vz.toFixed(0)} à ${M.t.toFixed(1)} s en ${S.x | 0} ${S.y | 0}, hauteur ${S.hauteurSol.toFixed(0)}, vitesse ${S.v.toFixed(0)}`,
            );
          z0 = S.z;
        };
      };
      for (let i = 0; i < 8; i++) {
        const a = auHasard(),
          b = auHasard();
        await place(a.x, a.y, h() * 6.283, 'avion');
        J.auto.lance({ destination: { nom: 'but', ...b }, allure });
        const M = await roule(1500, { stop: () => arrivee, chaque: suivi() });
        ((B.n += 1), (B.arrive += arrivee ? 1 : 0), (B.sauts += M.saut));
      }
      console.log(`avion ${allure} :`, JSON.stringify(B));
      await place(686576, 6172664, 0.6, 'avion');
      J.auto.lance({ allure });
      const noms = new Set();
      const s = suivi();
      const M = await roule(allure !== 'tortue' ? 1500 : 3600, { chaque: m => (s(m), noms.add(J.auto.avion.P.but.nom)) });
      dit(
        `tour du département en avion ${allure}`,
        M,
        `hauteur mini ${B.hMin.toFixed(0)} m, vitesse verticale max ${B.vz.toFixed(0)} m/s, ${noms.size} étapes`,
      );
    }
}
