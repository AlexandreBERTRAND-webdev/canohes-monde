# Communes et intercommunalités des Pyrénées-Orientales : à quoi l'outil peut servir

Étude du 29/12/2026, relue le même jour par un contradicteur : les changements portent la mention « corrigé au contrôle » ou « ajouté au contrôle ». Les accès marqués d'un code HTTP ont été interrogés ce jour-là depuis le serveur, sans compte. « Notre calcul » : chiffre produit ici à partir des données citées, à refaire avant toute publication. « Proposition » : choix de l'étude, sans source. « Non vérifié » : source pas ouverte. Le quota de recherche web était épuisé : tout vient de sources ouvertes directement, donc un rapport utile a pu nous échapper. Les numéros entre crochets renvoient au § 7.

## 1. Verdict de faisabilité

**Préparer, exercer, expliquer, hiérarchiser : faisable et crédible.** Le besoin est écrit dans la loi et confirmé par le Sénat, la Cour des comptes, l'inspection générale de l'environnement et la chambre régionale des comptes, y compris dans des communes du 66.

**Décider pendant la crise, instruire un permis, déclencher une alerte : non crédible.** Ces actes engagent le maire, le préfet ou un service instructeur. L'outil peut les préparer.

Les constats qui comptent le plus :

1. **Les 226 communes entrent dans le champ du plan communal de sauvegarde (PCS)**, au moins parce qu'elles sont toutes en zone sismique 3 ou 4. L'obligation court à partir de la notification du préfet. Un exercice est dû au moins tous les cinq ans [24].
2. **Le département est fait de très petites communes** : 117 sur 226 ont moins de 500 habitants, 138 moins de 1 000 (notre calcul). L'AMF écrit que 80 % des communes françaises en retard sur leur PCS sont sous ce seuil de 1 000 habitants [4]. Ajouté au contrôle : cette page de l'AMF dit encore le PCS obligatoire « uniquement » pour les communes à PPR, alors que l'article L. 731-3 du code de la sécurité intérieure prévoit aujourd'hui sept cas ; le pourcentage est donc à dater avant tout usage.
3. **Argelès-sur-Mer avait les cartes de son PCS « mais pas de recensement précis des populations concernées ».** La chambre régionale des comptes a dû faire le calcul elle-même : 1 600 à 2 000 habitants permanents et 1 266 logements en risque fort [13]. C'est un compte que l'outil sait faire.
4. **123 communes sur 226 n'ont aucun plan de prévention des risques naturels (PPR) référencé**, dont 96 de moins de 500 habitants (notre calcul). Or le fonds Barnier finance les actions des collectivités dans les communes couvertes par un PPR prescrit ou approuvé, ou celles qui leur profitent [25]. Ces 123 communes ont pourtant toutes eu au moins un arrêté de catastrophe naturelle pour inondation.
5. **Une commune de moins de 500 habitants dégage environ 36 000 € d'épargne nette par an** (médiane, notre calcul). L'AMF décrit des petites communes sans ingénierie et des élus exposés au pénal [3]. Proposition : passer par les 12 intercommunalités, les syndicats de rivière, le Département et l'association des maires, plutôt que commune par commune.

Par où commencer (proposition) : la fiche des enjeux du PCS (cas 1), l'exercice communal puis intercommunal (cas 2 et 3), les routes coupées (cas 6), les campings (cas 5), la réunion publique (cas 8). Ces écrans partagent l'essentiel de leurs données.

## 2. Données

Les données d'aléa, de population, de routes et de chantiers sont décrites dans les notes voisines. Ce tableau ne liste que ce qui sert à connaître la situation administrative et financière d'une commune.

| Nom | Producteur | Accès exact | Format | Résolution | Couverture 66, date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|
| **Communes et intercommunalités** | DINUM, données INSEE | `https://geo.api.gouv.fr/departements/66/communes?fields=nom,code,population,codeEpci,epci&format=json` | JSON | commune | 226 communes, 496 855 habitants, 12 intercommunalités | non vérifiée | 200, lu |
| **DICRIM référencés** (GASPAR) | ministère chargé de l'environnement, Géorisques | `https://www.georisques.gouv.fr/api/v1/gaspar/dicrim?code_insee=66136` (10 codes par appel) | JSON | commune | 128 communes ; dates souvent anciennes, « 1900 » par défaut dans 9 cas | non vérifiée ici | 23 appels, 200 |
| **PPR naturels** (GASPAR) | idem | `https://www.georisques.gouv.fr/api/v1/gaspar/pprn?codeInsee=66136` | JSON | commune | 103 communes, 131 fiches ; l'état « prescrit » ou « approuvé » n'est pas renvoyé | idem | 226 appels, 200. Piège (corrigé au contrôle) : avec `code_insee=`, le filtre est ignoré et la réponse est la liste nationale (6 676 fiches), pas une réponse vide |
| **Arrêtés CatNat** (GASPAR) | idem | `https://www.georisques.gouv.fr/api/v1/gaspar/catnat?code_insee=66136&page_size=100` | JSON | commune, événement | 226 communes, depuis 1982 | idem | 200. Corrigé au contrôle : à 10 codes par appel, la pagination répète des lignes et en perd ; interroger une commune à la fois (226 appels, 2 520 lignes uniques) |
| **PCS** (GASPAR) | idem | `https://www.georisques.gouv.fr/api/v1/gaspar/pcs` | sans objet | sans objet | **aucune liste ouverte des PCS du 66 trouvée** | sans objet | 404 (test de la note `reglementaire-autorites`) |
| **Zonage sismique** | idem | `https://www.georisques.gouv.fr/api/v1/zonage_sismique?code_insee=66136` | JSON | commune | 158 communes en zone 3, 68 en zone 4 | idem | 23 appels, 200 |
| **Comptes des communes** | Observatoire des finances et de la gestion publique locales (OFGL) | `https://data.ofgl.fr/api/explore/v2.1/catalog/datasets/ofgl-base-communes-consolidee/records?where=dep_code%3D%2266%22&limit=1` | JSON, CSV | commune, année | 87 476 lignes, 2018 à 2025 | non vérifiée | 200, lu |
| **Fonds vert, projets subventionnés** | ministère de l'écologie, data.gouv.fr | page `https://www.data.gouv.fr/datasets/fonds-vert-liste-des-projets-subventionnes` ; 2023 `https://www.data.gouv.fr/api/1/datasets/r/ac2da594-aea2-4b87-973f-03f406ec4cfd`, 2024 `…/r/1fdc94e1-0f50-4d39-8be3-40ab381ee9c4`, 2025 `…/r/b5d38c64-3ab9-4d88-acc3-d0a5fd651132` | CSV, 2,7 à 8,2 Mo | projet, commune | 2023 à 2025, mise à jour du 28/07/2026 | Licence Ouverte 2.0 | 200, trois fichiers lus |
| **Textes de loi à jour** | copie des codes par codes.droit.org | `https://codes.droit.org/payloads/Code%20de%20la%20s%C3%A9curit%C3%A9%20int%C3%A9rieure.xml` et codes voisins | XML, 6 à 14 Mo | article | versions en vigueur, datées | non vérifiée | 200 ; Légifrance refuse les robots (403). Citer l'article du code, contrôler sur Légifrance à la main |

