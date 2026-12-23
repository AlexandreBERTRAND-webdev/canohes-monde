// Domaine Lointain et ciel : la carte graphique peut lâcher le jeu (tablette à court de mémoire, veille). On prévient avec un mot simple et on repart au même endroit, en plus léger.
const CLE = 'niveauConseil',
  PERTE = 'niveauPerdu'; // { n, t } : niveau à ne pas dépasser pendant trois jours, l'appareil manquait de mémoire
const lisCle = cle => {
  try {
    return JSON.parse(localStorage.getItem(cle));
  } catch {
    return null;
  }
};
const ecrisCle = (cle, v) => {
  try {
    localStorage.setItem(cle, JSON.stringify(v));
  } catch {
    /* mémoire refusée : on recommencera l'essai la prochaine fois */
  }
};
export const estNiveau = v => Number.isInteger(v) && v >= 0 && v <= 3;
const plafond = () => {
  const p = lisCle(PERTE);
  return estNiveau(p?.n) && Date.now() - p.t < 2.6e8 ? p.n : 3;
};
export const conseil = {
  lis() {
    const v = lisCle(CLE);
    return estNiveau(v) ? v : null;
  },
  ecris: n => ecrisCle(CLE, Math.min(n, plafond())),
};

function panneau(texte) {
  const d = document.createElement('div');
  d.id = 'perte';
  d.setAttribute('role', 'alert');
  d.textContent = texte;
  d.style.cssText =
    'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;text-align:center;padding:2rem;background:#aee3f5;color:#1d2b4f;font:700 1.6rem/1.4 "Baloo 2",system-ui,sans-serif';
  document.body.append(d);
}

export function surveille(J, canvas) {
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    J.pause = true;
    J.perdu = true;
    const auDepart = !J.etapes.some(([nom]) => nom === 'bloc du joueur') && !J.prm.has('reprise'), // le navigateur a relancé la carte graphique avant que rien ne soit chargé : le jeu n'y est pour rien
      n = Math.max(0, J.qualite.niveau - (auDepart ? 0 : 1)),
      suite = performance.now() < 180000 ? (parseInt(J.prm.get('reprise')) || 0) + 1 : 1, // pertes rapprochées
      choix = lisCle('options');
    if (!auDepart) {
      ecrisCle(PERTE, { n, t: Date.now() });
      conseil.ecris(n);
    }
    if (choix?.qualite > n) ecrisCle('options', { ...choix, qualite: n }); // sinon le jeu repartirait aussi lourd, et retomberait
    const S = J.joueur,
      u = new URL(location.href);
    u.searchParams.set('x', Math.round(S.x));
    u.searchParams.set('y', Math.round(S.y));
    u.searchParams.set('cap', (S.cap || 0).toFixed(2));
    if (!auDepart) u.searchParams.delete('q');
    u.searchParams.set('reprise', suite);
    if (suite > 1) u.searchParams.set('q', 0); // même si la mémoire de l'appareil est refusée, on repart au plus léger
    if (suite > 3) {
      // l'appareil n'y arrive pas : on ne recommence pas sans fin
      panneau('Cette tablette est fatiguée. Ferme les autres applications, puis touche l’écran pour recommencer.');
      addEventListener('pointerup', () => location.replace(u), { once: true });
      return;
    }
    panneau('L’image revient tout de suite…');
    setTimeout(() => location.replace(u), 1200);
  });
}
