# Sources du lot « secours, accueil, routes »

Copies faites le 30/12/2026 par `sources.py`. Le détail (adresse exacte, date des données, empreinte) est dans `sources/sources.json`.

| Donnée | Source | Date | Licence | Où est la copie |
|---|---|---|---|---|
| Liste des 41 centres | SDIS 66, carte des centres | 30/12/2026 | non précisée, à demander au SDIS | `sources/sdis66_centres.json` |
| Bâtiment des centres, contours des campings | IGN, BD TOPO | copie du 30/12/2026 | Licence Ouverte 2.0 | `sources/bdtopo_campings_casernes.geojson.gz` |
| Gymnases et salles | Ministère des Sports, Data ES | voir `sources.json` | Licence Ouverte 2.0 | `sources/data_es_66.json` |
| Campings et emplacements par commune | Insee, capacité 2026 | 01/01/2026 | Licence Ouverte 2.0 | `sources/insee_campings_66.json` |
| Tronçons de route du 66 et à 15 km autour | IGN, BD TOPO | données communes du jeu | Licence Ouverte 2.0 | artefact `communs` des calculs « Blocs » |
| Routes d'Espagne et d'Andorre | OpenStreetMap, extraits Geofabrik | jour du calcul | ODbL, © contributeurs OpenStreetMap | dans `donnees/routes.bin` |
| Habitants | Insee, Filosofi 2021, déjà dans les carreaux | 2021 | Licence Ouverte 2.0 | `donnees/*_*.bin` |
| Cartes d'inondation de l'État | Géorisques, territoires à risque important | 2020 | Licence Ouverte 2.0 | trop lourd pour le dépôt : artefact `blocs-343_3086` du calcul 52709653492 (87 Mo, gardé jusqu’au 29/01/2027) |

Géorisques est fermé du 31/12/2026 au 03/01/2027. Ce lot ne s'en sert pas ; la copie sert aux carreaux (`officiel.py`) et au lot de l'eau.

## Ce qui est écarté avant l'écriture
- Fiches du SDIS : tout sauf le nom du centre et sa position. Le centre d'appels et la direction ne sont pas gardés.
- Data ES : propriétaire réduit à sa catégorie, commentaires libres non lus. Le gymnase du centre pénitentiaire est retiré des lieux d'accueil.
- BD TOPO : pas de nom pour les casernes, certaines portent celui d'une personne.
- Les salles, collèges et campings gardent leur nom public, même quand c'est celui d'une personnalité (« Collège Jean Moulin ») : sans lui, la mairie ne reconnaît pas le lieu.

## Campings dont l'IGN ne donne que la position
Quelques campings en service sont dessinés dans la BD TOPO par un carré de 5 m de côté, posé sur leur position. Sous 200 m², `accueil.json` écrit donc `position_seule: 1`, sans `contour` ni `m2`. Leurs emplacements sont estimés en les comptant comme un camping moyen de leur commune ; seul camping de sa commune, il en garde le total. Lots 6 et 7 : prendre une distance autour du point pour dire si le camping est touché, son terrain réel n'est pas connu.
