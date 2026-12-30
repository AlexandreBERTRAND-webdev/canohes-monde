// Étape 4 : la population, évacuation ou mise à l'abri (lot 7). Pour l'instant : ce que l'on sait des habitants du lieu.
import { L } from '../lieu.js';
import { $, note, consigne } from './commun.js';
import { nombre } from './textes.js';
export const etape = {
  id: 'population', nom: 'Population', cle: () => L.commune?.i || '',
  contenu: () => [
    $('h2', {}, 'Population'), note('Étape facultative.'),
    L.commune && consigne(`${L.commune.n} : ${nombre(L.commune.h || 0)} habitants permanents (INSEE). Les vacanciers et les salariés ne sont pas comptés.`),
    note('L’évacuation et la mise à l’abri ne sont pas encore calculées.'),
  ],
};
