// Rectangle du calcul, le même dans l'outil et dans la préparation des résultats (prepare/pretes.mjs). Aucune dépendance au navigateur.
export const COTE = ['66017', '66021', '66037', '66168', '66171', '66180', '66182', '66212', '66008', '66016', '66048', '66053', '66148', '66002', '66172', '66189', '66065'];
/** La commune touche-t-elle la mer ? c : { i, x }. */
export const auBord = c => c.x > 693500 && COTE.includes(c.i);

/**
 * La commune et ses abords, borné pour rester rapide. risque ; commune : { boites, x, y (mairie) } ; lieu : l'endroit regardé ; point et valeurs : ceux du risque.
 * Une commune plus grande que le cadre : on garde le cadre centré, sinon celui de la mairie, tant que le lieu regardé est dedans (leur résultat est déjà calculé) ; sinon le cadre se cale sur le lieu.
 */
export function cadre(risque, commune, { lieu, point, valeurs } = {}) {
  const r = risque, B = commune.boites, x0 = Math.min(...B.map(b => b[0])), x1 = Math.max(...B.map(b => b[2])), y0 = Math.min(...B.map(b => b[1])), y1 = Math.max(...B.map(b => b[3]));
  let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, m = { crue: 2500, submersion: 1500, tsunami: 1500, incendie: 0, seisme: 1000, route: 5000 }[r], w = Math.max(9000, x1 - x0 + 2 * m), h = Math.max(9000, y1 - y0 + 2 * m);
  if (r === 'incendie') { const V = valeurs, a = ((+V.vient + 180) * Math.PI) / 180; w = h = Math.max(12000, Math.min(30000, 7000 + V.duree * V.vent * 70)); cx = point[0] + Math.sin(a) * w * 0.25; cy = point[1] + Math.cos(a) * h * 0.25; }
  if (r === 'tsunami') { const e = 714000, g = Math.min(x0 - 1000, e - 14000); w = e - g; cx = (e + g) / 2; h = Math.min(h, 15000); }
  if (r === 'crue') {
    w = Math.min(w, 20000); h = Math.min(h, 16000);
    const borne = (v, a, b) => Math.min(Math.max(a, b), Math.max(Math.min(a, b), v)), cale = (c, p) => ({ x: borne(c.x, p.x - w / 2 + 2500, p.x + w / 2 - 2500), y: borne(c.y, p.y - h / 2 + 2500, p.y + h / 2 - 2500) }),
      milieu = { x: cx, y: cy }, mairie = cale(milieu, commune), p = lieu || milieu, tient = c => { const q = cale(c, p); return q.x === c.x && q.y === c.y; };
    ({ x: cx, y: cy } = tient(milieu) ? milieu : tient(mairie) ? mairie : cale(milieu, p));
  }
  if (r === 'route') { cx = point[0]; cy = point[1]; w = h = 24000; }
  return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2].map(v => Math.round(v / 50) * 50);
}
