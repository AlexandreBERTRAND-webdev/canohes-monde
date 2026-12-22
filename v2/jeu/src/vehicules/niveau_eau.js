// Hauteur de la surface de l'eau à un endroit, ou null à sec. Le relief passe sous l'eau : sans cela, la caméra et les éclaboussures seraient noyées.
// La hauteur est lue dans la couche « eau » dessinée (sommets rangés une fois par cases de 40 m) ; en mer, zéro.
const CASE = 40;
const tables = new WeakMap(); // groupe du bloc → Map(case → [hauteur, x, y, ...])

function table(b) {
  let t = tables.get(b.groupe);
  if (t) return t;
  t = new Map();
  tables.set(b.groupe, t);
  b.groupe.traverse?.(o => {
    if (!o.isMesh || o.name !== 'eau') return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = o.position.x + p.getX(i) * o.scale.x,
        z = o.position.y + p.getY(i) * o.scale.y,
        y = -(o.position.z + p.getZ(i) * o.scale.z),
        k = Math.floor(x / CASE) + ',' + Math.floor(y / CASE),
        q = t.get(k);
      q ? q.push(z, x, y) : t.set(k, [z, x, y]);
    }
  });
  return t;
}

/** Sommet d'eau le plus proche, dans la case ou ses voisines. */
function plusProche(b, x, y) {
  const t = table(b),
    lx = x - b.x0,
    ly = y - b.y0,
    ci = Math.floor(lx / CASE),
    cj = Math.floor(ly / CASE);
  let d0 = 1e9,
    z = null;
  for (let r = 0; r <= 3 && z === null; r++)
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const q = t.get(ci + i + ',' + (cj + j));
        for (let k = 0; q && k < q.length; k += 3) {
          const d = Math.hypot(q[k + 1] - lx, q[k + 2] - ly);
          if (d < d0) {
            d0 = d;
            z = q[k];
          }
        }
      }
  return z;
}

const EAU = 13,
  SABLE = 8,
  COTE = 695000; // à l'est de cette abscisse, un fond de sable sous zéro est celui de la mer

/** Est-on sur l'eau ? Les données marquent les étangs et les rivières, mais la mer n'y est que du sable sous le niveau zéro. */
export function estEau(monde, x, y) {
  if (!monde.blocEn(x, y)) return x > 700000 && monde.solEn(x, y) < 0.3;
  const n = monde.natureEn(x, y);
  return n === EAU || (n === SABLE && x > COTE && monde.solEn(x, y) < -0.3);
}

export function niveauEau(monde, x, y) {
  const b = monde.blocEn(x, y);
  if (!estEau(monde, x, y)) return null;
  if (!b || monde.natureEn(x, y) === SABLE) return 0;
  if (!b.pret) return null;
  const sol = monde.solEn(x, y),
    z = plusProche(b, x, y);
  if (z !== null && z > sol - 0.5) return z;
  return x > 695000 && sol < 0.5 ? 0 : sol + 0.6; // au large les triangles sont immenses : la mer est à zéro
}
