// Commandes : version de départ (clavier). Domaine Véhicules.
const K = { ArrowUp: 'h', KeyW: 'h', KeyZ: 'h', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'g', KeyA: 'g', KeyQ: 'g', ArrowRight: 'd', KeyD: 'd', Space: 'f' }, t = new Set();
export function init(J) { addEventListener('keydown', e => { const k = K[e.code]; if (k) { t.add(k); e.preventDefault(); } }); addEventListener('keyup', e => t.delete(K[e.code])); addEventListener('blur', () => t.clear()); }
export function maj(J) { const e = J.entrees; e.gaz = t.has('h') ? 1 : 0; e.frein = t.has('b') || t.has('f') ? 1 : 0; e.dir = (t.has('g') ? 1 : 0) - (t.has('d') ? 1 : 0); }
