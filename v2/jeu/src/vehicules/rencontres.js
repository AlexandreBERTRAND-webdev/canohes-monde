// Les autres voitures devant le joueur : ralentir derrière, doubler, contourner, glisser le long. Sans rendu : utilisé par voiture.js et par les essais Node (essais/test_doubler.mjs).
const borne = (v, a, b) => (v < a ? a : v > b ? b : v);

const bordDans = (M, e, c, s, d) => {
  for (let k = 0; k < d; k += 4) if (!M.existe(M.cle(e.x + c * k, e.y + s * k))) return k;
  return d;
};

/** Par où sortir d'un autre rectangle { x, y, cap, long, larg } : l'axe où l'on mord le moins. */
function separe(e, F, o) {
  const dx = e.x - o.x,
    dy = e.y - o.y,
    L = o.long || 4.2,
    l = o.larg || 1.8,
    co = Math.abs(Math.cos(o.cap - e.cap)),
    so = Math.abs(Math.sin(o.cap - e.cap));
  let mieux = { nx: 0, ny: 0, prof: 9 };
  for (const [axe, demi] of [
    [e.cap, (F.long + L * co + l * so) / 2],
    [e.cap + Math.PI / 2, (F.larg + l * co + L * so) / 2],
    [o.cap, (L + F.long * co + F.larg * so) / 2],
    [o.cap + Math.PI / 2, (l + F.larg * co + F.long * so) / 2],
  ]) {
    const u = dx * Math.cos(axe) + dy * Math.sin(axe),
      prof = demi - Math.abs(u),
      s = u < 0 ? -1 : 1;
    if (prof < mieux.prof) mieux = { nx: Math.cos(axe) * s, ny: Math.sin(axe) * s, prof };
  }
  return mieux;
}

export function creeRencontres(J, V, C) {
  let tTouche = 0,
    tAttente = 0,
    tVu = 9, // depuis le dernier contact
    ignore = 0; // un instant où les autres voitures ne comptent plus : on passe au travers plutôt que de rester coincé

  // Vitesse à ne pas dépasser à cause des autres véhicules, du bord de la carte ou d'un bloc pas encore chargé.
  function limites(dt) {
    const e = V.etat,
      F = V.fiche,
      M = J.monde,
      c = Math.cos(e.cap),
      s = Math.sin(e.cap),
      v = Math.max(0, e.v),
      d = 30 + v * 2.2;
    let lim = 99;
    const bx = e.x + c * d,
      by = e.y + s * d;
    if (!M.existe(M.cle(bx, by))) lim = Math.min(lim, Math.sqrt(2 * 4 * Math.max(0, bordDans(M, e, c, s, d) - 6)));
    else if (!M.blocEn(bx, by)) lim = Math.min(lim, 9);
    // il tourne pour doubler ou contourner : on regarde où il va, et on ne l'arrête jamais tout à fait
    const dir = C.etat.manoeuvre?.phase ? C.cmd.dir : J.entrees.dir,
      tenu = Math.abs(dir) >= 0.06,
      k = tenu ? Math.sign(dir) * Math.max(Math.abs(e.dir), 0.6) * V.courbureMax(v) : v > 2 ? e.r / v : 0;
    let suivi = false;
    if (J.options.aide !== false && !ignore && J.trafic?.proche)
      for (const o of J.trafic.proche(e.x, e.y, 25 + v * 2.4)) {
        const dx = o.x - e.x,
          dy = o.y - e.y,
          long = dx * c + dy * s,
          lat = -dx * s + dy * c - 0.5 * k * long * long,
          trou = long - (F.long + (o.long || 4)) / 2,
          face = Math.cos((o.cap || 0) - e.cap);
        if (trou < -1 || Math.abs(lat) > (F.larg + (o.larg || 1.8)) / 2 + (face < 0 ? -0.35 : 0.15) || (o.z !== undefined && Math.abs(o.z - e.z) > 3))
          continue;
        const l = Math.max(0, (o.v || 0) * face) + Math.sqrt(2 * 3.6 * Math.max(0, trou - 1.6));
        if (l < 1.5) suivi = true;
        lim = Math.min(lim, tenu || tAttente > 2.5 ? Math.max(2.5, l) : l);
      }
    // mains lâchées derrière une voiture arrêtée : il attend un moment, puis avance quand même
    tAttente = J.entrees.gaz > 0.3 && Math.abs(e.v) < 3 ? (suivi ? tAttente + dt : Math.max(0, tAttente - dt * 0.7)) : 0;
    return lim;
  }
  // Contact avec une voiture du trafic : on glisse le long d'elle comme le long d'un mur, jamais de tonneau ; si rien ne se dégage, on passe quand même.
  function contact(dt, cmd) {
    const e = V.etat,
      F = V.fiche;
    ignore = Math.max(0, ignore - dt);
    tVu += dt;
    // Une voiture bouche toute la rue : la seule sortie serait de faire demi-tour. On passe.
    const m = C.etat.manoeuvre;
    if (m?.phase && tVu < 1 && Math.cos(m.capVise - e.cap) < 0.2) {
      ignore = 3;
      m.phase = 0;
      e.bloque = 0;
    }
    const o = !ignore && J.trafic?.touche ? J.trafic.touche(e.x, e.y, e.cap, F.long, F.larg) : null;
    if (!o) {
      tTouche = Math.max(0, tTouche - dt * 0.5);
      return;
    }
    tVu = 0;
    const { nx, ny, prof } = separe(e, F, o),
      c = Math.cos(e.cap),
      s = Math.sin(e.cap),
      a = borne((o.x - e.x) * c + (o.y - e.y) * s, -F.long / 2, F.long / 2),
      vo = o.v || 0,
      recule = Math.min(prof, 0.15);
    V.heurte(nx, ny, V.libreEn(e.x + nx * recule, e.y + ny * recule, e.cap) ? recule : 0, a, cmd, Math.cos(o.cap) * vo, Math.sin(o.cap) * vo);
    Object.assign(e, { nxMur: nx, nyMur: ny, touche: 0.5 });
    if (tTouche < 0.05) J.trafic.ecarte?.(e.x, e.y, 14);
    tTouche += Math.abs(e.v) < 1.5 ? dt : 0;
    if (tTouche > 2) {
      ignore = 2.5;
      tTouche = 0;
    }
  }
  /** Un point à moins d'une demi-largeur d'une voiture du trafic ? Pour choisir par où se dégager. */
  const surTrafic = (x, y) => {
    const m = V.fiche.larg / 2;
    return !ignore && !!J.trafic?.vehicules?.some(o => {
      const dx = x - o.x,
        dy = y - o.y,
        c = Math.cos(o.cap),
        s = Math.sin(o.cap);
      return Math.abs(dx * c + dy * s) < (o.long || 4.2) / 2 + m && Math.abs(-dx * s + dy * c) < (o.larg || 1.8) / 2 + m;
    });
  };

  V.autres.touche = surTrafic;
  return { limites, contact };
}
