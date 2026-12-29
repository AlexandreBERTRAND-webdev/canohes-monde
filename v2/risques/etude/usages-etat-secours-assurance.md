# État, secours, syndicats de rivière, réseaux, assureurs : à quoi l'outil peut servir hors des communes

Étude du 29/12/2026. « 200 » ou un autre code : réponse reçue ce jour-là depuis le serveur, sans compte. « Notre calcul » : chiffre produit ici, à refaire avant toute publication. « Proposition » : choix de l'étude, sans source. « Non vérifié » : source pas ouverte ou pas lue. Le quota de recherche web était épuisé : tout vient de sites ouverts directement, donc une étude ou un outil utile a pu nous échapper. Les numéros entre crochets renvoient au § 7.

Notes voisines : `usages-communes.md` (communes et intercommunalités), `reglementaire-autorites.md` (droit, données sensibles), `outils-existants.md` (concurrents et prix), `secours.md`, `routes-trafic.md`, `population-enjeux.md`, `inondation-officiel.md`.

## 1. Verdict de faisabilité

**Exercice, formation, pédagogie et concertation : faisable et crédible** pour la préfecture, le SDIS, le Département, les quatre syndicats de rivière, les écoles et les partenaires catalans.

**Réseaux, agriculture et tourisme : partiel.** Le besoin est réel, mais les données utiles appartiennent aux exploitants ou sont trop sensibles pour une version publique.

**Tarif d'assurance, acte de vente, conduite d'un feu ou d'une crue en cours : non crédible, à exclure.** Des outils officiels ou réglementés tiennent déjà cette place.

Ce qui fonde cet avis :

1. **Le besoin est daté et local.** Le 6 octobre 2026, Canet-en-Roussillon, le syndicat du Réart, celui de la Têt, Perpignan Méditerranée Métropole et la préfecture ont joué ensemble un exercice de crise inondation. Un bureau d'études l'animait [4][5].
2. **Le SDIS 66 l'écrit lui-même.** Son schéma 2023-2028 juge les cartes « souvent mal ou peu utilisées par les gestionnaires » et constate que son système cartographique n'est pas relié à ceux des autres services [1].
3. **La place est en partie prise.** L'observatoire OTRI des quatre syndicats publie déjà 33 indicateurs sur l'inondation [14]. Le SDIS a déjà utilisé une simulation Firecaster pour estimer ce qui a été sauvé à Saint-André [2]. Le syndicat de la Têt a lancé en avril 2026 un marché de prévision et de gestion de crise (`outils-existants.md`).
4. **L'image compte autant que la science.** Après l'incendie de l'été 2026, le Département a prévu une campagne touristique de « réassurance » qui n'évoque pas directement les incendies [3]. Une vidéo de catastrophe trop réaliste irait à l'encontre de ce travail.

La bonne porte d'entrée (proposition) : un syndicat de rivière ou le Département, avec un exercice à préparer. Un assureur ou un exploitant de réseau vient plus tard, sous convention.

### Classement des interlocuteurs

| Interlocuteur | Verdict | Premier usage | Frein principal |
|---|---|---|---|
| Préfecture, DDTM | crédible | exercice de plusieurs communes | relecture obligatoire, données sensibles |
| SDIS 66 | crédible | formation des cadres et des élus | dispose déjà de Firecaster |
| Syndicats Têt, Agly, Réart, Tech | crédible | exercice, réunion publique | OTRI, marché en cours sur la Têt |
| Département | crédible | routes coupées, ceintures agricoles | sensibilité après 2026 |
| Écoles, université | crédible | séance en classe | ton adapté à l'âge |
| Catalogne | crédible | exercice commun aux Albères | deux langues, deux systèmes de données |
| DREAL, Région, Agence de l'eau | partiel | pédagogie, comparaison de scénarios | ont leurs propres outils |
| Enedis, ASF, SNCF Réseau | partiel | exercice de réalimentation ou de déviation | données d'exploitation fermées |
| Chambre d'agriculture, offices de tourisme | partiel | réunion, accueil des visiteurs | déclaration individuelle, image |
| CCR et assureurs | partiel | prévention avec une commune | aucun usage tarifaire |
| Notaires | non crédible | lien vers le service officiel | document réglementé |

## 2. Données

### 2.1 Données propres à ces usages

