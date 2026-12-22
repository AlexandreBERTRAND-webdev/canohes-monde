// Silhouettes des panneaux triangulaires : node outils/pictos.mjs <dossier des SVG> <image png>
// Entrée : dessins du domaine public (Wikimedia Commons, série « France road sign XA… »). Sortie : une ligne de cases 192 x 170, silhouettes noires sur fond transparent ;
// l'ordre des cases est affiché et recopié dans src/objets/signes.js (PICTOS).
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const [dossier, sortie] = process.argv.slice(2), noms = readdirSync(dossier).filter(f => /^XA.*\.svg$/.test(f)).sort();
const b = await chromium.launch(), p = await b.newPage();
const svg = noms.map(n => 'data:image/svg+xml;base64,' + readFileSync(join(dossier, n)).toString('base64'));
const res = await p.evaluate(async svg => {
  const L = 192, H = 170, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  c.width = L * 5; c.height = H * Math.ceil(svg.length / 5);
  for (let i = 0; i < svg.length; i++) {
    const im = new Image(); im.src = svg[i]; await im.decode();
    const x = L * (i % 5), y = H * Math.floor(i / 5);
    g.fillStyle = '#000'; g.fillRect(x, y, L, H); g.drawImage(im, x, y, L, H);
  }
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
  for (let k = 0; k < a.length; k += 4) {                          // silhouette = gris clair ; le triangle rouge et le fond noir disparaissent
    const v = Math.min(a[k + 1], a[k + 2]);
    a[k + 3] = Math.max(0, Math.min(255, (v - 70) * 2.2)); a[k] = a[k + 1] = a[k + 2] = 0;
  }
  g.putImageData(d, 0, 0);
  return c.toDataURL('image/png');
}, svg);
writeFileSync(sortie, Buffer.from(res.split(',')[1], 'base64'));
console.log(noms.map(n => n.replace(/^X|\.svg$/g, '')).join(' '));
await b.close();
