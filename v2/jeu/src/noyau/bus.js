// Événements entre modules : J.bus.emet(nom, donnees), J.bus.ecoute(nom, fn).
export const bus = () => { const t = new Map(); return { ecoute: (n, f) => { if (!t.has(n)) t.set(n, new Set()); t.get(n).add(f); return () => t.get(n).delete(f); }, emet: (n, d) => { for (const f of t.get(n) || []) try { f(d); } catch (e) { console.error('événement', n, e); } } }; };