| Nom | Producteur | Accès exact | Format | Résolution | Couverture 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|
| **Périmètres des programmes de prévention des inondations** (PAPI, PEP) | DREAL Occitanie | `https://datacarto.picto-occitanie.fr/wfs/e01282b1-d7f6-43da-a32b-86fdfda2efe5?service=WFS&version=2.0.0&request=GetFeature&typeName=r_papi_s_r76&outputFormat=application/json` | WFS, GeoJSON | bassin | 4 programmes sur 35 : Agly 2023-2028, Têt 2024-2029, Tech-Albères 2021-2025 (PEP, échéance dépassée mais toujours « en cours » avec avenant dans la base : à confirmer auprès du syndicat, ajout du contrôle), Réart 2024-2026 (PEP) ; mise à jour 30/06/2026 | non précisée sur data.gouv.fr | 200, lu |
| **Tracé et statut des voies ferrées** | SNCF Réseau | `https://ressources.data.sncf.com/api/explore/v2.1/catalog/datasets/formes-des-lignes-du-rfn/exports/geojson` et `…/lignes-par-statut/exports/geojson` | GeoJSON, 10 Mo pour le second | ligne | 187,7 km exploités dans le 66 (notre calcul) ; mise à jour 24/03/2022 | ODbL | 200, lu |
| **Passages à niveau** | SNCF Réseau | `…/datasets/liste-des-passages-a-niveau/records?where=startswith(saco_code_commune,'66')` | JSON | point | 175 | ODbL | 200, lu |
| **Fréquentation des gares** | SNCF | `…/datasets/frequentation-gares/records?where=startswith(code_postal,'66')` | JSON | gare, année | 41 gares, 3 704 380 voyageurs en 2025 (notre somme), dont Perpignan 2 035 700 ; mise à jour 13/11/2026 | ODbL | 200, lu |
| **Réseau électrique, tracés** | Enedis | pages `https://opendata.enedis.fr/datasets/reseau-hta` et `…/donnees-relatives-aux-lignes-et-aux-postes` | non vérifié | « à titre purement indicatif » selon Enedis | non vérifiée | Licence Ouverte 2.0 | pages 200 ; ancienne API 410 ; **téléchargement non testé** |
| **Sinistres assurés par commune, 1995-2021** (inondation, sécheresse) | Observatoire national des risques naturels (ONRN) : CCR, assureurs, État | page `https://www.georisques.gouv.fr/observatoire-national-des-risques-naturels` ; fichiers `https://files.georisques.fr/onrn/2025/ONRN_CoutCumu_INON_9521.xlsx`, `…/ONRN_CoutCumu_SECH_9521.xlsx`, `…/ONRN_SsurP_INON_9521.xlsx`, `…/ONRN_Frequence_INON_9521.xlsx` | XLSX | commune | national, mis à jour en mars 2025 | Licence Ouverte 2.0 (mention du site) | page 200 ; **fichiers en échec, connexion coupée à chacun des 10 essais**. Corrigé au contrôle : Géorisques annonce le site inaccessible du 24/12 au soir au 27/12, puis du 31/12 au 03/01 inclus ; la période du 23/12 au 04/01 ne vise que des fonctions hébergées par des tiers [34]. Fichiers toujours en échec le 29/12 |
| **Parcelles agricoles déclarées** (RPG) | IGN, ASP | `https://data.geopf.fr/wfs/ows`, couche `RPG.LATEST:parcelles_graphiques` ; libellés `RPG.LATEST:codes_cultures` | WFS, GeoJSON | parcelle | 34 054 parcelles lues sur un rectangle couvrant plaine et piémont | Licence Ouverte (corrigé au contrôle, [fiche IGNF_RPG](https://data.geopf.fr/csw?SERVICE=CSW&VERSION=2.0.2&REQUEST=GetRecordById&ID=IGNF_RPG&ELEMENTSETNAME=full&OUTPUTSCHEMA=http://www.isotc211.org/2005/gmd)) | 200 ; 5 000 objets par page, trier par `num_parcel` |
| **Obligations légales de débroussaillement** | IGN | `https://data.geopf.fr/wfs/ows`, couche `DEBROUSSAILLEMENT:debroussaillement` ; fiche `https://www.data.gouv.fr/datasets/debroussaillement` | WFS | zone | 35 objets entre 42,40 et 42,80° N, 2,00 et 3,10° E ; fiche du 08/09/2026 | Licence Ouverte 2.0 | 200, objets comptés, contenu non lu |
| **Plans municipaux de protection civile de Catalogne** | Generalitat de Catalunya | `https://analisi.transparenciacatalunya.cat/resource/eqag-gzjs.json` | JSON | commune et risque | Alt Empordà, Garrotxa, Ripollès, Cerdanya ; mise à jour 19/10/2026 | conditions de la Generalitat [33] | 200, lu |
| **Plans catalans activés en ce moment** | idem | `https://analisi.transparenciacatalunya.cat/resource/wj9c-j6vf.json` | JSON | plan | Catalogne | idem | 200, liste vide ce jour-là |
| **Feux de forêt et exercices en Catalogne** | idem | `…/resource/bks7-dkfd.json` (feux 2011-2024), `…/resource/49us-rifk.json` (exercices par an) | JSON | feu ; année | Catalogne | idem | 200, lu |
| **Hébergements et sites touristiques** (DATAtourisme) | réseau national des offices et comités de tourisme | `https://www.data.gouv.fr/datasets/datatourisme-la-plateforme-nationale-des-donnees-touristiques` | CSV, 51 Mo pour l'Occitanie | point | mise à jour 29/12/2026 | Licence Ouverte | fiche 200 ; **fichier non téléchargé** (trop lourd pour cette étude) |

### 2.2 Données déjà testées dans les notes voisines

| Besoin | Où |
|---|---|
| Zones inondables officielles et ruissellement | `inondation-officiel.md` |
| Habitants, écoles, campings | `population-enjeux.md` |
| Trafic de l'A9, routes, passages à gué | `routes-trafic.md` |
| Centres de secours et temps de route | `secours.md` |
| Feux passés, débroussaillement, végétation | `incendies-historiques.md`, `incendie-donnees.md` |
| Zones argileuses et sécheresse | `canicule-secheresse-eau.md`, `sols-avalanches.md` |

### 2.3 Accès refusés ou vides

- Préfecture des Pyrénées-Orientales : aucune réponse pendant l'étude. **Corrigé au contrôle : le site répond (200)**, avec les dossiers de plans de prévention, le porter-à-connaissance inondation de 2019 et des pages par risque. Ils n'ont pas été dépouillés pour cette note : https://www.pyrenees-orientales.gouv.fr/
- Syndicat du Tech (syndicatdutech.fr), SNCF Réseau (sncf-reseau.com), groupe SNCF, notaires.fr : 403. Leurs positions actuelles sont non vérifiées.
- Catalogue de données de l'OTRI : réservé aux membres. La carte dynamique répond (200).
- Ministère de l'Éducation nationale : pages bloquées, la circulaire sur les plans de mise en sûreté des écoles est non vérifiée.
- Géoportail de la CCR : connexion coupée. Sa carte publique par commune répond [18].

### 2.4 Pièges

- **La licence ODbL de la SNCF impose le partage à l'identique** d'une base dérivée. Garder ces données dans une couche séparée.
- La SNCF publie aussi une liste d'ouvrages en terre (200). **Ne pas l'afficher ni la croiser avec un aléa** : on produirait une liste de points faibles.
- Les coûts ONRN sont nets de franchise et hors véhicules. Ce sont des sinistres assurés, donc un total inférieur aux dégâts réels.

## 3. Méthode

### 3.1 Trier les demandes

Échelle de difficulté reprise de `usages-communes.md` : facile (données ouvertes et calcul simple), moyen (saisie ou réglage nécessaire), difficile (convention, accès réservé ou avis de l'État).

Un usage est retenu si la réponse est oui aux quatre questions (proposition) :

1. Une décision précise est-elle prise avant la crise, ou après, par une personne désignée ?
2. Le besoin est-il écrit dans un document que l'on peut citer ?
3. Les données sont-elles ouvertes, ou fournies sous convention ?
4. L'outil apporte-t-il quelque chose que l'outil officiel ne donne pas ?

### 3.2 Valeur du sauvé

Le SDIS affiche dans son schéma une équation : coût de l'intervention, plus coût des pertes et dégâts, moins valeur des biens préservés et des vies sauvées, égale « bénéfice sociétal » [1, p. 66-67]. Prise à la lettre, elle donne un nombre négatif quand l'intervention est utile. Pour un affichage lisible, on inverse le signe (proposition) :

`bénéfice = valeur des biens préservés − coût de l'intervention − coût des dégâts constatés`

- La valeur des vies sauvées reste hors de l'écran : nous n'avons pas de valeur sourcée à employer ici.
- Les biens préservés sont ceux qu'un scénario sans intervention aurait touchés, moins ceux réellement touchés. Tout repose donc sur le scénario sans intervention.
- Repère local : 77,57 M€ de « valeur du sauvé » estimés pour le feu de Saint-André du 14/08/2023, avec une simulation Firecaster à t+8 h 20 [2]. Le détail du calcul n'est pas publié dans le document lu.
- Le SDIS précise que cette démarche n'est « pas engagée » de façon globale [1].

### 3.3 Croiser un linéaire ou une parcelle avec une zone officielle

Méthode employée pour les chiffres ci-dessous (notre calcul) :

1. Polygones de synthèse du TRI Perpignan Saint-Cyprien, toutes générations, lus sur Géorisques, ramenés à une grille de 10 m en Lambert-93.
2. Voies échantillonnées tous les 5 m. Une parcelle est « dans la zone » si le point moyen de son contour y tombe ; on compte alors toute sa surface déclarée.
3. Scénarios cumulés : le rare contient le moyen et le fréquent.

| Dans l'emprise des débordements de cours d'eau du TRI | Total étudié | Fréquent | Moyen | Rare |
|---|---|---|---|---|
| Voies ferrées exploitées | 187,7 km | 1,7 km | 7,6 km | 9,5 km (5 %) |
| Terres agricoles déclarées | 46 074 ha | 3 524 ha | 4 788 ha | 5 048 ha (11 %) |
| dont vignes | 12 255 ha | 429 ha | 588 ha | 634 ha (5 %) |
| dont vergers | 4 673 ha | 577 ha | 860 ha | 919 ha (20 %) |
| dont légumes ou fleurs | 748 ha | 283 ha | 451 ha | 470 ha (63 %) |

Recalcul indépendant au contrôle : même total, 3 474, 4 731 et 5 061 ha pour les trois scénarios, soit 1,5 % d'écart au plus. Les longueurs de voies n'ont pas été refaites (non vérifié).

La submersion marine n'ajoute aucun kilomètre de voie.

Comment lire ce tableau :

- Une voie dans l'emprise n'est pas forcément sous l'eau : elle peut être sur remblai ou sur un pont.
- **Zéro kilomètre sur la ligne de Cerdagne ou la haute Têt veut dire « hors du secteur cartographié »**, sans rien prouver sur le risque. La crue d'octobre 1940 y a détruit une partie de la voie [7].
- Le total agricole porte sur la partie du 66 comprise entre 42,40 et 42,93° N, 2,55 et 3,18° E. Les parcelles non déclarées à la PAC manquent.
- On publie des totaux. Le tronçon précis reste dans la version réservée à l'exploitant.

### 3.4 Sinistres assurés par commune

À faire dès que les fichiers ONRN répondent (après le 04/01/2027) :

1. Afficher la classe de coût cumulé et le rapport sinistres sur primes tels que publiés, avec la période 1995-2021 écrite à côté.
2. Montrer la même commune avec sa population en zone inondable.
3. Ne tirer aucune prime, aucun classement de « bonnes » et de « mauvaises » communes.

### 3.5 Préparer un exercice à plusieurs services

Proposition, à relire par la préfecture ou le SDIS :

1. Choisir un scénario officiel (crue moyenne du TRI) ou un événement passé.
2. Fixer cinq à dix événements horodatés : route coupée, camping à évacuer, quartier sans courant.
3. Donner à chaque service sa vue, et une vue commune à l'animateur.
4. Enregistrer l'heure de chaque décision, puis sortir un compte rendu.
5. Porter « SIMULATION, EXERCICE » dans chaque image, pour les raisons données dans `reglementaire-autorites.md` § 3.5.

## 4. Cas de validation

### 4.1 Contrôles faits

| Contrôle | Résultat |
|---|---|
| Surfaces de débordement après passage en grille de 10 m | 158,0 / 225,9 / 245,9 km² (fréquent, moyen, rare) contre 156,2 / 219,8 / 240,4 dans `inondation-officiel.md`, soit +1 à +3 % |
| Surfaces de submersion marine | 39,8 km² (moyen) et 64,5 km² (rare), identiques à la note voisine |
| Nombre d'objets lus par couche TRI | identique à `inondation-officiel.md` |
| Programmes de prévention lus dans la base de la DREAL | Agly et Têt concordent avec les pages des syndicats [6][11] |

### 4.2 À faire avant de montrer l'outil

| Cas | Référence publique | Réussi si (proposition) |
|---|---|---|
| Feu de Saint-André, 14/08/2023 | 404 ha, 3 500 évacués dont 2 000 campeurs, 833 appels de 17 h à 21 h, 4 PCS activés [2] | contour réel dans la fourchette des scénarios ; écart publié |
| Exercice du 06/10/2026 | communes et services participants [4][5] | un participant retrouve son rôle et sa décision à l'écran sans aide |
| Indicateurs OTRI | population et emplois en zone inondable, par commune [14] | écart expliqué avec nos comptes, ou affichage du chiffre OTRI |
| Réseau électrique après le feu des Corbières, août 2025 | ordre de réalimentation : eau potable, télécoms, mairies, centres d'accueil [23] | les participants retrouvent cet ordre avec les moyens limités de l'exercice |
| Sinistralité ONRN | fichiers 1995-2021 | valeurs relues sur dix communes, sans écart |

### 4.3 Test d'usage

Un animateur d'exercice prépare une séance avec l'outil, puis avec ses moyens habituels. On compare le temps de préparation et les erreurs de lecture de carte. Sans ce test, il ne faut pas parler d'efficacité.

## 5. Limites et ce qu'il ne faut pas affirmer

**À ne pas écrire**

- « Validé », « agréé » ou « utilisé » par la préfecture, le SDIS, un syndicat ou la CCR. Aucun contact n'a eu lieu pour cette étude.
- « Le premier outil » : OTRI, Firecaster et les outils recensés dans `outils-existants.md` existent.
- « Aide à la décision en temps réel » ou « prévision ».
- « Zone sans risque », là où la carte officielle s'arrête.
- « Baisse de prime » ou « commune inassurable ». Corrigé au contrôle : la Cour des comptes ne le constate pas elle-même. Elle rapporte les premiers travaux de l'observatoire de l'assurabilité de la CCR : « près de 98 % » des communes de métropole sans tension, **sur le seul marché de l'assurance habitation**, avec un retrait d'assureurs dans certaines zones exposées [20]. Cela ne dit rien des contrats des communes elles-mêmes.
- « Coût total des dégâts » à partir de l'ONRN ou de la valeur du sauvé.

**À ne pas publier**

- Postes et lignes électriques croisés avec un aléa, tronçons de voie, remblais, points faibles de digues.
- Plans d'intervention, moyens et numéros des services.
- Exposition d'une exploitation agricole ou d'un camping nommé, sans son accord.

**Ce que l'étude ne sait pas**

- Les besoins exprimés par les services eux-mêmes : tout vient de documents publics.
- La position actuelle de la préfecture (site ouvert au contrôle, non dépouillé), du syndicat du Tech, de SNCF Réseau et des notaires (sites fermés à nos requêtes).
- L'attributaire du marché de la Têt.
- Qui décide exactement d'une coupure de l'A9 ou d'une ligne ferrée, et selon quel plan : non vérifié.
- Si Enedis dessert les 226 communes ou si des régies locales en desservent une partie : non vérifié.
- Le contenu réel des fichiers ONRN et des tracés Enedis pour le 66.

**Date des sources.** Le schéma du SDIS date de 2023 et le dossier de la Têt de 2020. L'état de leurs outils a pu changer.

## 6. Cas d'usage

Vingt-trois cas. « Preuve » désigne la preuve que le besoin existe ; elle ne dit pas que l'organisme veut cet outil.

### A. État et secours

**1. Exercice de plusieurs communes**
- Qui : préfecture (service de protection civile), maires, syndicats, SDIS.
- Décision : quand réunir la cellule de crise, quelles communes aider d'abord.
- Données : scénario officiel, habitants en zone, routes, campings.
- Écran : carte partagée, chronologie d'événements, une vue par service, journal exportable.
- Difficulté : moyen pour l'outil, difficile pour l'organisation.
- Preuve : exercice du 06/10/2026 à cinq partenaires, et 36 PCS réalisés dans l'année sur la Têt [4].

**2. Expliquer une carte officielle à des élus**
- Qui : direction départementale des territoires et de la mer (DDTM).
- Décision : quel zonage et quelles règles présenter à la commune.
- Données : TRI, plans de prévention, relief.
- Écran : la carte officielle posée sur le relief, avec coupe du terrain. Notre simulation reste masquée par défaut.
- Difficulté : facile techniquement ; relecture par la DDTM avant diffusion.
- Preuve : la Cour des comptes relève sur le littoral un sentiment d'exposition insuffisant et des observatoires « peu accessibles » [22].

**3. Faire comprendre la vigilance crues et ses trous**
- Qui : DREAL Occitanie (service de prévision des crues), maires.
- Décision : quelle surveillance locale prévoir là où l'État ne prévoit pas.
- Données : tronçons surveillés, liste des 119 communes sans vigilance crues ni Vigicrues Flash (`reglementaire-autorites.md`).
- Écran : carte « qui me prévient ? » par commune, avec lien vers Vigicrues et vers APIC (pluies intenses), ouvert à toutes les communes.
- Difficulté : facile ; liste à faire confirmer par la DREAL.
- Preuve : après novembre 2014, un sondage auprès de 46 communes montrait des notions « encore floues pour la plupart des communes » [7]. Le syndicat du Réart dit avoir des délais de réaction très courts [9].

**4. Former à l'anticipation**
- Qui : SDIS 66, chefs de groupe et officiers de poste de commandement.
- Décision : quels enjeux protéger dans les deux heures, où placer les moyens.
- Données : relief, vent, végétation, bâti, campings, temps de route.
- Écran : même départ de feu sous trois vents, enjeux touchés par tranche de temps, marge affichée.
- Difficulté : difficile ; la simulation doit être confrontée à Firecaster et aux feux passés.
- Preuve : la fonction anticipation est « primordiale » et la carte en est « un pilier » [1].

**5. Estimer la valeur du sauvé**
- Qui : SDIS, Département qui le finance.
- Décision : justifier un budget, choisir où placer des moyens.
- Données : contour réel, scénario sans intervention, valeur des biens.
- Écran : bilan après l'événement, en fourchette, hypothèses ouvertes à la lecture.
- Difficulté : difficile ; le scénario sans intervention est très incertain.
- Preuve : 77,57 M€ estimés pour Saint-André [2]. Le Département verse 37,4 M€ au SDIS en 2026, contre 24,1 M€ en 2021 [3].

**6. Exercice commun avec la Catalogne**
- Qui : SDIS 66, pompiers et protection civile de Catalogne, communes des Albères.
- Décision : à quel moment demander l'aide de l'autre côté, par quelle route.
- Données : relief et végétation des deux versants, plans municipaux catalans.
- Écran : carte continue sans coupure à la frontière, en français et en catalan.
- Difficulté : difficile ; données à raccorder et partenaires à réunir.
- Preuve : le projet COOPEREM (2018-2021) a financé des exercices conjoints et une cartographie commune [32]. Le SDIS veut poursuivre cette coopération [1]. Dans les quatre comarques frontalières étudiées, 52 plans municipaux inondation sur 98 et 59 plans feux de forêt sur 99 sont à réviser (notre comptage).

### B. Collectivités et syndicats de rivière

**7. Routes coupées et passages à gué**
- Qui : service des routes du Département, maires.
- Décision : où poser les barrières, quelle déviation annoncer, quel gué équiper.
- Données : routes, zones inondables, gués, trafic (`routes-trafic.md`).
- Écran : communes et services isolés selon le scénario, liste imprimable des coupures.
- Difficulté : moyen ; les gués sont à vérifier sur place.
- Preuve : la stratégie locale de l'Agly parle de passages à gué « théâtre de nombreux décès » et cite trois morts en 2011 et 2013 [12].

**8. Ceintures agricoles et pistes contre le feu**
- Qui : Département, associations foncières, communes, Chambre d'agriculture.
- Décision : quelles parcelles remettre en culture ou en pâture autour d'un village.
- Données : parcelles déclarées, végétation, débroussaillement, feux passés.
- Écran : même feu avec et sans la ceinture, durée gagnée en fourchette.
- Difficulté : difficile ; l'effet d'une vigne ou d'un verger sur le feu doit être calé.
- Preuve : après près de 5 000 ha brûlés à l'été 2026, le Département décrit cultures, pâtures, vergers et vignes comme de « véritables coupe-feu naturels ». Il coorganise les Assises nationales de la défense des forêts contre l'incendie en juin 2027 [3].

**9. Culture du risque à l'échelle régionale**
- Qui : Région Occitanie, parcs naturels, médiateurs incendie.
- Décision : quel message porter, à quel endroit, à quel public.
- Données : feux passés, accès aux massifs, zones littorales exposées.
- Écran : séquence courte de deux minutes sur tablette, sans connexion.
- Difficulté : moyen.
- Preuve : la stratégie régionale d'avril 2023 vise la culture du risque et prévoit 6,5 M€ d'investissements à l'horizon 2027. Douze médiateurs ont été déployés à l'été 2026 dans le 66 et l'Aude [30].

**10. Bassin de la Têt : exercice et réunion publique**
- Qui : syndicat mixte de la Têt (SMTBV).
- Décision : quelles actions du programme expliquer, quelles entreprises sensibiliser.
- Données : TRI, ouvrages décrits publiquement, entreprises (base Sirene).
- Écran : crue officielle sur la zone d'activité, liste d'actions par entreprise.
- Difficulté : moyen ; vérifier d'abord qui a obtenu le marché de 2026.
- Preuve : la sensibilisation des entreprises était notée « Non réalisé » dans le dossier de 2020 [7] et reste à développer selon le syndicat [6]. Il utilise déjà une maquette physique 3D du bassin, de 2,80 m [7][8].

**11. Bassin de l'Agly : comprendre les digues**
- Qui : syndicat du bassin de l'Agly (SMBVA), riverains.
- Décision : quel niveau de protection viser, quels travaux de réduction de vulnérabilité faire chez soi.
- Données : scénarios officiels, études de danger détenues par le syndicat.
- Écran : ce que la digue retient et ce qui reste exposé, avec des scénarios fournis par le syndicat.
- Difficulté : difficile ; aucun point de rupture au choix de l'utilisateur.
- Preuve : programme 2023-2028 de 41 actions et 37,7 M€, digues de l'Agly maritime comprises [11].

**12. Réart : crue rapide et classes**
- Qui : syndicat du Réart (SMBVR), communes, enseignants.
- Décision : à quel signal fermer une route ou garder les élèves.
- Données : relief, pluie de scénario, écoles, routes.
- Écran : montée de l'eau minute par minute, heure de coupure de l'accès.
- Difficulté : moyen ; vitesse de montée à caler sur un événement connu.
- Preuve : cellule de veille des digues et délais très courts [9], participation à l'exercice du 06/10/2026 [5], animations avec maquette dans une dizaine de classes [10].

**13. Tech et côte rocheuse : campings protégés par des digues**
- Qui : syndicat du Tech (SMIGATA), exploitants, maires.
- Décision : quand évacuer, par où, vers quel abri.
- Données : campings, saison, scénarios officiels, cahier de prescriptions de chaque camping.
- Écran : fiche par camping, réservée à l'exploitant et à la mairie.
- Difficulté : moyen ; site du syndicat non lu.
- Preuve : la stratégie locale compte quatre digues protégeant des campings [13]. Celle de l'Agly demande des cahiers de prescriptions et une communication « active » vers les campings [12].

**14. Rendre de la place à la rivière**
- Qui : Agence de l'eau, syndicats, Chambre d'agriculture.
- Décision : où élargir, quelles terres seront plus souvent inondées, quelle compensation discuter.
- Données : TRI, parcelles agricoles, relief.
- Écran : avant et après, avec surfaces par culture.
- Difficulté : difficile ; seul un modèle hydraulique du syndicat peut porter le résultat.
- Preuve : le plan de bassin contre l'inondation vise la réduction de la vulnérabilité et la conscience du risque [29]. L'enjeu agricole est mesurable : 5 048 ha déclarés dans l'emprise de la crue rare (§ 3.3).

### C. Réseaux

**15. Électricité : l'ordre de réalimentation**
- Qui : Enedis, préfecture, communes, gestionnaires d'eau potable.
- Décision : quels sites réalimenter d'abord, où placer les groupes électrogènes.
- Données : liste des sites prioritaires fournie par la préfecture, réseau fourni par Enedis.
- Écran : exercice avec cartes de sites et groupes électrogènes à placer, accès réservé.
- Difficulté : difficile ; convention nécessaire.
- Preuve : feu des Corbières d'août 2025, plus de 300 poteaux brûlés, 16 communes, cellule de crise pendant huit jours [23]. Des lignes sont aussi coupées à la demande des pompiers [24]. En crue, un poste inondé peut priver de courant des quartiers restés secs [25].

**16. Autoroute A9 : fermeture et report du trafic**
- Qui : concessionnaire (ASF), préfecture, Département.
- Décision : où arrêter les poids lourds, quelle déviation ouvrir.
- Données : trafic 2024 de 40 058 à 50 393 véhicules par jour selon la section, 22,9 à 27,8 % de poids lourds (`routes-trafic.md`).
- Écran : fermeture entre deux échangeurs, véhicules à accueillir par heure.
- Difficulté : moyen pour le calcul moyen, difficile pour un jour de pointe.
- Preuve : ASF est partie prenante de la stratégie inondation de l'Agly [12]. Le 19/01/2026, l'exploitant a averti les conducteurs d'une vigilance orange dans le 66 qui pouvait toucher l'A9 [26].

**17. Voie ferrée : préparer une interruption**
- Qui : SNCF Réseau, Région pour les trains régionaux, préfecture.
- Décision : quelles gares desservir par car, quels voyageurs héberger.
- Données : lignes, fréquentation des gares, zones officielles.
- Écran : gares isolées et voyageurs par jour concernés, en totaux.
- Difficulté : facile en version agrégée, difficile à l'échelle du tronçon.
- Preuve : SNCF Réseau est partie prenante de la stratégie de l'Agly [12]. Le retour d'expérience de Saint-André cite les axes ferroviaire et routier parmi les éléments défavorables [2]. Position actuelle de SNCF Réseau non vérifiée.

### D. Assurance et droit

**18. Prévention avec un assureur ou la CCR**
- Qui : CCR, assureurs, commune qui prépare un plan d'actions.
- Décision : quelles actions de prévention financer d'abord.
- Données : sinistres ONRN par commune, zones officielles, habitants.
- Écran : fiche communale « sinistres passés, exposition, actions possibles », sans prime ni note.
- Difficulté : moyen ; fichiers à relire après le 04/01/2027.
- Preuve : la CCR attend +78 % de coût des catastrophes naturelles d'ici 2050 [15] et chiffre la sécheresse 2026 entre 5,9 et 6,7 Md€ [16]. Elle s'est associée à la Banque des Territoires pour accompagner les collectivités [17]. France Assureurs a ouvert en juillet 2025 une cellule pour les collectivités qui peinent à s'assurer [19]. La Cour des comptes demande un suivi de l'assurabilité à l'échelle « infra-communale » [20] et relève des « incompréhensions persistantes » des sinistrés et des élus sur l'état de catastrophe naturelle [21].

**19. Notaires et acquéreurs : renvoyer au bon document**
- Qui : notaire, agent immobilier, vendeur, acquéreur.
- Décision : aucune à prendre avec l'outil.
- Données : adresse, saisie sur le site officiel seulement.
- Écran : un bouton « État des risques officiel » vers `https://errial.georisques.gouv.fr/`.
- Difficulté : facile.
- Preuve : l'état des risques doit avoir moins de six mois et être fourni dès la première visite, sous peine d'annulation ou de dommages [27]. La Cour des comptes veut joindre une cartographie prospective aux ventes d'ici fin 2027 [20]. La règle bouge, raison de plus pour ne rien produire qui y ressemble.

### E. Enseigner et accueillir

**20. Séance en classe**
- Qui : enseignants, syndicats de rivière.
- Décision : que faire quand l'alerte sonne à l'école.
- Données : la commune de l'élève, une crue passée, un scénario officiel.
- Écran : parcours de 45 minutes, sans victimes ni maison reconnaissable.
- Difficulté : facile ; relecture par un enseignant.
- Preuve : sur la Têt, une pièce de théâtre a touché 2 500 élèves de 94 classes en novembre 2016, et deux manifestations de trois journées, en 2017 et 2018, ont accueilli chacune près de 500 élèves [7]. Le département compte 80 420 élèves dans 356 établissements (`population-enjeux.md`).

**21. Université : comparer des modèles**
- Qui : université de Perpignan, étudiants en géographie, eau ou risques.
- Décision : quel modèle croire, avec quelle marge.
- Données : toutes les données ouvertes, méthodes publiées.
- Écran : deux méthodes côte à côte, export des paramètres et des écarts.
- Difficulté : moyen ; exige un code et des réglages documentés.
- Preuve : le dossier du syndicat de la Têt cite l'université de Perpignan à propos de la manifestation PLOUF 66, à laquelle il participe chaque année [7]. Intérêt actuel de l'université non vérifié. Une relecture universitaire aiderait aussi la crédibilité de l'outil.

**22. Agriculteurs : feu, eau et accès**
- Qui : Chambre d'agriculture, exploitants, Département.
- Décision : où garder une parcelle entretenue, où mettre le matériel et les bêtes à l'abri.
- Données : parcelles déclarées, zones officielles, feux passés, accès.
- Écran : réunion de village, carte des parcelles sans nom d'exploitant.
- Difficulté : moyen ; les pertes de récolte sont hors de portée.
- Preuve : environ 180 exploitations touchées et plus de 30 M€ de pertes à l'été 2026 [3]. La Chambre publie un dossier sur le plan climat, sécheresse, incendies [28].

**23. Offices de tourisme et campings : informer sans faire peur**
- Qui : offices de tourisme, hébergeurs, Département.
- Décision : que dire à l'arrivée, que faire si le massif est fermé.
- Données : carte officielle des massifs, consignes, langues.
- Écran : borne ou page « votre séjour » en quatre langues, sans simulation de catastrophe, avec lien vers la carte de l'État.
- Difficulté : facile ; la carte des massifs se relaie, elle ne se recalcule pas.
- Preuve : 483 600 visiteurs par jour en moyenne en juillet et août 2022, en plus des habitants [1]. L'État publie chaque jour d'été la carte d'accès aux massifs en français, anglais, espagnol et catalan [31].

### Ordre proposé

| Étape | Cas | Condition |
|---|---|---|
| 1. Pédagogie, sans données sensibles | 2, 3, 20, 23 | relecture par un syndicat ou la DDTM |
| 2. Un exercice réel | 1, 10 ou 12 | un organisateur volontaire, version réservée |
| 3. Département | 7, 8 | effet des cultures sur le feu calé |
| 4. Secours et Catalogne | 4, 5, 6 | comparaison publiée avec Firecaster et les feux passés |
| 5. Réseaux et assurance | 15 à 18 | conventions signées |

Les cas 9, 11, 13, 14, 21 et 22 se font quand un partenaire apporte ses données. Le cas 19 se limite à un lien.

## 7. Sources

Toutes ouvertes le 29/12/2026, sauf mention contraire.

**Secours et Département**
- [1] SDIS 66, schéma d'analyse et de couverture des risques 2023-2028, p. 66-68 pour la cartographie : https://www.sdis66.fr/wp-content/uploads/2023/11/SDACR-2023-2028.pdf
- [2] SDIS 66, retour d'expérience de Saint-André, version grand public : https://ledepartement66.fr/wp-content/uploads/2024/11/SDIS-RETEX-Saint-Andre-Version-GRAND-PUBLIC-LABO-PO-1.pdf
- [3] Département, dossier de presse du 22/07/2026 : https://www.ledepartement66.fr/media/2026/07/DossierPresse_SessionDepartementale_22Juillet2026.pdf

**Syndicats de rivière et observatoire**
- [4] SMTBV, gestion de crise inondation : https://www.bassintet.fr/actualites/gestion-de-crise-inondation/
- [5] SMBVR, exercice de crise : https://reart66.fr/divers/%f0%9f%8c%8a-le-smbvr-en-exercice-de-crise/
- [6] SMTBV, programme Têt 2024-2029 : https://www.bassintet.fr/prevenir-les-inondations/le-papi-tet/
- [7] SMTBV, dossier de candidature, octobre 2020 (34,9 Mo) : https://rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2020-10/10-2020_SMTBV_PAPI_3_DOSSIER_CANDIDATURE_TOT.pdf
- [8] SMTBV, conférence LocAll4Flood, où la maquette a été montrée : https://www.bassintet.fr/actualites/le-smtbv-present-a-la-conference-europeenne-locall4flood/
- [9] SMBVR, alerte et surveillance : https://reart66.fr/le-risque-inondation/alerte-et-surveillance/
- [10] SMBVR, animations scolaires : https://reart66.fr/mis-en-avant/2663/
- [11] SMBVA, programme Agly : https://bv-agly.fr/le-risque-dinondation/le-papi-agly/
- [12] Stratégie locale Agly, septembre 2017 : https://rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2020-10/SLGRI_Agly_Presentation.pdf
- [13] Stratégie locale Tech et côte rocheuse : https://rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2020-10/SLGRI_TechCoteRocheuse_Presentation.pdf ; mêmes documents pour la Têt (`SLGRI_TetBourdigou_Presentation.pdf`) et le Réart (`SLGRI_Reart_Presentation.pdf`)
- [14] OTRI : https://www.otri.fr/lotri/contexte/ ; https://www.otri.fr/lotri/objectifs-et-fonctionnement/ ; https://www.otri.fr/indicateurs/indicateurs/ ; https://www.otri.fr/outils/cartographie-dynamique/

**Assurance et droit**
- [15] CCR, conséquences du changement climatique, 2026 : https://www.ccr.fr/rapport-sur-les-consequences-du-changement-climatique-2026/
- [16] CCR, coût de la sécheresse 2026 : https://www.ccr.fr/cout-de-la-secheresse-2026-pour-ccr-et-le-regime-dindemnisation-des-catastrophes-naturelles/
- [17] CCR et Banque des Territoires : https://www.ccr.fr/la-banque-des-territoires-et-ccr-unissent-leurs-moyens-pour-accelerer-ladaptation-des-territoires-face-aux-risques-climatiques/
- [18] CCR, carte publique par commune : https://www.ccr.fr/portail-catastrophes-naturelles/visualiser/
- [19] France Assureurs, assurabilité des collectivités : https://www.franceassureurs.fr/risques-climatiques-et-assurance/ ; https://www.franceassureurs.fr/actualites/france-assureurs-congres-des-maires-accompagner-elus-face-enjeux-assurabilite-collectivites/
- [20] Cour des comptes, assurance des catastrophes naturelles, avril 2026 : https://www.ccomptes.fr/sites/default/files/2026-04/20260427-Assurance-des-catastrophes-naturelles.pdf
- [21] Cour des comptes, reconnaissance de l'état de catastrophe naturelle, juin 2026 : https://www.ccomptes.fr/fr/publications/la-reconnaissance-de-letat-de-catastrophe-naturelle
- [22] Cour des comptes, littoral méditerranéen, janvier 2025 : https://www.ccomptes.fr/sites/default/files/2025-01/20250124-Lamenagement-du-littoral-mediterraneen-face-aux-risques-lies-a-la-mer-et-aux-inondations.pdf
- [27] Service-public.gouv.fr, état des risques : https://www.service-public.gouv.fr/particuliers/vosdroits/F12239 ; service officiel : https://errial.georisques.gouv.fr/

**Réseaux**
- [23] Enedis, réseau après le feu des Corbières : https://www.enedis.fr/magazine/massif-des-corbieres-remettre-en-etat-le-reseau-electrique-apres-un-incendie-hors-norme
- [24] Enedis, coupures à la demande des pompiers : https://www.enedis.fr/presse/incendies-dampleur-inedite-en-france-enedis-mobilise-ses-salaries-pompiers-volontaires
- [25] Enedis, coupures en cas de crue : https://www.enedis.fr/magazine/crues-et-inondations-pourquoi-enedis-coupe-parfois-le-courant-pour-vous-proteger
- [26] VINCI Autoroutes, vigilance du 19/01/2026 : https://www.vinci-autoroutes.com/fr/actualites/securite/vigilance-pluie-inondation-dans-3-departements-du-sud-informez-vous-avant-de/ ; consignes : https://www.vinci-autoroutes.com/fr/conseils/vigilance-meteo-pluie-inondation/

**Agriculture, eau, Région, tourisme**
- [28] Chambre d'agriculture : https://po.chambres-agriculture.fr/les-dossiers/detail-du-dossier/le-plan-casi-climat-adaptation-secheresse-incendies ; https://po.chambres-agriculture.fr/sinformer/entreprises-strategie/degats-crises-calamites-faune-sauvage
- [29] Bassin Rhône-Méditerranée, plan de gestion des risques d'inondation : https://www.rhone-mediterranee.eaufrance.fr/planification-de-bassinrisques-dinondation/plan-de-gestion-des-risques-dinondation-pgri ; plan d'adaptation 2024-2030 : https://www.rhone-mediterranee.eaufrance.fr/planification-de-bassin/plan-de-bassin-d-adaptation-au-changement-climatique
- [30] Région Occitanie : https://www.laregion.fr/prevention-incendie-foret ; https://www.laregion.fr/Lutte-contre-les-incendies-renouvellement-de-l-operation-de-mediation-incendie-pour
- [31] Carte officielle d'accès aux massifs : https://www.risque-prevention-incendie.fr/pyrenees-orientales/

**Catalogne et données**
- [32] COOPEREM : https://www.poctefa.eu/fr/proyectos/capitefa/cooperem/ ; projet ALERT, ouest des Pyrénées : https://www.poctefa.eu/fr/proyectos/capitefa/alert/ ; journée du 24/03/2026 sur sept projets de risques naturels : https://www.poctefa.eu/blog/evento/poctefa-connecta-siete-proyectos-poctefa-sobre-riesgos-naturales-se-reunen-en-un-evento-en-andorra/
- [33] Conditions de réutilisation de la Generalitat : https://administraciodigital.gencat.cat/ca/dades/dades-obertes/informacio-practica/llicencies/
- [34] Géorisques, fonctions indisponibles : https://www.georisques.gouv.fr/fonctionnalites-georisques-indisponibles
