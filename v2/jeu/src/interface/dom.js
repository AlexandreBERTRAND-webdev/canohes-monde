// Petits outils de l'interface : création d'éléments, mémoire de l'appareil, formats de texte.

/** Crée un élément. `props` accepte class, html, on (écouteurs), style et tout attribut ; les enfants vides sont ignorés. */
export function el(balise, props = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'on') for (const [nom, f] of Object.entries(v)) e.addEventListener(nom, f);
    else if (k === 'style') Object.assign(e.style, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  if (balise === 'button' && !props.type) e.type = 'button';
  const utiles = enfants.flat().filter(q => q !== null && q !== undefined && q !== false);
  e.append(...utiles.map(q => (typeof q === 'string' ? insecable(q) : q)));
  return e;
}

/** Espace insécable devant « ! ? : ; » et dans les guillemets : jamais de ponctuation seule en début de ligne. */
export const insecable = t => t.replace(/ ([!?:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');

/** Mémoire de l'appareil (localStorage), muette quand le navigateur la refuse. */
export const memoire = {
  lis(cle, defaut = null) {
    try {
      const v = JSON.parse(localStorage.getItem(cle));
      // valeur absente, abîmée ou d'une ancienne version : une liste reste une liste, un objet reste un objet
      const genre = q => (Array.isArray(q) ? 'liste' : typeof q);
      return v === null || (defaut !== null && genre(v) !== genre(defaut)) ? defaut : v;
    } catch {
      return defaut;
    }
  },
  ecris(cle, valeur) {
    try {
      valeur === null ? localStorage.removeItem(cle) : localStorage.setItem(cle, JSON.stringify(valeur));
    } catch {
      /* mémoire pleine ou refusée : le jeu continue */
    }
  },
};

/** Texte écrit seulement quand il change (on évite de refaire la mise en page à chaque image). */
export const ecris = (e, t) => {
  if (e.__t !== t) {
    e.__t = t;
    e.textContent = t;
  }
};
export const classe = (e, nom, oui) => {
  if (e['__' + nom] !== oui) {
    e['__' + nom] = oui;
    e.classList.toggle(nom, oui);
  }
};

/** « 850 m », « 3,4 km », « 42 km ». */
export function distance(m) {
  if (!(m >= 0)) return '';
  if (m < 1000) return Math.max(10, Math.round(m / 10) * 10) + ' m';
  return m < 10000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m / 1000) + ' km';
}

const PETITS = /(^|[\s'’-])(de|du|des|la|le|les|d|l|et|aux|au|en|sur|sous)(?=[\s'’-]|$)/gi;
/** « RUE DU STADE » devient « Rue du Stade » ; un nom déjà bien écrit n'est pas touché. */
export function nomPropre(s) {
  if (!s) return '';
  if (s !== s.toUpperCase()) return s[0].toUpperCase() + s.slice(1);
  const t = s
    .toLowerCase()
    .replace(/(^|[\s'’-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    .replace(PETITS, m => m.toLowerCase());
  return t[0].toUpperCase() + t.slice(1);
}

/** Minuscules sans accents, pour chercher « ceret » et trouver « Céret ». */
export const cleRecherche = s =>
  (s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export const mouvementDoux = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
export const attends = ms => new Promise(r => setTimeout(r, ms));
