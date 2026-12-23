// Changer de mode ou de véhicule, se téléporter, revenir sur la route. Expose les fonctions du contrat sur J.
import { CATALOGUE, fiche } from './catalogue.js';
import { routeProche, routeVoisine, plusLoin, surFile } from './placement.js';
import { couloirLibre, enVol } from './envol.js';

const attends = ms => new Promise(r => setTimeout(r, ms));

export function creeModes(J, { V, C, A }) {
  const S = J.joueur,
    M = J.monde,
    choix = { voiture: 'citadine', avion: 'avion' };
  const libre = (x, y, cap) => V.libreEn(x, y, cap) && !(J.trafic && J.trafic.touche && J.trafic.touche(x, y, cap, 7, 2.4));
  let voile = null,
    numero = 0;

  // ── voile doux pendant les remises en place ──
  function creeVoile() {
    const d = document.createElement('div');
    d.id = 'voile';
    d.style.cssText = 'position:fixed;inset:0;z-index:8;background:#cfe8f3;opacity:0;pointer-events:none;transition:opacity .22s ease';
    document.body.append(d);
    return d;
  }
  const couvre = oui => {
    voile ||= creeVoile();
    voile.style.opacity = oui ? 1 : 0;
    return oui ? attends(230) : Promise.resolve();
  };
  /** Changement de lieu immédiat : l'image est couverte à l'instant même, puis la nouvelle vue apparaît en fondu. */
  function fondu() {
    voile ||= creeVoile();
    const d = voile.style;
    d.transition = 'none';
    d.opacity = 1;
    setTimeout(() => {
      d.transition = 'opacity .75s ease';
      d.opacity = 0;
      setTimeout(() => (d.transition = 'opacity .22s ease'), 800);
    }, 140);
  }

  /** Plus court encore : l'écran est couvert le temps d'une image, et la vue revient aussitôt. */
  function eclair() {
    voile ||= creeVoile();
    const d = voile.style;
    d.transition = 'none';
    d.opacity = 1;
    setTimeout(() => {
      d.transition = 'opacity .16s ease-out';
      d.opacity = 0;
      setTimeout(() => (d.transition = 'opacity .22s ease'), 200);
    }, 40);
  }

  // ── poser le joueur ──
  function poseVoiture(p) {
    V.pose(p.x, p.y, p.cap, 0, p.z);
    C.oublie();
    Object.assign(S, { x: p.x, y: p.y, z: V.etat.z, cap: p.cap, v: 0, dir: 0, tangage: 0, roulis: 0, hauteurSol: 0, auSol: true });
    J.voitureRecale?.();
  }
  function poseAvion(p) {
    A.pose(p.x, p.y, p.cap, p);
    Object.assign(S, {
      x: p.x,
      y: p.y,
      z: A.etat.z,
      cap: p.cap,
      v: A.etat.v,
      dir: 0,
      tangage: 0,
      roulis: 0,
      hauteurSol: A.etat.hauteur,
      auSol: A.etat.auSol,
    });
  }
  // Bloc existant le plus proche, quand on vise hors de la carte.
  function surCarte(x, y) {
    if (M.existe(M.cle(x, y))) return { x, y };
    let mieux = null,
      d0 = 1e12;
    const C2 = M.C;
    for (const c of Object.keys(M.IDX.blocs)) {
      const [i, j] = c.split('_').map(Number),
        qx = Math.min(Math.max(x, i * C2 + 60), (i + 1) * C2 - 60),
        qy = Math.min(Math.max(y, j * C2 + 60), (j + 1) * C2 - 60),
        d = Math.hypot(qx - x, qy - y);
      if (d < d0) {
        d0 = d;
        mieux = { x: qx, y: qy };
      }
    }
    return mieux || { x, y };
  }
  // Pas de route à portée (sommet, plage, pleine mer) : le réseau du domaine Conduite connaît la plus proche, même très loin, d'où l'on peut repartir.
  function routeDuReseau(x, y) {
    try {
      const N = J.reseau,
        r = N && N.pret && (N.plusProche(x, y, { boucle: true }) || N.plusProche(x, y, { rayon: 60000, boucle: true }));
      return r && Number.isFinite(r.x) ? { x: r.x, y: r.y } : null;
    } catch {
      return null;
    }
  }
  /** Une piste de montagne sous le point : mieux que rien, et parfois le seul chemin (Canigou). */
  const surPiste = (x, y, cap) => {
    const q = M.routeEn(x, y, undefined, 4, w => w.niv === 0);
    return q ? surFile(q, cap) : null;
  };
  /** Peut-on lire le lieu visé ? Sans connexion, on reste où l'on est au lieu d'attendre devant un rideau. `demande` : l'enfant vient de le demander, on lui répond à chaque fois. */
  let prevenu = -1e9;
  async function joignable(x, y, demande) {
    const c = M.cle(x, y);
    if (!M.existe(c)) return true;
    try {
      await (await fetch(M.adresse(c) + 'l.bin', { signal: AbortSignal.timeout?.(12000) })).arrayBuffer();
      return true;
    } catch {
      if (demande || performance.now() - prevenu > 15000) J.ui?.annonce?.('Internet ne répond pas.', { icone: 'route', sous: 'On reste ici. Réessaie dans un petit moment.', duree: 5500, voix: true, priorite: 2 });
      prevenu = performance.now();
      return false;
    }
  }

  /** Le lieu visé est sur un pont : c'est le tablier qu'il faut, pas la route qui passe dessous. Le réseau connaît le niveau et la hauteur. */
  function surPont(x, y, cap) {
    const N = J.reseau;
    if (!N?.pret || !N.R) return null;
    const q = N.plusProche(x, y, { cap, rayon: 40 }),
      R = N.R;
    if (!q || !(R.niv[q.e] > 0) || q.d > R.larg[q.e] / 20 + 1.5) return null;
    const a = R.Z[R.A[q.e]],
      z = a + ((R.Z[R.B[q.e]] - a) * q.s) / Math.max(1, R.L[q.e]),
      r = M.routeEn(q.x, q.y, z, 3, w => w.niv > 0);
    return r ? surFile(r, cap) : null;
  }
  /** Neuf mètres sans mur derrière la voiture : la place de la caméra. */
  function recul(p) {
    let plein = 0;
    for (let d = 1.5; d < 9.5; d += 0.7) {
      plein = M.obstacleEn(p.x - Math.cos(p.cap) * d, p.y - Math.sin(p.cap) * d, p.z) ? plein + 0.7 : 0;
      if (plein >= 2.8) return false;
    }
    return true;
  }
  /** À l'arrivée quelque part, dos à une maison : on avance un peu dans la rue, pour que l'enfant voie sa voiture et la route. */
  function bienVu(p) {
    if (!p || recul(p)) return p;
    for (let avance = 4; avance <= 24; avance += 4) {
      const q = plusLoin(M, p, libre, avance);
      if (q && Math.hypot(q.x - p.x, q.y - p.y) < avance + 6 && Math.cos(q.cap - p.cap) > 0 && recul(q)) return q;
    }
    return p;
  }
  /** Un lieu au bout d'une piste (abbaye Saint-Martin-du-Canigou) : on arrive sur la piste, devant le lieu, pas sur la route au fond de la vallée. */
  const placeRoute = (x, y, cap) => {
    const p = surPont(x, y, cap) || routeProche(M, x, y, cap, { libre });
    return (p && Math.hypot(p.x - x, p.y - y) > 150 && surPiste(x, y, cap)) || p;
  };

  async function chargeAutour(x, y, ordre) {
    M.recale(x, y);
    M.redemande(x, y);
    J.charge = true;
    const t0 = performance.now();
    while (ordre === numero && performance.now() - t0 < 45000 && !M.pret(x, y) && M.echecs(x, y) < 3) {
      if (J.pause) M.maj(0.016, performance.now());
      await attends(16);
    }
    if (ordre === numero) J.charge = false;
    return ordre === numero;
  }

  /** Va tout de suite ailleurs. En voiture : posé dans la bonne file de la route la plus proche. En avion : en vol au-dessus du lieu. Promesse tenue à l'arrivée. */
  async function teleporte(x, y, cap, { voile: v = true } = {}) {
    const ordre = ++numero;
    J.bus.emet('teleport', { x, y }); // tout de suite : le pilote automatique qui nous appelle démarre juste après
    ({ x, y } = surCarte(x, y));
    J.fige = true;
    if (v) couvre(true);
    if (!M.blocEn(x, y) && !(await joignable(x, y, !v))) {
      if (ordre === numero) J.fige = false;
      if (v) couvre(false);
      return false;
    }
    if (ordre !== numero) return false;
    Object.assign(S, { x, y, v: 0, cap: cap ?? S.cap, z: (J.lointain && J.lointain.solEn && J.lointain.solEn(x, y)) ?? S.z ?? 0 });
    if (!(await chargeAutour(x, y, ordre))) return false;
    if (S.mode === 'avion') {
      S.z = M.solEn(x, y);
      poseAvion({ x, y, cap: cap ?? S.cap, z: Math.max(M.solEn(x, y), 0) + (A.fiche.vol.type === 'helico' ? 90 : 220) });
    } else {
      let p = placeRoute(x, y, cap) || surPiste(x, y, cap);
      // jamais posé dans l'eau ni sur un sommet : la route du réseau, sinon la dernière route suivie, sinon le départ
      for (const ailleurs of [() => routeDuReseau(x, y), () => J.derniereRoute, () => J.depart]) {
        const r = !p && M.blocEn(x, y) && ailleurs();
        if (!r) continue;
        Object.assign(S, { x: r.x, y: r.y });
        if (!(await chargeAutour(r.x, r.y, ordre))) return false;
        p = routeProche(M, r.x, r.y, cap, {}) || surPiste(r.x, r.y, cap);
      }
      if (!J.auto.actif) poseVoiture(bienVu(p) || { x, y, z: M.hauteurEn(x, y), cap: cap ?? S.cap });
    }
    J.fige = false;
    J.vueNette?.();
    await attends(60);
    if (v) couvre(false);
    return true;
  }

  /** « Retour sur la route » : la voiture est reposée tout de suite sur la route la plus proche, un peu plus loin si elle était coincée. Un éclair, et on repart. */
  let enCours = false;
  async function remetSurRoute() {
    if (S.mode !== 'voiture' || enCours || J.fige) return false;
    if (J.auto.actif) J.auto.arrete?.();
    const e = { x: S.x, y: S.y, z: S.z ?? V.etat.z, cap: S.cap },
      coince = C.etat.coince || !!C.etat.manoeuvre || V.etat.bloque > 1,
      R = J.derniereRoute,
      p =
        (coince && routeVoisine(M, e, { libre, avance: 14, rayon: 25 })) ||
        routeVoisine(M, e, { libre }) ||
        (R && M.blocEn(R.x, R.y) && routeVoisine(M, { ...R, z: R.z ?? e.z }, { libre })); // au large : là où il a quitté la route
    if (!p) {
      const r = routeDuReseau(S.x, S.y) || R || J.depart || S;
      return teleporte(r.x, r.y, S.cap);
    }
    enCours = true;
    eclair();
    if (Math.hypot(p.x - S.x, p.y - S.y) > 80) J.bus.emet('teleport', { x: p.x, y: p.y });
    poseVoiture(p);
    J.vueNette?.();
    await attends(180);
    enCours = false;
    return true;
  }

  /** Passe de la voiture à l'avion et inversement. L'avion décolle tout seul depuis la route si elle est droite et dégagée ; sinon (rue, village, forêt)
   *  il est déjà en vol au-dessus des toits. La voiture se pose sur la route la plus proche. */
  function changeMode(mode) {
    if (mode !== 'avion' && mode !== 'voiture') mode = S.mode === 'avion' ? 'voiture' : 'avion';
    if (mode === S.mode) return S.mode;
    if (J.auto.actif) J.auto.arrete?.();
    if (mode === 'avion') {
      J.parc.montre(choix.avion);
      A.regle(fiche(choix.avion));
      S.mode = 'avion';
      const { x, y } = S,
        type = A.fiche.vol.type;
      if (couloirLibre(M, x, y, S.cap, type)) {
        poseAvion({ x, y, cap: S.cap, v: Math.max(0, S.v) });
        A.decolle();
      } else {
        fondu();
        poseAvion(enVol(M, x, y, S.cap, J.lointain?.solEn));
      }
      J.bus.emet('mode', { mode });
    } else {
      const haut = S.hauteurSol > 4,
        { x, y, cap } = S;
      J.parc.montre(choix.voiture);
      V.regle(fiche(choix.voiture));
      S.mode = 'voiture';
      S.v = 0;
      J.bus.emet('mode', { mode });
      const p = M.blocEn(x, y) && placeRoute(x, y, cap);
      if (p) {
        if (haut) fondu();
        J.bus.emet('teleport', { x: p.x, y: p.y });
        poseVoiture(p);
        J.vueNette?.();
      } else teleporte(x, y, cap);
    }
    return mode;
  }

  /** Choisit un véhicule ; s'il est du mode en cours il apparaît aussitôt, sinon il servira au prochain changement de mode. */
  function choisitVehicule(id) {
    const f = fiche(id);
    if (!f) return false;
    choix[f.mode] = id;
    if (S.mode !== f.mode) return true;
    if (f.mode === 'voiture') {
      V.regle(f);
      J.parc.montre(id);
      V.pose(S.x, S.y, S.cap, S.v, S.z);
      C.oublie();
      if (!V.libreEn(S.x, S.y, S.cap)) {
        const p = plusLoin(M, V.etat, libre, 6);
        if (p) poseVoiture(p);
      }
      J.voitureRecale?.();
    } else {
      const e = A.etat,
        v = { x: e.x, y: e.y, cap: e.cap, v: e.v, ...(e.auSol ? {} : { z: e.z }) };
      A.regle(f);
      J.parc.montre(id);
      poseAvion(v);
    }
    J.vueNette?.(true);
    J.bus.emet('vehicule', { id });
    return true;
  }

  Object.assign(J, {
    vehicules: CATALOGUE.map(({ id, nom, mode, icone }) => ({ id, nom, mode, icone })),
    changeMode,
    teleporte,
    remetSurRoute,
    choisitVehicule,
  });
  V.regle(fiche(choix.voiture));
  A.regle(fiche(choix.avion));
  const vu = J.prm.get('vehicule');
  if (vu && fiche(vu)) choisitVehicule(vu);
  J.parc.montre(choix.voiture);
  return {
    choix,
    poseVoiture,
    poseAvion,
    get teleporteEnCours() {
      return !!J.fige;
    },
  };
}
