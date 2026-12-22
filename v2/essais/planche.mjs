// Planche de contrôle des dessins de l'interface : node v2/essais/planche.mjs <image.png> [scenes|icones]
import { createRequire } from 'node:module';
import { DESSINS } from '../jeu/src/interface/dessins.js';
import { NOMS_SCENES, vignette, imageChoix, imageVehicule } from '../jeu/src/interface/vignettes.js';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/home/alex/projets/customs-toolbox-transport/node_modules/playwright');
const [sortie, quoi = 'scenes', deb = 0, nb = 99] = process.argv.slice(2);
const cases =
  quoi === 'icones'
    ? Object.entries(DESSINS).map(([n, s]) => `<figure class="i">${s}<figcaption>${n}</figcaption></figure>`)
    : [
        ...['conduis', 'tortue', 'lievre', 'vole'].map(n => [n, imageChoix(n)]),
        ['voiture', imageVehicule('voiture')],
        ['avion', imageVehicule('avion')],
        ...NOMS_SCENES.map(n => [n, vignette(n)]),
      ]
        .slice(+deb, +deb + +nb)
        .map(([n, s]) => `<figure>${s}<figcaption>${n}</figcaption></figure>`);
const html = `<style>body{margin:10px;display:flex;flex-wrap:wrap;gap:10px;background:#dfe7ee;font:13px sans-serif}figure{margin:0;width:230px}figure svg{width:230px;height:150px;border-radius:14px;display:block}.i{width:96px;text-align:center}.i svg{width:80px;height:80px;background:#fff;border-radius:50%;padding:12px;box-sizing:border-box}</style>${cases.join('')}`;
const b = await chromium.launch({ args: ['--disable-gpu', '--disable-dev-shm-usage'] }),
  p = await b.newPage({ viewport: { width: 1230, height: 800 } });
await p.setContent(html);
await p.screenshot({ path: sortie, fullPage: true });
await b.close();
