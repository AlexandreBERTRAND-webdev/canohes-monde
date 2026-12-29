// Hauteur de la surface de l'eau à un endroit, ou null à sec. Le relief passe sous l'eau : sans cela, la caméra et les éclaboussures seraient noyées.
// La hauteur est lue dans la couche « eau » dessinée (sommets rangés une fois par cases de 40 m) ; en mer, zéro.
const CASE = 40;
const tables = new WeakMap(); // groupe du bloc → morceaux d'eau, chacun avec ses limites et, dès qu'on s'en approche, ses sommets rangés par cases
const cle = (i, j) => i * 4096 + j;

function table(b) {
  let L = tables.get(b.groupe);
  if (L) return L;
  tables.set(b.groupe, (L = []));
  b.groupe.traverse?.(o => {
    if (!o.isMesh || o.name !== 'eau') return;
    const g = o.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const { min, max } = g.boundingBox,
      { position: p, scale: e } = o;
    L.push({ o, x0: p.x + min.x * e.x, x1: p.x + max.x * e.x, y0: -(p.z + max.z * e.z), y1: -(p.z + min.z * e.z), cases: null });
  });
  return L;
}
/** Range les sommets d'un morceau. Un morceau à la fois, quand on passe dessus : tout le bloc d'un coup figeait l'image 20 ms au-dessus des rivières. */
function range(T) {
  if (T.cases) return T.cases;
  const { o } = T,
    { position: q, scale: e } = o,
    p = o.geometry.attributes.position,
    brut = p.array && !p.isInterleavedBufferAttribute && !p.normalized ? p.array : null,
    pas = p.itemSize,
    t = (T.cases = new Map());
  for (let i = 0; i < p.count; i++) {
    const x = q.x + (brut ? brut[i * pas] : p.getX(i)) * e.x,
      z = q.y + (brut ? brut[i * pas + 1] : p.getY(i)) * e.y,
      y = -(q.z + (brut ? brut[i * pas + 2] : p.getZ(i)) * e.z),
      k = cle(Math.floor(x / CASE), Math.floor(y / CASE)),
      c = t.get(k);
    c ? c.push(z, x, y) : t.set(k, [z, x, y]);
  }
  return t;
}

/** Sommet d'eau le plus proche, dans la case ou ses voisines. */
function plusProche(b, x, y) {
  const lx = x - b.x0,
    ly = y - b.y0,
    m = 4 * CASE,
    pres = table(b).filter(T => lx > T.x0 - m && lx < T.x1 + m && ly > T.y0 - m && ly < T.y1 + m),
    ci = Math.floor(lx / CASE),
    cj = Math.floor(ly / CASE);
  let d0 = 1e9,
    z = null;
  for (let r = 0; r <= 3 && z === null; r++)
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const k = cle(ci + i, cj + j);
        for (const T of pres) {
          const q = range(T).get(k);
          for (let k = 0; q && k < q.length; k += 3) {
            const d = Math.hypot(q[k + 1] - lx, q[k + 2] - ly);
            if (d < d0) {
              d0 = d;
              z = q[k];
            }
          }
        }
      }
  return z;
}

const EAU = 13,
  SABLE = 8,
  BETON = 18,
  COTE = 695000; // à l'est de cette abscisse, un fond de sable sous zéro est celui de la mer

/** Est-on sur l'eau ? Les données marquent les étangs et les rivières, mais la mer n'y est que du sable sous le niveau zéro. Au pied d'un quai, elle a le béton du quai
 *  (generateur/quais.py le peint 60 cm trop loin, pour que rien ne pousse au bord) : une voiture tombée le long du mur n'était pas dans l'eau, et rien ne la ramenait. */
export function estEau(monde, x, y) {
  if (monde.crue?.(x, y) > monde.solEn(x, y) + 0.1) return true; // eau d'une simulation (Risques 66) ; le jeu n'en a pas
  if (!monde.blocEn(x, y)) return x > 700000 && monde.solEn(x, y) < 0.3;
  const n = monde.natureEn(x, y);
  return n === EAU || ((n === SABLE || n === BETON) && x > COTE && monde.solEn(x, y) < -0.3);
}

export function niveauEau(monde, x, y) {
  const crue = monde.crue?.(x, y);
  if (crue > monde.solEn(x, y) + 0.1) return crue;
  const b = monde.blocEn(x, y);
  if (!estEau(monde, x, y)) return null;
  if (!b || monde.natureEn(x, y) === SABLE) return 0;
  if (!b.pret) return null;
  const sol = monde.solEn(x, y),
    z = plusProche(b, x, y);
  if (z !== null && z > sol - 0.5) return z;
  return x > 695000 && sol < 0.5 ? 0 : sol + 0.6; // au large les triangles sont immenses : la mer est à zéro
}