Accès en échec le même jour : archive nationale `https://files.georisques.fr/GASPAR/gaspar.zip` (connexion coupée), site de la préfecture du 66 (connexion coupée), `fr-alert.gouv.fr` (aucune réponse), API Aides-territoires (401, jeton requis).

**Ce que seule la commune possède**, et qu'il faut lui laisser saisir : son PCS, ses points de regroupement, ses salles d'accueil et leur capacité, ses moyens (véhicules, groupes électrogènes, barrières), ses seuils de décision, ses chantiers, les réservoirs d'eau et leur volume. Le registre des personnes vulnérables ne doit jamais entrer dans l'outil.

## 3. Méthode

### 3.1 Tri des usages

Un usage est retenu quand quatre réponses existent : qui décide, quoi, avec quelle donnée ouverte ou saisie, et comment on saura que l'écran se trompe. Échelle de difficulté (proposition) :

| Niveau | Sens |
|---|---|
| Facile | données ouvertes déjà testées, calcul simple |
| Moyen | données ouvertes, plus une saisie de la commune ou un calcul à caler |
| Difficile | convention, accès réservé ou avis d'un service de l'État nécessaire |

### 3.2 Obligations qui créent un rendez-vous

| Rythme | Acte | Texte |
|---|---|---|
| 2 ans après la notification du préfet | adopter le PCS | CSI R. 731-3 |
| après chaque renouvellement du conseil | présenter le PCS aux élus | CSI R. 731-3 |
| 5 ans au plus | exercice communal ; la participation à un exercice intercommunal suffit ; un événement réel ayant activé le plan le remplace | CSI L. 731-3, D. 731-9 à D. 731-13 (corrigé au contrôle : D. 731-14 porte sur le correspondant incendie et secours) |
| après chaque exercice | retour d'expérience | CSI D. 731-12 |
| 5 ans au plus | évaluation et révision du PCS et du DICRIM | CSI R. 731-8 ; code de l'environnement R. 125-13 |
| 2 ans au plus | actions de communication sur les risques majeurs | code de l'environnement R. 125-13 |
| 5 ans au plus | exercice du plan intercommunal (PICS), analyse des risques simultanés | CSI L. 731-4, R. 731-5 |

Ne plus écrire « réunion publique obligatoire tous les deux ans » : l'article L. 125-2 du code de l'environnement parle aujourd'hui d'une information « par tout moyen approprié », et l'article R. 125-13 d'« actions de communication » [25].

### 3.3 Capacité d'une commune selon sa taille

Notre calcul sur la base OFGL : moyenne annuelle 2021-2025 par commune, puis médiane du groupe, en euros courants.

| Taille | Communes | Équipement par an | Personnel par an | Épargne nette par an | Sans PPR référencé |
|---|---|---|---|---|---|
| moins de 500 hab. | 117 | 108 000 € | 76 000 € | 36 000 € | 96 |
| 500 à 999 | 21 | 278 000 € | 315 000 € | 88 000 € | 13 |
| 1 000 à 4 999 | 66 | 702 000 € | 949 000 € | 199 000 € | 13 |
| 5 000 et plus | 22 | 2 902 000 € | 5 274 000 € | 1 018 000 € | 1 |

Avec 76 000 € de frais de personnel par an, un agent dédié aux risques est très peu probable (déduction, à vérifier sur le terrain). L'outil doit donc être utilisable par un maire et une secrétaire de mairie en une heure, sans formation (proposition).

### 3.4 Reste à charge d'une action

`reste à charge = coût × max(1 − somme des taux d'aide ; 20 %)`

