// Domaine Lointain et ciel : la carte graphique peut lâcher le jeu (tablette à court de mémoire, veille). On prévient avec un mot simple et on repart au même endroit, en plus léger.
const CLE = 'niveauConseil';
export const conseil = {
  lis() {
    try {
      const v = JSON.parse(localStorage.getItem(CLE));
      return Number.isInteger(v) && v >= 0 && v <= 3 ? v : null;
    } catch {
      return null;
    }
  },
  ecris(n) {
    try {
      localStorage.setItem(CLE, JSON.stringify(n));
    } catch {
      /* mémoire refusée : on recommencera l'essai la prochaine fois */
    }
  },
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
    const n = J.qualite.niveau;
    if (n > 0) conseil.ecris(n - 1);
    panneau('L’image revient tout de suite…');
    const S = J.joueur,
      u = new URL(location.href);
    u.searchParams.set('x', Math.round(S.x));
    u.searchParams.set('y', Math.round(S.y));
    u.searchParams.set('cap', (S.cap || 0).toFixed(2));
    u.searchParams.delete('q');
    setTimeout(() => location.replace(u), 1200);
  });
}
