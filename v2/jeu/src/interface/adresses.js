// Recherche d'adresse limitée aux Pyrénées-Orientales (géocodage de la Géoplateforme IGN, gratuit, sans clé). Rend les points en Lambert 93.
const URL_GEO = 'https://data.geopf.fr/geocodage/search';
const dans66 = f => String(f.properties.citycode || '').startsWith('66');
const lis = async q => {
  const r = await fetch(URL_GEO + q);
  if (!r.ok) throw new Error('http ' + r.status);
  return (await r.json()).features || [];
};

/** { lieux : au plus 6 adresses du 66, ailleurs : nom du lieu si la demande vise clairement un autre département } */
export async function cherche(texte) {
  const q = '?q=' + encodeURIComponent(texte.slice(0, 180));
  const [ici, partout] = await Promise.all([lis(q + '&limit=8&depcode=66'), lis(q + '&limit=3')]).then(([a, b]) => [a.filter(dans66), b]);
  const haut = partout[0]?.properties,
    loin = haut && !String(haut.citycode || '').startsWith('66') && haut.score > (ici[0]?.properties.score ?? 0) + 0.15;
  return {
    lieux: ici.slice(0, 6).map(f => ({ nom: f.properties.label, x: f.properties.x, y: f.properties.y })),
    ailleurs: loin ? haut.label + (haut.context ? ' (' + haut.context.split(',')[0] + ')' : '') : '',
  };
}

export const HORS = 'Le jeu fonctionne seulement dans les Pyrénées-Orientales.';

/** Champ d'adresse avec ses propositions. `choisit` reçoit { nom, x, y }. */
export function champAdresse(el, choisit, { exemple = '12 rue de la République, Perpignan', bouton = 'Chercher' } = {}) {
  const champ = el('input', { type: 'search', class: 'adr-champ', placeholder: exemple, autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'Adresse dans les Pyrénées-Orientales' }),
    liste = el('ul', { class: 'adr-liste' }),
    message = el('p', { class: 'adr-message', role: 'status' });
  let n = 0,
    minuterie = 0;
  const vide = () => {
    n++;
    clearTimeout(minuterie);
    liste.replaceChildren();
    message.textContent = '';
  };
  const lance = async () => {
    const t = champ.value.trim(),
      k = ++n;
    if (t.length < 3) return;
    message.textContent = 'Je cherche…';
    try {
      const r = await cherche(t);
      if (k !== n) return;
      message.textContent = r.ailleurs
        ? `« ${r.ailleurs} » est hors du département. ${HORS}${r.lieux.length ? ' Dans le 66, il y a ceci :' : ''}`
        : r.lieux.length
          ? 'Touche une adresse dans la liste.'
          : `Adresse introuvable dans les Pyrénées-Orientales. ${HORS}`;
      liste.replaceChildren(
        ...r.lieux.map(l =>
          el(
            'li',
            {},
            el('button', { type: 'button', on: { click: () => { vide(); champ.value = l.nom; champ.blur(); choisit(l); } } }, l.nom),
          ),
        ),
      );
    } catch {
      if (k === n) message.textContent = 'La recherche d’adresse ne répond pas. Vérifie la connexion et réessaie.';
    }
  };
  champ.addEventListener('input', () => {
    vide();
    if (champ.value.trim().length > 3) minuterie = setTimeout(lance, 500);
  });
  const boite = el(
    'div',
    { class: 'adr' },
    el(
      'form',
      { on: { submit: e => { e.preventDefault(); clearTimeout(minuterie); lance(); } } },
      champ,
      el('button', { type: 'submit', class: 'adr-ok' }, bouton),
    ),
    message,
    liste,
  );
  // les touches tapées dans le champ ne conduisent pas la voiture
  for (const t of ['keydown', 'keyup']) boite.addEventListener(t, e => e.stopPropagation());
  return { boite, champ };
}

export const STYLE_ADRESSE = `
.adr form { display: flex; gap: 8px; }
.adr-champ { flex: 1; min-width: 0; font: 600 17px "Baloo 2", system-ui, sans-serif; padding: 11px 14px; border: 3px solid #1d2b4f; border-radius: 14px; background: #fff; color: #1d2b4f; }
.adr-ok { font: 800 16px "Baloo 2", system-ui, sans-serif; padding: 0 18px; border: 3px solid #1d2b4f; border-radius: 14px; background: #f7c42d; color: #1d2b4f; cursor: pointer; }
.adr-message { margin: 6px 4px 0; font: 600 15px "Baloo 2", system-ui, sans-serif; color: #7a2a1d; }
.adr-message:empty { display: none; }
.adr-liste { list-style: none; margin: 6px 0 0; padding: 0; max-height: 34dvh; overflow-y: auto; touch-action: pan-y; }
.adr-liste button { width: 100%; text-align: left; font: 600 16px "Baloo 2", system-ui, sans-serif; padding: 10px 14px; margin: 0 0 6px; border: 2px solid #1d2b4f; border-radius: 12px; background: #fffdf7; color: #1d2b4f; cursor: pointer; }
.adr-liste button:hover, .adr-liste button:focus-visible { background: #ffe9a8; }`;
