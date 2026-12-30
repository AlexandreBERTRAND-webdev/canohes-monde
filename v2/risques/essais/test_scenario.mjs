// Le format du scénario : aller et retour par fichier et par lien, refus de ce qui est abîmé, heures, différences. node v2/risques/essais/test_scenario.mjs
import * as sc from '../src/scenario.js';
let rate = 0; const verifie = (n, ok, d = '') => { console.log(ok ? 'ok  ' : 'RATÉ', n, d); if (!ok) rate++; };
const modele = { version: 1, lieu: { commune: '66214', selection: { type: 'quartier', nom: 'Les Mas', x: 660000, y: 6179000, poly: [659900, 6178900, 660100, 6178900, 660000, 6179100] } }, danger: { type: 'incendie', reglages: { vent: 40, vient: '320', secheresse: 'sec', jeu: 'principal', duree: 6, debrousse: false }, departs: [{ x: 660071, y: 6179012, t: 0 }] },
  evenements: [{ t: 3600, type: 'route', valeur: { x: 660500, y: 6178500 } }, { t: 7200, type: 'vent', valeur: { vent: 60, vient: '140' } }, { t: 7200, type: 'ordre', valeur: { action: 'evacuer', zone: 'Les Mas' } }], secours: { indisponibles: ['Elne'], miseEnRoute: 8 }, population: { zones: [], destinations: [{ nom: 'Gymnase', x: 661000, y: 6178000 }], saison: 'ete', part: 70, preparation: 45, mode: 'pied', marche: 2.4, hauteur: 8 }, heureDebut: '14:30', parent: null };
modele.parent = { ...structuredClone(modele), evenements: [] };
const memes = (a, b) => JSON.stringify(a) === JSON.stringify(b), refuse = async (n, f) => { try { await f(); verifie(n, false, 'accepté'); } catch (e) { verifie(n, /^Ce/.test(e.message), e.message); } };
const CLES = ['version', 'lieu', 'danger', 'evenements', 'secours', 'population', 'heureDebut', 'parent'];
verifie('le scénario a les champs du format, et eux seuls', memes(Object.keys(sc.S).sort(), [...CLES].sort()), Object.keys(sc.S).join(' '));
verifie('fichier : aller et retour identiques', memes(sc.duFichier(sc.enFichier(modele)), modele));
{ const t = await sc.enTexte(modele); verifie('lien : aller et retour identiques', memes(await sc.duTexte(t), modele), `${t.length} signes`); verifie('lien : signes permis dans une adresse', /^[\w-]+$/.test(t)); await refuse('lien coupé', () => sc.duTexte(t.slice(0, 60))); }
{ const m = { ...modele, secours: { indisponibles: ['Elne'], miseEnRoute: 8, point: { x: 660500, y: 6178500 }, appel: 1800, avion: { type: 'canadair', t: 3600 } } }; verifie('secours : point, appel et appareil gardés par fichier et par lien', memes(sc.duFichier(sc.enFichier(m)), m) && memes(await sc.duTexte(await sc.enTexte(m)), m)); await refuse('point des secours hors du département', () => sc.verifie({ ...m, secours: { ...m.secours, point: { x: 1, y: 2 } } })); }
await refuse('texte quelconque', () => sc.duFichier('bonjour'));
await refuse('autre objet', () => sc.duFichier('{"version":1}'));
await refuse('point hors du département', () => sc.verifie({ ...modele, danger: { ...modele.danger, departs: [{ x: 1, y: 2, t: 0 }] } }));
await refuse('changement qui n’existe pas', () => sc.verifie({ ...modele, evenements: [{ t: 0, type: 'constructor', valeur: {} }] }));
await refuse('version à venir', () => sc.verifie({ ...modele, version: 9 }));
{ const v = sc.verifie({ ...modele, danger: { ...modele.danger, reglages: { vent: 9999, vient: 'x' } }, secours: { miseEnRoute: -4 }, heureDebut: '99:99' }); verifie('hors bornes : ramené aux bornes', v.danger.reglages.vent === 90 && v.danger.reglages.vient === '320' && v.secours.miseEnRoute === 1 && v.heureDebut === '14:00'); }
verifie('chaque réglage a une valeur par défaut, une unité et des bornes', [...Object.values(sc.REGLAGES), ...Object.values(sc.TYPES).flatMap(T => T.champs)].every(c => c.v !== undefined && (c.type !== 'nombre' || (Number.isFinite(c.min) && c.max > c.min && c.unite !== undefined))));
verifie('horloge', sc.horloge('14:30', 7200) === '16 h 30' && sc.horloge('22:00', 3 * 3600) === '1 h 00, le lendemain' && sc.horloge('14:30', 12, true) === '14 h 30 min 12 s');
{ const d = sc.complete({ vents: [{ t: 0, vent: 40, vient: 320 }] }, modele); verifie('demande du feu', d.departs.length === 1 && d.vents.length === 2 && d.vents[1].t === 2 && sc.ventA(d, 7199)[1] === 320 && sc.ventA(d, 7200)[1] === 140, JSON.stringify(d)); }
{ const crue = { ...modele, danger: { type: 'crue', reglages: {}, departs: [] }, evenements: [] }, q = { periode: 100 }; verifie('crue sans changement : la demande des résultats calculés d’avance', memes(sc.complete(q, crue), q)); }
{ const L = sc.differences(modele.parent, modele, t => t / 3600 + ' h'); verifie('différences listées', L.length === 3 && L.every(l => l[1] === 'non'), JSON.stringify(L)); }
console.log(rate ? `RATÉ : ${rate}` : 'Tout est bon'); process.exit(rate ? 1 : 0);
