import { readFileSync } from 'node:fs';
import { creeCarte } from '../src/calcul/grille.js';
export const DOS = process.env.RISQUES || new URL('../../essais/tmp/risques66', import.meta.url).pathname;
export const index = JSON.parse(readFileSync(DOS + '/index.json', 'utf8'));
export const carte = creeCarte(index, async n => readFileSync(`${DOS}/${n}.bin`));