- Le maître d'ouvrage paie au moins 20 % des financements publics d'un investissement. Le préfet peut accorder des dérogations, entre autres pour la défense extérieure contre l'incendie et les dégâts de calamités (CGCT L. 1111-10) [28].
- Plafonds du fonds Barnier pour les collectivités (code de l'environnement D. 561-12-3) [25] :

| Commune | Études | Prévention | Protection |
|---|---|---|---|
| PPR approuvé | 50 % | 50 % | 40 % |
| PPR prescrit | 50 % | 40 % | 25 % |
| sans PPR | 0, sauf action qui bénéficie à une commune couverte (L. 561-3, II) | idem | idem |

- Les travaux sur les infrastructures de transport et les réseaux sont exclus du fonds Barnier (D. 561-12-6). Une route communale menacée par une ravine relève d'un autre guichet.

Exemple : une étude de 100 000 € aidée au maximum légal laisse 20 000 €, soit un peu plus de la moitié de l'épargne nette annuelle d'une commune médiane de moins de 500 habitants. Avec le seul fonds Barnier, il reste 50 000 €, presque un an et demi d'épargne.

### 3.5 Classer des travaux

L'outil peut comparer des variantes sur des grandeurs physiques : habitants, logements, écoles et accès dans la zone, avant et après. Pour l'argent, la méthode est celle de l'État, et l'outil n'y prépare que les entrées.

- Dommage évité moyen annuel : `DEMA = ∫ [D_sans(p) − D_avec(p)] dp`, où `p` est la probabilité annuelle de la crue et `D` le dommage.
- Valeur nette : `VAN = −C0 + Σ (DEMA − C_entretien) / (1 + r)^t`. Le taux `r` est de 1,6 %, à tester de 1,2 à 3,2 % (corrigé au contrôle, « non vérifié » avant : note du ministère du 17/09/2025, https://www.ecologie.gouv.fr/sites/default/files/documents/Note_taux_actualisation_VF.pdf). Les courbes de dommage du guide national sont lues dans `dommages-economie`.
- Le cahier des charges PAPI de 2021 impose une analyse multicritères au-dessus de 5 M€ HT de travaux cohérents, et une analyse simplifiée ou coût-bénéfice entre 2 et 5 M€ HT. Il demande quatre scénarios de crue : premiers dommages, dimensionnement, fin d'effet des ouvrages, extrême [30]. La version de 2023 existe, mais son PDF ne contient pas de texte lisible : seuils à confirmer.

### 3.6 Dérouler un exercice

Proposition en trois formats, à faire relire par la préfecture et le SDIS :

| Format | Pour qui | Contenu |
|---|---|---|
| Table, 1 h | commune de moins de 1 000 habitants | une carte, un scénario, six à huit événements lus à voix haute, une fiche de décisions |
| Poste de commandement, 2 à 3 h | commune plus grande | rôles répartis, événements horodatés, main courante |
| Intercommunal, demi-journée | intercommunalité et communes | risques simultanés, moyens partagés, une commune indisponible |

Le journal exporté note l'heure de l'information, de la décision et de l'ordre. Il alimente le retour d'expérience obligatoire. L'inspection générale de l'environnement regrette que les exercices soient surtout des « exercices-cadres » entre services et recommande d'y associer la population [9, p. 7 et 43].

## 4. Cas de validation

### 4.1 Déjà obtenu

- La note `population-enjeux` retrouve le compte officiel de l'État en crue rare à Perpignan : 98 857 habitants contre 99 254. La méthode de comptage est donc utilisable pour le cas 1.
- La note `chantiers-publics` a testé 283 fermetures de rue à Canohès en 2 secondes de calcul.

### 4.2 À refaire avec l'outil

| Cas | Valeur connue | Ce que l'outil doit retrouver |
|---|---|---|
| Argelès-sur-Mer, risque fort | 1 600 à 2 000 habitants permanents, 60 % de plus de 55 ans, 1 266 logements, 1 475 établissements dont 70 hébergements ; estimations hautes, bases fiscales de 2019 par carreaux de 200 m [13, p. 31-32] | un total dans la fourchette, avec le même zonage |
| Saint-André, 14/08/2023 | 3 500 évacués dont 2 000 campeurs, 7 campings, 1 500 bâtis dans la zone d'intervention, près de 400 dans la zone touchée en deux heures [18, p. 12 et 18] | les bâtis et les campings dans le périmètre ; l'ordre de grandeur des campeurs en août |
| Cerbère et Banyuls, 16/04/2023 | 300 évacués, 100 habitations exposées, 4 touchées, 12 personnes relogées par la commune, RD914 fermée, train interrompu ; presse reprenant la préfecture [21] | l'isolement de Cerbère quand la RD914 et la voie ferrée sont coupées ensemble |
| Trévillach, juillet 2026 | plus de 10 000 évacués [19] ; appel à évacuer 26 communes le 05/07 à 21 h 30 (note `incendies-historiques`) | l'accueil à prévoir à l'échelle de plusieurs intercommunalités |
| Gloria, janvier 2020 | 105 communes reconnues en catastrophe naturelle (notre calcul) : 96 pour inondation, 28 pour mouvement de terrain, 5 pour l'action des vagues | la liste des communes touchées par plusieurs phénomènes à la fois |

Le nombre d'évacués de Gloria dans le 66 n'a pas été trouvé : non vérifié.

### 4.3 Test d'usage, le plus utile

Une commune volontaire de moins de 1 000 habitants, une de plus de 5 000 et une intercommunalité. On mesure (proposition) : le temps pour répondre à cinq questions avec le PCS papier puis avec l'outil, le nombre d'erreurs du PCS trouvées, le nombre de décisions notées sans aide. Pour le public, un même questionnaire avant, après et un mois plus tard, avec un groupe qui n'a vu que la carte à plat. Sans ce groupe, on ne saura pas si la 3D apporte quelque chose.

## 5. Limites et ce qu'il ne faut pas affirmer

- **« X communes du 66 n'ont pas de PCS ».** On ne le sait pas. Les seuls chiffres locaux trouvés datent de 2016 à 2020 : dans le bassin de la Têt, 36 PCS faits et 2 en cours parmi les communes alors obligées ; parmi les autres, 24 faits, 9 en cours et 30 sans plan [16, p. 90]. Le document se contredit (ajouté au contrôle) : son texte annonce 65 communes dotées d'un PCS, son tableau 11 en donne 36 + 24 = 60. Dans celui de l'Agly, communes audoises comprises, vers 2016 : 21 faits sur 21 parmi les communes alors obligées ; parmi les autres, 14 faits, 3 en cours et 27 sans plan [17].
- **« 98 communes n'ont pas de DICRIM ».** La base GASPAR n'en référence pas. Saint-Cyprien y figure avec un document de 2007, Canohès avec la date par défaut « 1900 ». L'absence dans la base ne prouve pas l'absence en mairie.
- **« 123 communes sont sans PPR ».** Même prudence : dire « sans PPR référencé dans GASPAR le 29/12/2026 », et faire confirmer par la DDTM.
- **« La 3D fait mieux comprendre le risque ».** Non démontré ici. L'étude trouvée (Auckland, 2026) a interrogé neuf professionnels sur leur compréhension perçue, et aucun habitant [33, résumé seul]. Le Cerema prévient qu'une information sur le risque peut angoisser et mener au déni : il faut une animation locale (repris dans [1]).
- **« L'outil met la commune en conformité ».** Aucun texte lu ne reconnaît un simulateur. Il aide à produire les pièces ; la commune, puis le préfet, les acceptent.
- **« L'outil dit si le terrain est constructible ».** Le refus ou les prescriptions relèvent de l'autorité compétente (code de l'urbanisme R. 111-2). Seules les cartes officielles comptent.
- **« L'outil protège le maire ».** Il peut aussi l'exposer : un scénario montré puis oublié devient une information dont il disposait. Prévenir la commune avant la première démonstration.
- **« Aucun besoin d'un ingénieur ».** Les élus consultés par le Sénat demandent de l'accompagnement humain. L'outil réduit le travail de préparation ; il ne tient pas la réunion.
- La consultation du Sénat a recueilli 1 135 réponses d'élus volontaires. Le rapport écrit lui-même que ce n'est pas un sondage représentatif.
- L'obligation d'exercice et l'argent public ne prouvent pas que les communes paieront un outil. Aucune étude de prix n'a été trouvée.

**Version publique et version réservée.** Le PCS consultable ne contient ni données personnelles ni informations de nature à nuire à la sécurité (CSI R. 731-8). Même règle pour l'outil : comptes par type d'établissement en public ; liste nominative des lieux fragiles, moyens et points faibles du réseau en accès réservé.

Bandeau permanent repris de la note `reglementaire-autorites` : simulation pour l'exercice et l'information, ni alerte, ni prévision, ni document réglementaire ; en cas de danger, 18 ou 112.

## 6. Cas d'usage

Vingt et un cas. Les renvois entre parenthèses désignent les notes voisines où les données sont testées.

### A. Préparer et s'exercer

**1. Compter les enjeux du PCS**
- Qui : maire, secrétaire de mairie, chargé de prévention de l'intercommunalité.
- Décision : quels quartiers évacuer d'abord, quelle capacité d'accueil prévoir.
- Données : zonages officiels, carreaux de population, logements, écoles, campings (`population-enjeux`, `inondation-officiel`).
- Écran : fiche communale par scénario, avec fourchette, date des sources et export PDF à joindre au PCS.
- Difficulté : facile.
- Preuve : Argelès, recensement absent du PCS [13]. L'identification des enjeux est exigée par le CSI R. 731-2.

**2. Jouer l'exercice d'une petite commune**
- Qui : maire, adjoints, secrétaire, correspondant incendie et secours.
- Décision : quand activer le PCS, qui prévenir, quelle salle ouvrir.
- Données : un scénario local, le PCS, les moyens saisis par la commune.
- Écran : chronologie avec événements horodatés, carte 3D, bouton « décision prise », journal exportable.
- Difficulté : moyen, car le contenu des événements doit être relu par le SDIS ou la préfecture.
- Preuve : le Sénat décrit des PCS souvent incomplets ou non actualisés, parfois inconnus des élus [1]. Saintes a mieux géré la crue de 2023 que celle de 2021 après avoir mis son plan à jour [1]. Dans la vallée de la Têt, après novembre 2014, les notions restaient « encore floues pour la plupart des communes » [16, p. 159].

**3. Jouer l'exercice intercommunal**
- Qui : président et services de l'intercommunalité, maires, syndicat de rivière.
- Décision : partager véhicules, salles et agents quand plusieurs communes sont touchées.
- Données : risques simultanés, inventaire des moyens, réseau routier.
- Écran : carte des communes avec état, demandes et moyens restants ; une commune peut être déclarée injoignable.
- Difficulté : moyen pour l'outil, difficile pour l'organisation.
- Preuve : le Cerema présente les exercices comme l'étape suivante des plans intercommunaux et cite un « manque d'exercices » après l'incendie de Lédenon, dans l'agglomération de Nîmes [6]. Dans la consultation du Sénat, 57 % des élus répondent que leur commune n'est pas couverte par un PICS, 22 % qu'elle l'est et 20 % ne savent pas (552, 216 et 195 réponses). Corrigé au contrôle : les 72 % cités avant laissaient de côté les « ne sait pas » [1].

**4. Écoles : mettre à l'abri et retenir les parents**
- Qui : maire, directeur d'école, parents délégués, transport scolaire.
- Décision : garder les élèves, choisir l'étage ou l'abri, fixer le point où les parents attendent.
- Données : position des écoles et effectifs, zones inondables, routes d'accès, heures d'entrée et de sortie.
- Écran : l'école, son accès à 8 h 30 et à 16 h 30 sous plusieurs scénarios, et la consigne en une phrase.
- Difficulté : moyen ; positions à contrôler avec la mairie. Ne jamais présenter l'étage comme sûr par principe : il ne l'est pas toujours [9, p. 51].
- Preuve : les parents qui vont chercher leurs enfants se mettent en danger et engorgent les routes. L'inspection recommande un exercice inondation par an dans chaque école exposée, avec les parents [9, p. 46-47].

**5. Campings : préparer l'évacuation d'août**
- Qui : maire, exploitant, SDIS, service instructeur.
- Décision : évacuer ou regrouper sur place, heure limite, itinéraire, fermeture anticipée.
- Données : 173 campings et 32 634 emplacements dans le 66 (INSEE 2026), polygones, saison, routes, scénarios feu et crue (`population-enjeux`, `routes-trafic`).
- Écran : le même camping en août et en novembre, temps minimal de sortie en fourchette, affiche des consignes par langue.
- Difficulté : moyen ; le cahier de prescriptions est à fournir par la mairie.
- Preuve : 2 000 campeurs évacués à Saint-André en 2023 [18]. À La Teste-de-Buch, cinq campings détruits en quasi-totalité [2]. Prescriptions d'information, d'alerte et d'évacuation obligatoires dans les zones à risque (code de l'environnement R. 125-15 à R. 125-19 [25]). Le Cerema demande d'articuler le PCS avec les plans des écoles et des campings [7].

**6. Routes et gués : quoi fermer, dans quel ordre**
- Qui : maire, police municipale, services techniques, Département.
- Décision : fermer un passage submersible avant la crue, placer agents et barrières, prévenir les secours d'un détour.
- Données : réseau IGN, zones inondables, franchissements, position des secours (`routes-trafic`).
- Écran : accès perdus et temps de détour après chaque fermeture ; ordre de fermeture proposé, modifiable.
- Difficulté : moyen ; les gués communaux sont à saisir. Carte des points faibles réservée.
- Preuve : dans l'arc méditerranéen, de 1980 à 2020, 115 décès par inondation sont liés aux véhicules, soit 35 % du total, dont 50 au franchissement d'un pont ou d'un gué [9, p. 43-45].

**7. Évacuer ou rester à l'abri**
- Qui : maire, préfet, commandant des opérations de secours.
- Décision : pour l'exercice seulement, comparer un départ immédiat, un départ tardif et le confinement.
- Données : propagation du feu en fourchette, population, routes, points de regroupement.
- Écran : deux horloges côte à côte, celle du danger et celle de l'évacuation, avec leurs marges.
- Difficulté : difficile ; les deux temps sont incertains (`incendie-modele`, `routes-trafic`).
- Preuve : plus de 10 000 évacués en juillet 2026 [19]. À Saint-André, le retour d'expérience décrit un bâti diffus mal desservi et 26 blessés légers dans les points de regroupement [18]. Hors du 66, le Cerema a étudié l'évacuation de 234 000 habitants autour d'Avignon, en route et en train, sur une durée fixée d'avance à 24 h [8].

### B. Informer

**8. Réunion publique et DICRIM**
- Qui : maire, syndicat de rivière, associations.
- Décision : quoi montrer, quelles consignes répéter, quel quartier rencontrer.
- Données : carte officielle d'abord, événement passé, comptes par quartier.
- Écran : mode présentation, trois vues au plus, carte officielle au premier plan, fiche imprimable.
- Difficulté : facile.
- Preuve : recommandation n° 1 de la chambre régionale à Saint-Cyprien : renforcer l'information de la population sur les risques naturels [14, p. 7]. DICRIM référencé dans 128 communes, dont 7 seulement datés de 2022 ou après (notre calcul). 76 % des Français ne se sentent pas exposés aux inondations, et encore 66 % dans les territoires exposés [1].

**9. Repères de crue et mémoire**
- Qui : maire, syndicat, école, association d'histoire.
- Décision : où poser un repère, quel événement raconter.
- Données : niveaux historiques datés (`crues-historiques`), relief LiDAR.
- Écran : la hauteur d'eau connue placée sur la vue 3D, avec la source et la date.
- Difficulté : facile là où un niveau est documenté.
- Preuve : le maire doit inventorier et poser les repères (code de l'environnement L. 563-3). Le syndicat de la Têt a posé 25 repères pendant son premier programme [16, p. 146]. L'inspection veut les voir dans les PCS [9, p. 34].

**10. Former les élus**
- Qui : conseillers, correspondant incendie et secours, association des maires.
- Décision : se répartir les rôles, repérer ce qui manque.
- Données : la fiche de la commune, ses obligations avec leurs dates.
- Écran : parcours de 30 minutes, « ce que le maire doit savoir », puis un mini-exercice.
- Difficulté : facile.
- Preuve : les conseils municipaux ont été renouvelés en 2026 (https://amf66.fr/), et le PCS doit être présenté aux nouveaux élus (CSI R. 731-3 [24]). 20,93 % des élus qui ont répondu à cette question du Sénat (220 sur 1 051, précisé au contrôle) disent ne pas connaître assez le risque de leur commune [1]. Après l'incendie de 2026, le Département prévoit une action de culture du risque pour les élus des communes forestières [19]. Il anime déjà des ateliers d'élus sur l'inondation [23].

**11. Messages et seuils préparés d'avance**
- Qui : maire, agent d'astreinte, service communication.
- Décision : à quel signal appeler, frapper aux portes ou ouvrir la salle ; quel texte envoyer.
- Données : seuils publics de Vigicrues et de Météo-France, moyens d'alerte de la commune (`reglementaire-autorites`, `meteo-vent-pluie`).
- Écran : tableau « signal, action, message prêt », testé pendant l'exercice. Aucun envoi réel depuis l'outil.
- Difficulté : moyen ; 119 communes du 66 n'ont ni vigilance crues ni Vigicrues Flash.
- Preuve : des élus racontent au Sénat un message audio réécouté trente fois et un FR-Alert envoyé sans que la commune soit prévenue [1]. FR-Alert se demande au préfet, le maire ne le déclenche pas.

### C. Aménager et autoriser

**12. Plan local d'urbanisme**
- Qui : élus, service urbanisme, bureau d'études, DDTM.
- Décision : où ne pas ouvrir à l'urbanisation, où garder un champ d'expansion ou une coupure agricole.
- Données : PPR, TRI, PGRI, trait de côte, zonages d'urbanisme.
- Écran : zone de projet superposée aux cartes officielles, avec habitants et accès ajoutés en zone à risque.
- Difficulté : moyen ; l'outil éclaire le débat, la DDTM tranche.
- Preuve : à Argelès, une zone d'activités de 25 hectares et le port ont été réaménagés « sans prise en compte des risques identifiés » [12, p. 61]. L'association des maires du 66 a publié un guide de 35 pages sur le seul plan de gestion des risques d'inondation [32]. À Saint-Cyprien, la recommandation d'intégrer inondation et submersion au PLU n'était pas mise en œuvre en 2023 [14, p. 7].

**13. Permis : préparer la bonne question**
- Qui : instructeur, maire.
- Décision : consulter ou non un service, demander une pièce. Jamais accorder ou refuser.
- Données : parcelle, zonages officiels, lien vers le règlement du PPR.
- Écran : liste des zonages qui touchent la parcelle, avec lien vers la pièce officielle ; la simulation est masquée.
- Difficulté : facile à construire, risque juridique élevé si le résultat est lu comme un avis.
- Preuve : le permis peut être refusé ou assorti de prescriptions pour raison de sécurité (code de l'urbanisme R. 111-2 [26]). Dans les communes littorales de Perpignan Méditerranée, 83 % des ventes de logements de juillet 2017 à juillet 2022 se situaient en zone réglementée [15, p. 37].

**14. Débroussaillement**
- Qui : maire, garde, propriétaires, syndicat forestier.
- Décision : quels secteurs contrôler et relancer d'abord.
- Données : zones soumises à l'obligation par parcelle (IGN, version bêta, 199 communes), bâti, pente, vent (`incendie-donnees`).
- Écran : comparaison « fait » et « pas fait » autour d'un hameau, puis liste de secteurs à visiter, sans nom de propriétaire.
- Difficulté : moyen ; aucune donnée ouverte ne dit si une parcelle est débroussaillée.
- Preuve : obligation souvent réalisée à moins de 30 % [2]. Selon l'AMF, 90 % des maisons détruites en 2025 étaient sur des terrains mal ou pas débroussaillés [5]. Le maire contrôle, et peut faire exécuter les travaux d'office (code forestier L. 134-7 et L. 134-9 [27]).

**15. Littoral : submersion, tsunami, recul du trait de côte**
- Qui : communes côtières, ports, Perpignan Méditerranée.
- Décision : zones à évacuer, accès aux plages, cartes locales du trait de côte, avenir d'un camping.
- Données : `submersion-trait-de-cote`, `tsunami`.
- Écran : montée de la mer aux quatre niveaux de l'État, puis chemin à pied vers la hauteur.
- Difficulté : facile pour les cartes de l'État, difficile pour l'évolution future.
- Preuve : en Occitanie, le recul du trait de côte pourrait atteindre 11 campings en 2050 et 138 en 2100 [12, p. 111]. Le fonds vert a financé des cartes locales à Collioure et à Torreilles.

### D. Travaux, chantiers et argent

**16. Priorités de travaux**
- Qui : intercommunalité compétente pour les inondations, syndicat, conseil municipal.
- Décision : quelle digue, quel bassin, quelle piste ou quel point d'eau d'abord.
- Données : habitants et accès dans chaque zone, coût fourni par le maître d'ouvrage.
- Écran : tableau de variantes, enjeux protégés, coût, reste à charge ; tri modifiable et poids visibles.
- Difficulté : moyen pour les enjeux, difficile pour les dommages en euros.
- Preuve : la chambre recommande à Perpignan Méditerranée un plan pluriannuel d'investissement. Elle a perçu 35 M€ de taxe Gemapi de 2017 à 2022 et investi 21 M€, dont 15 pour un seul projet [15, p. 53-60].

**17. Dossier de subvention**
- Qui : maire, secrétaire, intercommunalité.
- Décision : demander, à qui, pour combien ; se regrouper ou non.
- Données : présence d'un PPR, taux du § 3.4, comptes OFGL, projets déjà aidés.
- Écran : « ce que votre commune peut demander », reste à charge comparé à l'épargne nette, fiche des enjeux à joindre.
- Difficulté : moyen ; les règles changent, il faut les dater.
- Preuve : selon la Cour des comptes, le manque d'ingénierie freine les petites collectivités et l'argent va surtout aux plus structurées [11, p. 37 et 48]. De 2023 à 2025, le fonds vert a engagé dans le 66 environ 2,55 M€ sur 54 dossiers incendie, 1,05 M€ sur 17 dossiers inondation, 0,51 M€ sur 9 dossiers montagne et 0,30 M€ sur 9 dossiers littoral (notre calcul). Seize de ces dossiers équipent des réserves communales ou intercommunales. Une loi du 19 mai 2026 permet aux collectivités d'instituer une réserve d'ingénierie, et au préfet d'élargir la mission du référent déjà prévu par le code des assurances (L. 125-1-2). Corrigé au contrôle : elle ne crée ni l'une ni l'autre d'office [29].

**18. Chantiers et déviations**
- Qui : services techniques, gestionnaires de voirie, police municipale.
- Décision : dates, sens de circulation, chantiers à ne pas cumuler ; arrêt en alerte orange.
- Données : chantier saisi par la mairie, réseau, bus, écoles (`chantiers-publics`).
- Écran : calendrier des chantiers, détour et minutes perdues, avertissement si une déviation passe en zone inondable ou coupe un itinéraire d'évacuation.
- Difficulté : moyen ; la base nationale ne contient que trois arrêtés du 66, donc la saisie est obligatoire.
- Preuve : le maire coordonne les travaux en agglomération (code de la voirie routière L. 115-1). Aucune preuve trouvée d'une demande locale pour le croisement avec les crises : à tester avec une commune.

### E. Durer et réparer

**19. Sécheresse et coupure d'eau**
- Qui : maire, service d'eau, intercommunalité, Département.
- Décision : combien d'eau livrer, où distribuer, qui servir d'abord, relier ou non deux réseaux.
- Données : habitants, repères de l'OMS, réservoirs saisis en accès réservé (`canicule-secheresse-eau`).
- Écran : exercice de trois jours avec volumes, tournées et points de distribution.
- Difficulté : moyen ; un service d'eau volontaire est nécessaire.
- Preuve : en 2022, 1 052 communes françaises en mesure dérogatoire, 343 livrées par citerne et 196 en bouteilles. Parmi les 539 concernées, 80 % étaient seules ou dans un petit syndicat [10, p. 6, 16-17 et 49]. La liste des communes du 66 n'a pas été trouvée.

**20. Après la crise**
- Qui : maire, secrétaire, intercommunalité, association des maires.
- Décision : demander la reconnaissance CatNat, chiffrer les dégâts, corriger le PCS.
- Données : arrêtés passés, zone touchée, photos et constats de la commune, journal de crise.
- Écran : dossier en trois parties, faits datés, dégâts, corrections du plan ; comparaison entre scénario et réalité.
- Difficulté : facile pour le dossier, moyen pour la comparaison.
- Preuve : après Gloria, le Département a voté un fonds de 4 M€ et un appui technique et administratif aux communes [22]. Argelès a déposé des demandes de 142 000 € et 114 000 € ; pour la seconde, le Département s'est engagé sur 825 € et l'État et la Région ont refusé [13, p. 33]. En 2026, l'association des maires du 66 a ouvert un fonds de solidarité pour les communes sinistrées par l'incendie [20].

**21. Perpignan et les grandes communes**
- Qui : direction des risques, police municipale, voirie, écoles, bus, Perpignan Méditerranée.
- Décision : priorités entre quartiers, ponts à garder ouverts, salles par secteur, exercice à plusieurs services.
- Données : TRI de Perpignan, bus, ponts, chantiers ; parkings souterrains, à fournir par la ville.
- Écran : poste de commandement avec un écran par service et une main courante commune.
- Difficulté : difficile ; il faut des droits d'accès, un hébergement contrôlé et une convention. La simulation rue par rue est à exclure sans étude locale (`methode-inondation`).
- Preuve : 121 616 habitants (population 2023 ; 122 761 en 2025, précisé au contrôle), 23 arrêtés CatNat, DICRIM en ligne [31]. Les constats trouvés portent sur la métropole, pas sur un manque de la ville elle-même.

### Ordre proposé

| Étape | Cas | Condition |
|---|---|---|
| 1. Fiche communale imprimable pour les 226 communes | 1, 8, 10, 17 | relecture par la DDTM avant diffusion |
| 2. Exercice avec une petite commune volontaire | 2, 4, 5, 6 | relecture par le SDIS, version réservée |
| 3. Exercice intercommunal | 3, 7, 11, 19 | convention avec une intercommunalité |
| 4. Travaux et chantiers | 12, 14, 15, 16, 18 | coûts et chantiers fournis |
| 5. Perpignan | 21 | hébergement et droits validés |

Les cas 9 et 20 s'ajoutent quand une commune apporte ses repères ou son dossier. Le cas 13 vient en dernier, après avis juridique.

## 7. Sources

Pages et documents ouverts le 29/12/2026 (HTTP 200), sauf mention.

**Rapports nationaux**
- [1] Sénat, rapport n° 775 (2023-2024), inondations de 2023 et début 2024 : https://www.senat.fr/rap/r23-775/r23-775_mono.html. Consultation de 1 135 élus, 24/04 au 22/05/2024. La part d'élus qui disent mal connaître le risque est de 20,93 % en annexe et de 23 % dans le corps du rapport ; 23 % correspond au calcul sans les « ne se prononce pas » (220 sur 958, notre calcul). Les 20,93 % portent sur 1 051 réponses, pas sur 1 135 (précisé au contrôle).
- [2] Sénat, rapport n° 856 (2021-2022), feux de forêt : https://www.senat.fr/rap/r21-856/r21-856_mono.html
- [3] AMF, dossier risques : https://www.amf.asso.fr/m/dossiers/risque.php
- [4] AMF, généralisation des PCS et PICS : https://www.amf.asso.fr/documents-vers-la-generalisation-pcs-pcis-/43345. 22 000 communes soumises, un peu plus de 17 000 dotées. Le Sénat [1] en comptait 13 724 en 2024.
- [5] AMF, débroussaillement : https://www.amf.asso.fr/documents-obligation-debroussaillement-un-kit-communication-disposition-communes/43005
- [6] Cerema, plans intercommunaux, journée du 19/11/2026 : https://www.cerema.fr/fr/actualites/plans-intercommunaux-sauvegarde-2026-du-cadre-reglementaire
- [7] Cerema, submersion marine et PCS : https://www.cerema.fr/fr/actualites/submersions-marines-plan-communal-sauvegarde-outil
- [8] Cerema, évacuation de l'agglomération d'Avignon : https://www.cerema.fr/fr/actualites/etude-faisabilite-evacuation-agglomeration-train-route
- [9] IGEDD, circonstances des décès dus aux inondations, juin 2023, 140 p. : https://www.igedd.developpement-durable.gouv.fr/IMG/pdf/014349-01_rapport-publie_cle563e1b.pdf
- [10] IGEDD, IGA, CGAAER, gestion de l'eau pendant la sécheresse 2022, mars 2023, 114 p. : https://www.igedd.developpement-durable.gouv.fr/IMG/pdf/014714-01_rapport-publie_cle5e1617.pdf
- [11] Cour des comptes, fonds de prévention des risques naturels majeurs, 05/11/2026 : https://www.ccomptes.fr/sites/default/files/2026-11/20261105-S2026-0842-Fonds-prevention-des-risques-naturels-majeurs.pdf
- [12] Cour des comptes, littoral méditerranéen, janvier 2025, 116 p. : https://www.ccomptes.fr/sites/default/files/2025-01/20250124-Lamenagement-du-littoral-mediterraneen-face-aux-risques-lies-a-la-mer-et-aux-inondations.pdf
- [30] Ministère de l'écologie, cahier des charges PAPI 3, version 2021, p. 17, 28, 39 et 40 : https://www.ecologie.gouv.fr/sites/default/files/documents/Cahier%20des%20charges%20PAPI%203%202021_Version_post-guide%20FPRNM.pdf. Version 2023 (200, texte illisible par machine) : https://www.ecologie.gouv.fr/sites/default/files/documents/CC%20PAPI%203%202023.pdf
- [33] Étude d'Auckland sur la visualisation 3D des inondations, 2026, doi 10.1016/j.ijdrr.2026.106548 : résumé seul. Un article de 2019 porte sur le même thème (doi 10.1016/j.envsoft.2018.11.005) : titre vérifié, texte non lu.

**Sources locales**
- [13] Chambre régionale des comptes Occitanie, Argelès-sur-Mer, 2023, 85 p. : https://www.ccomptes.fr/sites/default/files/2023-10/OCR2023-47_0.pdf
- [14] Idem, Saint-Cyprien, 2023, 70 p. : https://www.ccomptes.fr/sites/default/files/2023-11/OCR2023-74.pdf
- [15] Idem, Perpignan Méditerranée et Sainte-Marie-la-Mer, 2023, 98 p. : https://www.ccomptes.fr/sites/default/files/2023-10/OCR2023-55.pdf
- [16] Syndicat mixte de la Têt, dossier de candidature PAPI, octobre 2020 : https://rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2020-10/10-2020_SMTBV_PAPI_3_DOSSIER_CANDIDATURE_TOT.pdf
- [17] Stratégies locales Têt et Agly, septembre 2017 : https://rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2020-10/SLGRI_TetBourdigou_Presentation.pdf et https://rhone-mediterranee.eaufrance.fr/sites/sierm/files/content/2020-10/SLGRI_Agly_Presentation.pdf
- [18] SDIS 66, retour d'expérience de Saint-André, version grand public, 22 p. : https://ledepartement66.fr/wp-content/uploads/2024/11/SDIS-RETEX-Saint-Andre-Version-GRAND-PUBLIC-LABO-PO-1.pdf
- [19] Département, dossier de presse du 22/07/2026 : https://www.ledepartement66.fr/media/2026/07/DossierPresse_SessionDepartementale_22Juillet2026.pdf
- [20] Association des maires du 66, solidarité après l'incendie de juillet 2026 : https://amf66.fr/solidarite-en-faveur-des-communes-sinistrees-par-lincendie-de-juillet-2026-dans-le-conflent-et-les-aspres/
- [21] La Semaine des Pyrénées, incendie de Cerbère et Banyuls, avril 2023, reprenant la préfecture : https://www.lasemainedespyrenees.fr/occitanie-incendie-sur-le-secteur-de-cerbere-et-banyuls-sur-mer/
- [22] Département, après Gloria : https://www.ledepartement66.fr/actualite/apres-gloria-le-departement-continue-de-se-mobiliser/
- [23] Département, risque inondation (ateliers d'élus, réserve communale de Torreilles) : https://www.ledepartement66.fr/le-risque-inondation/
- [31] Perpignan, prévention des risques majeurs : https://www.mairie-perpignan.fr/proximite-securite/securite/prevention-des-risques-majeurs
- [32] Association des maires du 66, vade-mecum sur le plan de gestion des risques d'inondation, 35 p. : https://amf66.fr/wp-content/uploads/2021/10/Vademecum_PGRI-AMF66.pdf

**Textes** (copie codes.droit.org, à contrôler sur Légifrance)
- [24] Code de la sécurité intérieure, L. 731-3, L. 731-4, R. 731-1 à R. 731-8, D. 731-9 à D. 731-13 (exercices), D. 731-14 (correspondant incendie et secours, corrigé au contrôle), R. 732-22 : https://codes.droit.org/payloads/Code%20de%20la%20s%C3%A9curit%C3%A9%20int%C3%A9rieure.xml
- [25] Code de l'environnement, L. 125-2, R. 125-10 à R. 125-19, L. 561-3 (modifié par la loi n° 2026-1158 du 11/12/2026, en vigueur le 12/12/2026 ; la condition de PPR du II est inchangée à cette lecture, ajouté au contrôle), D. 561-12-1 à D. 561-12-11, L. 563-3 : https://codes.droit.org/payloads/Code%20de%20l%27environnement.xml
- [26] Code de l'urbanisme, R. 111-2, L. 443-2 : https://codes.droit.org/payloads/Code%20de%20l%27urbanisme.xml
- [27] Code forestier, L. 134-6 à L. 134-9 : https://codes.droit.org/payloads/Code%20forestier%20(nouveau).xml
- [28] Code général des collectivités territoriales, L. 1111-10, L. 2212-2, L. 2212-4 : https://codes.droit.org/payloads/Code%20g%C3%A9n%C3%A9ral%20des%20collectivit%C3%A9s%20territoriales.xml
- [29] Loi n° 2026-381 du 19/05/2026 : https://aida.ineris.fr/reglementation/loi-ndeg-2026-381-190526-visant-a-soutenir-collectivites-territoriales-prevention

**Non ouverts ou non trouvés** : guide Cerema sur les passages à gué, liste préfectorale des PCS du 66, communes du 66 en rupture d'eau en 2022-2023, nombre d'évacués de Gloria, DDRM du 66 (serveur de la préfecture coupé).

**Notes voisines utilisées** : `reglementaire-autorites`, `population-enjeux`, `routes-trafic`, `chantiers-publics`, `inondation-officiel`, `methode-inondation`, `crues-historiques`, `incendie-donnees`, `incendie-modele`, `incendies-historiques`, `submersion-trait-de-cote`, `tsunami`, `canicule-secheresse-eau`, `meteo-vent-pluie`.
