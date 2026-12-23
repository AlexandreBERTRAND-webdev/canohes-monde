// Charge le vrai noyau/monde.js du jeu dans Node, sans rendu, à partir de blocs sur disque. Sert aux essais de conduite.
// Usage : const { J, va } = await ouvreMonde(['dossier de blocs', ...]) ; await va(x, y) charge les blocs autour d'un point.
import { readFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const JEU = join(dirname(dirname(fileURLToPath(import.meta.url))), 'jeu/src');

export async function ouvreMonde(dossiers, options = {}) {
  const blocs = {},
    bases = dossiers.map((d, k) => 'b' + k + '/');
  dossiers.forEach((d, k) => {
    for (const c of readdirSync(d)) if (/^\d+_\d+$/.test(c) && existsSync(join(d, c, 'd.bin'))) blocs[c] = k;
  });
  globalThis.location = { href: 'http://jeu.local/', search: '' };
  globalThis.fetch = async u => {
    const p = String(u).replace('http://jeu.local/', '');
    if (p === 'blocs.json') return new Response(JSON.stringify({ bases, blocs }));
    const m = p.match(/^b(\d+)\/(.*)$/);
    try {
      return new Response(await readFile(join(dossiers[+m[1]], m[2])));
    } catch {
      return new Response('', { status: 404 });
    }
  };
  // le travailleur tourne dans le même fil : on relie sa sortie aux faux Worker
  const faux = [];
  globalThis.self = { postMessage: d => faux.forEach(w => w.onmessage({ data: d })) };
  globalThis.__TRAVAILLEUR__ = '';
  await import(pathToFileURL(join(JEU, 'noyau/travailleur.js')).href);
  globalThis.Worker = class {
    constructor() {
      faux.push(this);
    }
    postMessage(d) {
      if (faux.length > 1) faux.length = 1;
      self.onmessage({ data: d });
    }
  };
  const { bus } = await import(pathToFileURL(join(JEU, 'noyau/bus.js')).href),
    monde = await import(pathToFileURL(join(JEU, 'noyau/monde.js')).href),
    THREE = await import(pathToFileURL(join(JEU, '../node_modules/three/build/three.module.js')).href);
  globalThis.HTMLImageElement ??= class {}; // pas de page : aucune image à décoder
  const J = {
    bus: bus(),
    renderer: new Proxy({ info: { programs: [] }, compileAsync: async () => {} }, { get: (o, k) => o[k] ?? (() => undefined) }), // carte graphique muette : l'envoi des blocs s'y fait dans le vide
    scene: new THREE.Scene(),
    charge: true,
    options: { vmax: 90, aide: true },
    auto: { actif: false },
    entrees: { gaz: 0, frein: 0, dir: 0, monte: 0, main: 0, klaxon: 0 },
    qualite: { niveau: 1, tactile: false, ombres: false, rayon: options.rayon ?? 900, rayonLeger: options.rayonLeger ?? 0 },
    joueur: { mode: 'voiture', x: 0, y: 0, z: 0, cap: 0, v: 0 },
  };
  await monde.init(J);
  // charge ce qui manque autour du joueur, en laissant tourner les promesses
  const attend = async () => {
    for (let k = 0; k < 400; k++) {
      J.monde.planifie();
      J.monde.maj(0.016, performance.now() + k * 300);
      await new Promise(r => setTimeout(r, 2));
      if (J.monde.pret(J.joueur.x, J.joueur.y) && J.monde.enAttente() === 0) return true;
    }
    return false;
  };
  const va = async (x, y) => {
    J.joueur.x = x;
    J.joueur.y = y;
    return attend();
  };
  return { J, va, attend, blocs: Object.keys(blocs) };
}
