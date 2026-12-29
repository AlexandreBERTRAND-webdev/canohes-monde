# Coût des dommages : inondation, séisme, feu, et données économiques par commune (Pyrénées-Orientales)

Étude du 29/12/2026, relue le même jour par un contradicteur : les changements portent la mention « corrigé au contrôle » ou « ajouté au contrôle ». Les accès marqués d'un code HTTP ont été interrogés ce jour-là depuis le serveur, sans compte. « Notre calcul » : chiffre produit ici à partir des données citées, à refaire avant toute publication. « Non vérifié » : source pas ouverte. Le quota de recherche web était épuisé au début du travail. Les sources ont donc été atteintes par leur adresse directe, par le catalogue data.gouv.fr et par l'index bibliographique Crossref ; un travail récent a pu échapper à l'étude.

## 1. Verdict de faisabilité

| Aléa | Verdict |
|---|---|
| Inondation de plaine | **Faisable et crédible, en fourchette et par quartier ou commune.** L'État publie ses propres fonctions de dommages, en tableurs ouverts : logements, 576 codes d'activité, cultures, bâtiments publics, stations d'épuration. Elles servent déjà à instruire les projets subventionnés |
| Submersion marine | **Faisable** pour les logements, les entreprises et les bâtiments publics (tables « eau salée » à part). Rien pour les cultures |
| Crue torrentielle (hautes vallées de la Têt, du Tech, de l'Agly) | **Non crédible en euros aujourd'hui.** Le guide de 2018 dit qu'aucune fonction ne convient. Une note INRAE d'avril 2025 propose une adaptation ; le serveur HAL n'a pas répondu, elle n'est pas lue |
| Séisme | **Partiel.** Compter les logements touchés, oui (note `seisme-bati`). Les convertir en euros par commune, non : aucune table française de coût par degré de dommage n'a été trouvée |
| Feu de forêt | **Non crédible en euros.** Un rapport du Sénat relève en 2022 l'absence de chiffrage officiel complet du coût des incendies. Compter les surfaces et les bâtiments exposés |

**Bâtiment par bâtiment : à proscrire, pour les cinq aléas.** Les fonctions sont des moyennes nationales, et les dossiers d'assurance montrent une dispersion très forte à hauteur d'eau égale (§ 4).

Trois faits à retenir avant de coder :

1. Sur un essai complet (commune de la plaine, § 4.1), le même calcul officiel donne de 10 à 69 M€ selon trois hypothèses que l'on ne connaît pas à l'échelle d'une commune : hauteur du plancher, position dans la classe de hauteur d'eau, durée. Un chiffre seul serait trompeur.
2. Les courbes européennes du JRC ont surestimé les dommages de 143 à 417 % sur trois crues italiennes. Elles ne doivent pas remplacer les tables françaises.
3. Les coûts assurés par commune existent (ONRN), mais leur serveur coupe la connexion depuis notre machine. Aucune valeur n'a été lue. C'est le meilleur contrôle possible et il reste à faire.

## 2. Données

### 2.1 Fonctions de dommages et outils

Page d'entrée : [évaluation économique des projets de gestion des risques naturels](https://www.ecologie.gouv.fr/politiques-publiques/levaluation-economique-projets-gestion-risques-naturels) (200). Le site porte la mention « sauf mention contraire, tous les contenus de ce site sont sous licence etalab-2.0 ». Racine des fichiers ci-dessous : `https://www.ecologie.gouv.fr/sites/default/files/documents/`

| Nom | Producteur | Accès exact | Format | Résolution | Couverture 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|
| **Logements, eau douce** | CGDD, groupe d'experts AMC (CEPRI) | `AMC%20-%20Fonctions%20de%20dommages%20fluvial%20logements.xls` | XLS, 30 Ko | par 10 cm d'eau, 2 durées, 3 types de logement, sous-sols | moyenne nationale, € 2016 | Licence Ouverte 2.0 | 200 ; lu en entier |
| **Logements, eau de mer** | idem | `AMC%20-%20Fonctions%20de%20dommages%20submersions%20marines%20logement.xls` | XLS, 30 Ko | idem | idem | idem | 200 ; lu |
| **Entreprises, eau douce et mer** | idem (Irstea, devenu INRAE) | `AMC%20-%20Fonctions%20de%20dommages%20fluvial%20submersions%20entreprises.zip` | ZIP de 1,6 Mo, un XLSX | 576 codes NAF ; bâti en €/m², équipements et stocks en €/employé | nationale, € 2016 | idem | 200 ; lu avec sa notice |
| **Cultures** | idem (Irstea) | `AMC%20-%20Fonctions%20de%20dommages%20fluvial%20agriculture.xls` | XLS, 441 Ko | 14 cultures, 3 vitesses, 4 durées, 4 saisons, en €/ha | nationale, € 2016 | idem | 200 ; 1 248 lignes lues |
| **Bâtiments publics** | idem | `AMC%20-%20Fonctions%20de%20dommages%20fluvial%20%C3%A9tablissements%20publics.xls` ; version mer : `AMC%20-%20Fonctions%20de%20dommages%20submersions%20marines%20%C3%A9tablissements%20publics.xls` | XLS | 7 types, en €/m² | nationale, € 2016 | idem | 200 pour les deux ; lus |
| **Stations d'épuration** | idem | `AMC%20-%20Fonctions%20de%20dommages%20fluvial%20stations%20de%20traitement%20des%20us%C3%A9es.xlsx` | XLSX, 35 Ko | €/équivalent-habitant, 6 tailles | nationale, 09/2024 | idem | 200 ; lu |
| **Correspondance NAF et fonction** | idem | `AMC%20-%20Tableau%20de%20correspondance%20%20fonctions%20de%20dommages%20entreprises%20et%20%C3%A9tablissements%20publics%20.xls` | XLS, 128 Ko | code NAF | 2018 | idem | 200 ; lu |
| **Guide AMC 2018 et annexes** | CGDD | [guide](https://www.ecologie.gouv.fr/sites/default/files/documents/Analyse%20multicrit%C3%A8re%20des%20projets%20de%20pr%C3%A9vention%20des%20inondations%20-%20le%20guide%20m%C3%A9thodologique_V2.pdf), [annexes](https://www.ecologie.gouv.fr/sites/default/files/publications/Th%C3%A9ma%20-%20Analyse%20multicrit%C3%A8re%20des%20projets%20de%20pr%C3%A9vention%20des%20inondations%20-%20Annexes.pdf) | PDF, 168 et 90 p. | - | nationale | idem | 200 ; sections dommages lues |
| **Mises à jour** : [note du 30/09/2025](https://www.ecologie.gouv.fr/sites/default/files/documents/Note%20de%20mise%20%C3%A0%20jour%20du%20guide%20PAPI%202018.pdf), [taux d'actualisation](https://www.ecologie.gouv.fr/sites/default/files/documents/Note_taux_actualisation_VF.pdf) | CGDD, INRAE, Cerema | liens ci-contre | PDF | - | 2025 | idem | 200 ; lues |
| **floodam** (bibliothèques R qui construisent les fonctions) | INRAE | [floodam.org](https://www.floodam.org), archives `library/floodam.building_1.9.8.0.tar.gz` et `library/floodam.agri_1.1.0.0.tar.gz` | R | bâtiment, parcelle, camping | France | GPL-3 pour `building` et `data` | 200 ; archives présentes, non installées |
| **Courbes JRC** (Huizinga et al., 2017) | Commission européenne | `https://publications.jrc.ec.europa.eu/repository/handle/JRC105688` | PDF, XLSX | par continent | mondiale | non vérifiée | **redirigé vers « Temporary unavailability of services »**. Valeurs Europe lues dans le code de [CLIMADA](https://raw.githubusercontent.com/CLIMADA-project/climada_petals/main/climada_petals/entity/impact_funcs/river_flood.py) (200) |

### 2.2 Sinistres, arrêtés, prix, indices

| Nom | Producteur | Accès exact | Format | Résolution | Couverture 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|
| **Sinistralité ONRN** : coût moyen, coût cumulé, fréquence, ratio sinistres sur primes, coût par habitant ; inondation, sécheresse, mouvement de terrain, séisme | CCR, assureurs, État | [page ONRN](https://www.georisques.gouv.fr/observatoire-national-des-risques-naturels) ; fichiers `https://files.georisques.fr/onrn/2025/ONRN_CoutMoyen_INON_9521.xlsx`, `ONRN_CoutCumu_INON_9521.xlsx`, `ONRN_Frequence_INON_9521.xlsx`, `ONRN_SsurP_INON_9521.xlsx`, `ONRN_CoutCumu_INON_Hab_9521.xlsx` | XLSX, fiche PDF | commune | 1995-2021, mise à jour de mars 2025 | voir `usages-etat-secours-assurance` ; non relue ici | page 200, définitions lues. **Fichiers : connexion coupée** sur 18 adresses, et de même avec un second outil. Valeurs du 66 non lues |
| **Arrêtés CatNat (GASPAR)** | Ministère, Géorisques | `https://www.georisques.gouv.fr/api/v1/gaspar/catnat?code_insee=66038&page_size=100` (une commune par appel, corrigé au contrôle) | JSON | commune, événement | 226 communes, 1982 à janvier 2026 | Licence Ouverte ([fiche](https://www.data.gouv.fr/datasets/base-nationale-de-gestion-assistee-des-procedures-administratives-relatives-aux-risques-gaspar)) | 200 ; 226 appels, 2 520 lignes uniques. Corrigé au contrôle : à 10 codes par appel, on reçoit aussi 2 520 lignes, mais 2 492 seulement sont différentes. Site fermé du 31/12 au 03/01 |
| **Bilan CatNat 1982-2025** | CCR | [rapport, juin 2026](https://www.ccr.fr/wp-content/uploads/2026/06/20260622-rapport_Bilan_Cat_Nat_BD.pdf) | PDF, 10 Mo | national | aucun chiffre propre au 66 trouvé | **reproduction et réutilisation interdites sans accord écrit** ([mentions légales](https://www.ccr.fr/wp-content/uploads/2026/03/Mentions-Legales-site-CCR-02_02_2026-1.pdf)) | 200 ; lu par mots clés |
| **Carte publique CCR** (coût des sinistres par commune) | CCR | [page](https://www.ccr.fr/portail-catastrophes-naturelles/visualiser/) | carte web | commune | - | idem | page 200 ; données non extraites, à cause de la licence |
| **Prix de vente, DVF géolocalisées** | DGFiP, data.gouv.fr | `https://files.data.gouv.fr/geo-dvf/latest/csv/2025/departements/66.csv.gz` ; par commune `.../2025/communes/66/66038.csv` | CSV | mutation, parcelle | 2021 à 2025 ; 15 377 mutations en 2025 | Licence Ouverte 2.0, **avec deux conditions** (§ 3.8) | 200 ; années 2024 et 2025 lues |
| **Indice du coût de la construction** | INSEE | `https://bdm.insee.fr/series/sdmx/data/SERIES_BDM/000008630` | XML | France, trimestre | T3 2026 : 2 113 | non relue | 200, sans clé |
| **Prix à la consommation** | INSEE | base 2015, arrêtée : `.../SERIES_BDM/001759970` ; base 2025 : `.../SERIES_BDM/011814633` | XML | France, mois | novembre 2026 : 102,62 | non relue | 200. **La série recommandée par la notice (001643154) est arrêtée depuis 2020** |
| **Fichiers fonciers « prêts à l'emploi »** | Cerema | [page](https://www.cerema.fr/fr/actualites/cerema-ameliore-son-fichier-analyse-cout-benefice-projets) | base | logement, étage, sous-sol | France | accès sur demande | page 200 ; données non demandées |

Les enjeux à croiser (BD TOPO, Sirene, parcelles agricoles, population) sont décrits dans `population-enjeux`. Les hauteurs d'eau officielles sont dans `inondation-officiel`.

### 2.3 Ce que disent les données du 66 (notre calcul)

- Inondation : 1 641 des 2 520 lignes CatNat du département (1 640 inondations et coulées de boue, 1 remontée de nappe ; corrigé au contrôle, 1 642 avant). Les 226 communes en ont au moins une, la médiane est de 7. Perpignan en compte 17, Canohès 9.
- Événements les plus étendus, par mois de début : janvier 2009 et novembre 1982 (les 226 communes ; corrigé au contrôle, 224 et 220 avant, à cause de la pagination), janvier 1992 (222), septembre 1992 (186), novembre 2014 (140), novembre 1999 (100), janvier 2020 (97).
- Aucune ligne ne porte sur un feu de forêt. GASPAR et l'ONRN ne diront donc rien du coût d'un incendie.
- Prix médians des maisons, ventes de 2024 et 2025 portant sur une seule maison, dépendances admises (corrigé au contrôle : la note disait « un seul local bâti » ; cette définition stricte donnerait 7 872 ventes et 2 337 €/m²) : 2 524 €/m² pour le département (10 304 ventes, moitié centrale de 1 812 à 3 250), 2 752 à Canohès (156 ventes), 2 166 à Perpignan, 4 085 à Saint-Cyprien, 1 542 à Prats-de-Mollo (19 ventes).
- Seules 84 communes ont au moins 30 ventes de maisons sur ces deux ans ; 94 en ont moins de 10 ou aucune. Afficher un prix médian y serait fragile.

## 3. Méthode et formules

### 3.1 Principe

Pour chaque bâtiment ou parcelle : `hauteur utile = hauteur d'eau au sol − hauteur du premier plancher`, puis lecture de la table à cette hauteur. On additionne ensuite par quartier ou par commune.

Le guide de 2018 demande cette correction de plancher. Il compte environ 16 cm par marche. La BD TOPO et la BDNB ne donnent pas la hauteur du plancher : c'est l'inconnue principale.

### 3.2 Logements, eau douce, en € 2016 par m² (bâti + mobilier)

| Hauteur au-dessus du plancher | Plain-pied, moins de 48 h | Plain-pied, plus de 48 h | Avec étage, moins de 48 h | Avec étage, plus de 48 h | Collectif, moins de 48 h | Collectif, plus de 48 h |
|---|---|---|---|---|---|---|
| 0,5 m | 91 + 103 = 194 | 122 + 128 = 250 | 55 + 87 = 142 | 96 + 112 = 208 | 74 + 86 = 160 | 110 + 109 = 219 |
| 1 m | 109 + 174 = 283 | 145 + 181 = 326 | 70 + 155 = 225 | 108 + 161 = 269 | 96 + 150 = 246 | 126 + 155 = 281 |
| 2 m | 163 + 194 = 357 | 201 + 195 = 396 | 169 + 174 = 343 | 248 + 174 = 422 | 149 + 166 = 315 | 180 + 166 = 346 |
| 3 m | 246 + 194 = 440 | 307 + 195 = 502 | 273 + 186 = 459 | 362 + 186 = 548 | 174 + 166 = 340 | 201 + 166 = 367 |

- La surface est celle du **niveau bas seulement**. À défaut de surface habitable, le guide prend l'emprise au sol de la BD TOPO, garages exclus, moins 25 % pour les murs et les débords de toit.
- Une table à l'unité existe aussi. Maison de plain-pied, moins de 48 h : 16 900 € à 0,5 m, 24 300 € à 1 m, 31 000 € à 2 m (€ 2016, mobilier compris).
- Entre 15 et 55 cm, la table est plate : 20 et 50 cm coûtent pareil. En revanche, le coût double au passage des 15 cm. La table saute donc par paliers.
- Les dommages ont été évalués tous les 50 cm, puis interpolés tous les 10 cm. Les 10 cm sont un pas de calcul, sans valeur de précision.
- Sous-sol d'immeuble : 82 €/m² (moins de 48 h), 88 €/m² (plus de 48 h), sans mobilier.
- Crue lente, avec étage et moins de 2,5 m d'eau : le guide suppose que les habitants montent le mobilier. On ne compte alors que le bâti.

### 3.3 Logements, eau de mer, en € 2016 par m² (bâti + mobilier, moins de 48 h)

| Hauteur | Plain-pied | Avec étage | Collectif |
|---|---|---|---|
| 0,5 m | 279 | 241 | 247 |
| 1 m | 373 | 315 | 338 |
| 2 m | 442 | 428 | 389 |

À 50 cm, une maison de plain-pied coûte 44 % de plus qu'en eau douce, car le sel impose de remplacer le second œuvre. Ces tables conviennent aux 11 communes côtières ; les volumes d'eau sont dans `submersion-trait-de-cote`.

### 3.4 Entreprises et bâtiments publics

`dommage = surface du niveau principal × table bâti (€/m²) + nombre d'employés × table équipements et stocks (€/employé)`

Extraits, eau douce, moins de 48 h, € 2016 :

| Activité (code NAF) | Bâti à 0,5 m et 1 m, €/m² | Équipements et stocks à 0,5 m et 1 m, €/employé |
|---|---|---|
| Hypermarché (4711F) | 11 ; 16 | 20 400 ; 30 300 |
| Restaurant (5610A) | 32 ; 42 | 12 600 ; 15 000 |
| Hôtel (5510Z) | 32 ; 42 | 28 900 ; 34 300 |
| Garage automobile (4520A) | 17 ; 21 | 12 300 ; 17 000 |
| Pharmacie (4773Z) | 39 ; 50 | 15 800 ; 26 800 |
| Vinification (1102B) | 9 ; 19 | 57 700 ; 87 500 |

- Sirene ne donne qu'une tranche d'effectif. Le fichier fournit la valeur à prendre : 2,3 pour 1 à 2 salariés, 4,71 pour 3 à 5, 8,17 pour 6 à 9, 14,3 pour 10 à 19, et 1 pour zéro salarié.
- Pour les gros établissements (onglet `seuil.employe`), le dommage peut dépasser 1,5 M€. La notice exige alors une étude à part. L'outil doit les compter sans les chiffrer.
- Établissement à l'étage : ajouter au moins 3 m de hauteur de plancher par étage.
- Bâtiments publics, moins de 48 h, bâti et mobilier, à 0,5 m puis 1 m : école 92 et 131 €/m², mairie 108 et 232, gendarmerie 129 et 232, caserne de pompiers 66 et 98. Santé, bâti seul : 127 et 261.
- Camping : **aucune fonction générique**. L'INRAE propose une méthode à part, `floodam.campsite`. C'est un manque sérieux pour un département qui compte 173 campings (`population-enjeux`).

### 3.5 Cultures, en € 2016 par hectare, pour 0,5 m d'eau

| Vitesse, durée | Vignes : printemps, été, automne, hiver | Vergers : idem | Légumes et fleurs : idem |
|---|---|---|---|
| moins de 0,5 m/s, 0 à 1 jour | 2 100 ; 2 200 ; 2 000 ; 2 000 | 1 100 ; 1 000 ; 1 000 ; 1 000 | 4 800 ; 8 400 ; 1 600 ; 1 200 |
| moins de 0,5 m/s, 5 à 10 jours | 3 600 ; 27 700 ; 19 000 ; 2 000 | 10 300 ; 12 900 ; 2 200 ; 5 200 | 11 500 ; 11 400 ; 2 000 ; 4 900 |
| 0,5 à 1 m/s, 0 à 1 jour | 3 800 ; 3 900 ; 3 700 ; 3 700 | 2 700 ; 2 600 ; 2 600 ; 2 600 | 11 900 ; 11 800 ; 2 600 ; 5 500 |
| 1 à 2 m/s, 0 à 1 jour | 50 900 ; 51 000 ; 50 800 ; 50 800 | environ 94 100 en toute saison | 13 000 ; 13 000 ; 3 700 ; 6 600 |

**Pour une crue courte, passer au-dessus de 1 m/s multiplie le coût d'une vigne par 13 et celui d'un verger par 35**, parce que les plants sont arrachés. La vitesse simulée doit donc être fiable autour de ce seuil, sinon le total agricole n'a pas de sens.

Le guide signale que le registre parcellaire oublie une partie de la vigne, faute d'aide déclarée. Ces fonctions ignorent aussi la cave : l'article de Nortes Martínez et al. (2021), fondé sur des données de l'Aude et du Var, montre que traiter à part la vigne et la coopérative peut compter deux fois ou sous-estimer la perte. Oliviers, fruits à coque, bâtiments agricoles et bétail n'ont pas de fonction prête.

### 3.6 Passer en euros d'aujourd'hui

- Bâti : indice du coût de la construction. Moyenne 2016 : 1 631 ; T3 2026 : 2 113. **Facteur 1,295.**
- Équipements, stocks et mobilier : prix à la consommation. **Facteur 1,237** entre la moyenne 2016 et novembre 2026. Il est approché : les bases 2015 et 2025 ont été raccordées sur décembre 2025 (120,9 et 100,09).
- Exemple, maison de plain-pied, moins de 48 h : environ 21 400 € à 0,5 m, 30 600 € à 1 m (corrigé au contrôle : 10 288 × 1,2953 + 13 996 × 1,2373 = 30 643), 39 300 € à 2 m.

La notice prescrit ces deux indices pour les entreprises. Les appliquer aux logements est notre choix, cohérent avec le guide, qui admet l'un ou l'autre. Écrire toujours l'année des euros à l'écran.

### 3.7 Dommage moyen annuel et rentabilité d'un projet

- Dommage moyen annuel : `DMA = ∫ D(f) df`, où `f` est la fréquence annuelle et `D` le dommage (guide, p. 120). En pratique, avec des scénarios rangés du plus fréquent au plus rare : `DMA ≈ Σ (f_i − f_{i+1}) × (D_i + D_{i+1}) / 2`, plus le terme du scénario le plus rare.
- Bénéfice d'un projet : `DEMA = DMA sans projet − DMA avec projet`.
- `VAN = −C0 + Σ (DEMA − CE_i) / (1 + r)^i`.
- Taux `r` : **1,6 % constant, à tester entre 1,2 et 3,2 %** (note du ministère du 17/09/2025). Le guide de 2018 disait 2,5 %. Cela complète le point laissé « non vérifié » dans `usages-communes`.
- Il faut au moins quatre scénarios avant et après aménagement. Le TRI n'en donne que trois en débordement : on ne peut pas en tirer un DMA conforme au guide.
- Incertitude par défaut du guide sur le coût des dommages : **± 50 %** (tableau 18).

### 3.8 Prix DVF : à quoi ils servent, et leurs deux conditions

Une valeur vénale contient le terrain et l'emplacement. Un dommage est un coût de remise en état. **Ne jamais calculer un dommage en multipliant un prix DVF par un pourcentage.** Les prix servent à situer un ordre de grandeur, par exemple « la valeur des maisons en zone inondable », à l'échelle de la commune.

La fiche du ministère impose deux conditions : ne pas permettre de ré-identifier les personnes, et ne pas laisser les moteurs de recherche indexer les données. Donc : médiane par commune, au moins 30 ventes, et pas de transaction affichée une à une.

### 3.9 Courbe JRC Europe, à titre de comparaison

Part du dommage maximal, habitat : 25 % à 0,5 m, 40 % à 1 m, 60 % à 2 m, 75 % à 3 m, 100 % à 6 m. Commerce : 15, 30, 55, 75 %. Le montant maximal par m² pour la France n'a pas pu être lu. Rapportées à leur valeur à 3 m, les tables françaises montent plus vite : 44 % à 0,5 m et 64 % à 1 m (plain-pied, moins de 48 h), contre 33 et 53 % pour le JRC.

### 3.10 Séisme et feu : ce qui est possible

**Séisme.** Rester aux logements inhabitables, en fourchette. En euros, le seul ordre de grandeur disponible est une moyenne de long terme : 12 M€ de pertes directes par an pour l'ancien Languedoc-Roussillon selon ESRM20 (relevé dans `seisme-bati`, non relu ici : le site affiche maintenant un filtre anti-robots). Il ne se découpe pas par commune.

**Feu.** Trois chiffres sourcés, aucun ne donne un coût total :
- reconstituer une forêt : 2 000 à 4 000 €/ha, plants et entretien compris (DGPE, cité par le Sénat, 2022) ;
- dépenses de prévention et de lutte en France : environ 540 M€ en 2008 (rapport Chatry, cité par le Sénat) ;
- « valeur du sauvé » par les pompiers des Bouches-du-Rhône : 7,3 M€ en moyenne par feu. Cette valeur protégée n'est pas un dégât, et elle ne se transpose pas au 66.

Contrôle sur le feu de Trévillach (juillet 2026, Copernicus EMSR889) : 3 265 ha brûlés, dont 58 ha classés en forêt et 2 468 ha en garrigue ou landes. Le prix de reconstitution appliqué à toute la surface donnerait 7 à 13 M€ ; appliqué à la seule forêt, 0,1 à 0,2 M€. Le même produit recense 124 bâtiments, **tous** classés « possiblement endommagés » : le satellite ne dit pas combien ont été détruits.

## 4. Cas de validation

### 4.1 Essai complet fait pour cette étude, sur une commune de la plaine

Non vérifié au contrôle : cet essai n'a pas été refait. Seules les tables qu'il emploie ont été relues dans les fichiers du ministère.

Hauteurs du TRI de Perpignan (débordement, version la plus récente par cours d'eau), bâtiments résidentiels de la BD TOPO d'au moins 30 m², emprise moins 25 %, tables du ministère. C'est un **test de sensibilité technique, sans valeur de prévision pour la commune**; son nom est retiré exprès.

| Hypothèse | Scénario moyen : 2 678 bâtiments, 3 012 logements | Scénario rare : 2 870 bâtiments, 3 263 logements |
|---|---|---|
| Référence : milieu de classe, plancher au sol, moins de 48 h | **51 M€ 2016** | **65 M€ 2016** |
| Plancher surélevé de 20 cm | −24 % | −15 % |
| Plancher surélevé de 50 cm | −47 % | −28 % |
| Durée de plus de 48 h | +27 % | +23 % |
| Bas ou haut de la classe de hauteur | −30 % ; +9 % | −21 % ; +10 % |
| Table à l'unité pour les maisons, à la place des m² | −12 % | −12 % |
| Cumul le plus favorable, cumul le plus défavorable | 10 M€ ; 69 M€ | 23 M€ ; 85 M€ |

Lecture : la fourchette dépasse vers le bas les ± 50 % du guide. Le mobilier pèse 58 % du total de référence. En euros de fin 2026, 51 M€ deviennent environ 65 M€. Au scénario fréquent, aucun logement n'est touché. Non compris : entreprises, bâtiments publics, cultures, réseaux, véhicules, relogement, et 2 600 bâtiments de la commune que la BD TOPO classe « indifférencié ».

Lancé en Python sur les services ouverts, le calcul prend moins de dix minutes, surtout de téléchargement. Dans le navigateur, les tables pèsent quelques dizaines de kilooctets.

### 4.2 Cas publiés

| Cas | Résultat | Enseignement |
|---|---|---|
| **Ordre de grandeur par logement** | Notre référence donne 17 000 € 2016 par logement au scénario moyen. La CCR indique environ 9 500 € par sinistre inondation de particulier en moyenne depuis 1990 (€ 2025), et 24 000 € en 2010, année de Xynthia | Même ordre de grandeur, plus haut chez nous. Les définitions diffèrent : franchise déduite, petits sinistres nombreux, dégâts sous la franchise absents |
| **Xynthia, 2010, dossiers d'assurance** (André et al., 2013) | 3 956 dossiers de particuliers, moyenne 26 600 €. Forte dispersion entre coût et hauteur d'eau. Structure : 1 à 2 % du coût | Bon contrôle de la table « mer » (environ 25 000 € à 0,5 m et 32 700 € à 1 m en plain-pied, € 2016). Confirme qu'on ne chiffre pas une maison |
| **Xynthia, modèle CCR** (Naulin et al., 2016) | ± 10 cm d'eau changent le total de −18 à +11 % ; ± 20 cm, de −30 à +27 % | L'erreur sur l'eau passe directement dans les euros |
| **Trois crues italiennes** (Amadio et al., 2019) | JRC : +143, +206 et +417 %. Modèle synthétique INSYDE : +5, +19 et +37 % | Les fonctions construites par experts, comme les françaises, se transposent mieux. Les courbes JRC ne conviennent pas au bâtiment |
| **Eilenburg 2002, Carlisle 2005** (Jongman et al., 2012) | Sept modèles : de 102 à 558 M€ pour 218 observés, et de 34 à 299 M€ pour 535 observés | Changer de modèle change le résultat d'un facteur 5 à 9 |
| **Dix crues françaises, modèle CCR** (Moncoulon et al., 2014) | Gard 2002 : 297 à 601 M€ simulés, 609 observés. Gard 2005 : 120 à 278 simulés, 84 observés | Même la CCR, avec les données des assureurs, surestime d'un facteur 1,4 à 3,3 un événement méditerranéen comme le Gard 2005 |
| **Novembre 1999** | Coût assuré de 742 M€ (€ 2025), 443 communes, 5 départements (CCR). GASPAR : 100 communes du 66 | Meilleur cas local, mais la part du 66 n'est pas publiée dans ce rapport |

### 4.3 Contrôles à écrire dans le code

1. Relire dix valeurs de chaque table (§ 3.2 à 3.5) après conversion en JSON.
2. Une hauteur utile nulle ou négative donne zéro.
3. Exemple du guide, p. 138 : coût initial de 30 M€, 1 M€ par an, DEMA de 4 M€ par an, 30 ans. Le guide affiche une VAN de 22 M€ et un rapport de 1,5. **Ces valeurs correspondent à un taux de 4 %** (21,9 et 1,46), pas au taux de 2,5 % écrit dans le même chapitre (32,8 et 1,64). Avec 1,6 % : 41,0 et 1,76.
4. Dès que les fichiers ONRN s'ouvrent : comparer, commune par commune, le coût cumulé 1995-2021 avec le rejeu de 1999 et de 2014. On attend un résultat du bon ordre de grandeur, au mieux à un facteur 2 ou 3.

## 5. Limites et ce qu'il ne faut pas affirmer

**Limites de la méthode**

- Les fonctions sont des moyennes nationales. Rien n'y décrit le bâti roussillonnais (cayrou, galets, mas).
- Elles valent pour les crues de plaine. Le guide exclut les torrents et juge le ruissellement délicat. Une partie du 66 est donc hors du domaine.
- Elles visent, selon le principe du guide, des valeurs hors taxes et vétusté déduite. La facture réelle et l'indemnité d'assurance seront différentes.
- Elles ne comptent ni les réseaux, ni les routes à réparer, ni les véhicules, ni l'arrêt du tourisme, ni la santé.
- Les coûts ONRN sont nets de franchise, hors véhicules et arrêtés à 2021 : Gloria (2020) y est, l'inondation de décembre 2025 n'y est pas. Le guide déconseille de caler un calcul de dommages sur des dossiers d'assurance : hauteur d'eau absente, franchise, TVA, valeur à neuf. Ils servent à contrôler un ordre de grandeur.
- Un arrêté CatNat est un acte administratif. Il ne mesure ni un coût ni une gravité.

**À ne pas écrire**

- « Cette crue coûterait 51 millions. » Écrire : « entre 10 et 70 millions pour les seuls logements, selon des hypothèses affichées ».
- « Votre maison subirait X euros de dégâts », ou toute carte en euros à la parcelle. Risque pour les personnes, les ventes et l'assurance.
- « Coût total. » La liste de ce qui manque doit figurer à côté du chiffre.
- « Méthode validée par l'État » pour notre outil. Les tables sont de l'État, le calcul est de nous.
- « Analyse coût-bénéfice PAPI » : elle suit un cahier des charges et passe devant des experts.
- « Pertes d'un incendie » ou « coût d'un séisme » pour une commune.
- Une comparaison de coûts entre deux communes à partir d'hypothèses de plancher différentes.

**Droits**

- CCR : ne reprendre ni carte ni tableau. Un chiffre isolé avec sa source relève de la citation ; faire confirmer avant une diffusion publique.
- DVF : pas de ré-identification, pas d'indexation par les moteurs.
- floodam est en GPL-3 : s'en servir hors ligne pour produire des tables, sans l'embarquer dans l'outil avant d'avoir étudié la licence.

**Non vérifié ou en échec** : valeurs ONRN du 66 (serveur fermé à notre machine) ; note INRAE sur les dommages torrentiels (HAL sans réponse, cinq essais) ; rapport et tableur JRC d'origine (service indisponible) ; coût par degré de dommage sismique (Springer 503, FEMA 403) ; décomposition des coûts de novembre 1999 par département.

## 6. Cas d'usage

1. **Comparer avant et après un aménagement.** Même commune, mêmes hypothèses, deux lames d'eau. L'écart relatif est plus solide que chaque total, car l'erreur sur les planchers joue dans le même sens des deux côtés. Afficher la fourchette et les postes manquants.
2. **Montrer l'effet d'un plancher surélevé.** Dans l'essai, 50 cm de plus enlèvent 28 à 47 % des dommages aux logements. Utile pour expliquer une règle de PPRI ou un diagnostic de vulnérabilité, sans désigner d'adresse.
3. **Préparer une saison agricole.** Même crue en août, en novembre ou en février sur la vigne et le maraîchage : les tables donnent des écarts de 1 à 14 selon la saison jusqu'à 10 jours d'inondation, et jusqu'à 1 à 23 entre 11 et 20 jours (vigne : 46 300 €/ha en été contre 2 000 en hiver ; corrigé au contrôle). À discuter avec la chambre d'agriculture avant tout affichage.
4. **Fiche économique communale honnête.** Arrêtés CatNat depuis 1982, sinistres assurés 1995-2021 dès que l'ONRN est lisible, médiane des prix si au moins 30 ventes. Trois sources officielles, aucune simulation.

Ordre conseillé : la fiche communale d'abord, puis la comparaison avant et après. Une première démarche utile est d'ouvrir les fichiers ONRN depuis un poste ordinaire après le 3 janvier et d'en garder une copie datée. La seconde est de demander à la DDTM les hauteurs d'eau des PPRI, plus fines que les classes du TRI.

## 7. Sources

Guide et tables
- Page du ministère et ses tableurs : https://www.ecologie.gouv.fr/politiques-publiques/levaluation-economique-projets-gestion-risques-naturels
- Guide AMC 2018, partie 4, § 2.1 (fonctions), p. 120 (DMA), p. 136 à 138 (VAN), tableau 18 (± 50 %) ; annexes techniques ; note de mise à jour du 30/09/2025 ; note sur le taux d'actualisation du 17/09/2025 : liens au § 2.1
- Foire aux questions AMC (torrentiel, submersion) : https://www.ecologie.gouv.fr/sites/default/files/documents/AMC%20-%20Foire%20aux%20questions.pdf
- floodam, INRAE : https://www.floodam.org et https://floodam.org/floodam.building
- Note INRAE sur les bâtiments en contexte torrentiel, 2025, **non lue** : https://hal.inrae.fr/hal-04997558v1
- Courbes JRC dans CLIMADA : https://raw.githubusercontent.com/CLIMADA-project/climada_petals/main/climada_petals/entity/impact_funcs/river_flood.py ; original, **non lu** : doi 10.2760/16510

Sinistres et prix
- ONRN : https://www.georisques.gouv.fr/observatoire-national-des-risques-naturels
- GASPAR : https://www.georisques.gouv.fr/api/v1/gaspar/catnat?code_insee=66038&page_size=100
- CCR, bilan 1982-2025, p. 59 et 62 : https://www.ccr.fr/wp-content/uploads/2026/06/20260622-rapport_Bilan_Cat_Nat_BD.pdf
- DVF, fiche et conditions : https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres ; fichiers : https://files.data.gouv.fr/geo-dvf/latest/csv/
- INSEE, séries 000008630, 001759970 et 011814633 : https://bdm.insee.fr/series/sdmx/data/SERIES_BDM/000008630

Validation (articles en accès libre, lus)
- Jongman et al., 2012 : https://nhess.copernicus.org/articles/12/3733/2012/
- André et al., 2013 : https://nhess.copernicus.org/articles/13/2003/2013/
- Moncoulon et al., 2014 : https://nhess.copernicus.org/articles/14/2469/2014/
- Naulin et al., 2016 : https://nhess.copernicus.org/articles/16/195/2016/
- Amadio et al., 2019 : https://nhess.copernicus.org/articles/19/661/2019/
- Nortes Martínez et al., 2021 : https://nhess.copernicus.org/articles/21/3057/2021/

Feu
- Sénat, rapport n° 856 (2021-2022), p. 50, 67 à 69 et 115 : https://www.senat.fr/rap/r21-856/r21-8561.pdf
- Copernicus EMS, EMSR889 : https://rapidmapping.emergency.copernicus.eu/backend/dashboard-api/public-activations/?code=EMSR889
