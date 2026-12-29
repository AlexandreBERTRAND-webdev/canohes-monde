# Cadre réglementaire et attentes des autorités : ce qu'un simulateur peut dire, et à qui

Étude du 29/12/2026. Les tests notés « 200 » ont été lancés ce jour-là. « Non vérifié » veut dire que la source n'a pas pu être ouverte. « Calcul de l'étude » désigne un chiffre obtenu ici à partir des données citées. « Analyse » désigne notre lecture d'un texte : elle doit être relue par un juriste avant tout usage commercial ou public.

**Comment les textes ont été lus.** Légifrance refuse les requêtes automatiques (403). La base officielle LEGI de la DILA est ouverte, mais c'est un fichier de 1,2 Go, trop lourd ici. Les articles de code ont donc été lus dans la version consolidée de codes.droit.org (association, données issues de l'API Légifrance, état au 25/12/2026), et les lois, décrets et arrêtés sur AIDA (Ineris, établissement public). Avant de citer un article dans un document remis à une mairie, le relire sur Légifrance. Le quota de recherche web du lot était épuisé : seules des adresses officielles connues ou trouvées par navigation ont été ouvertes.

Notes voisines : `inondation-officiel.md`, `methode-inondation.md`, `population-enjeux.md`, `barrages.md`, `industriel-tmd.md`.

## 1. Verdict de faisabilité

**Faisable et crédible comme outil de préparation : exercices, information préventive, révision des plans. Non crédible, et à ne pas proposer, comme outil d'alerte, de prévision ou de décision en temps réel.**

Le besoin existe et il est écrit dans la loi :

- Les plans communaux de sauvegarde (PCS) doivent être testés par un exercice au moins tous les cinq ans, avec un retour d'expérience.
- **Les 226 communes du 66 entrent dans le champ du PCS et du DICRIM**, car toutes sont en zone de sismicité 3 ou 4 (158 et 68, voir `seisme-alea.md`), et la zone 3 suffit (CSI R. 731-1, code de l'environnement R. 125-10).
- Le délai pour adopter les plans intercommunaux (PICS) a pris fin le 25/11/2026. Douze intercommunalités ont au moins une commune dans le 66 (calcul de l'étude, geo.api.gouv.fr).
- La base nationale GASPAR ne référence un DICRIM que pour **128 communes sur 226**, dont **7 seulement datés de 2022 ou après**, alors que la révision est due tous les cinq ans. Corrigé au contrôle : GASPAR sous-estime. Le [DDRM, édition 2023](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/47803/364931/file/Rapport+DDRM66+-+2024-11-06.pdf) compte **156 communes avec DICRIM et 149 avec PCS** (§ 2.2).

Quatre points corrigent ou précisent le cahier des charges de départ :

1. **Le service de prévision des crues du 66 est le SPC Méditerranée Ouest** (DREAL Occitanie), pas « Méditerranée Est », qui couvre le littoral de Provence-Alpes-Côte d'Azur à l'est du Rhône et la Corse. Sources : territoire 21 de Vigicrues, règlement du SPC de septembre 2024, schéma de bassin de septembre 2025.
2. **Le texte en vigueur sur les PCS et PICS n'est plus celui de 2022.** Les articles R. 731-1 à D. 731-14 ont une version applicable depuis le 14/02/2025 (décret n° 2025-126 du 12/02/2025 pour les exercices). Le décret 2022-907 n'a pas pu être ouvert : ne citer que les articles du code.
3. **Le maire ne déclenche pas FR-Alert.** Les opérateurs diffusent ces messages à la demande du Premier ministre ou du préfet (CPCE D. 98-8-7). Le maire garde ses propres moyens d'alerte (CSI R. 732-22).
4. **Il n'existe pas d'homologation nationale d'un simulateur de crise dans les textes lus.** « Homologué » a un sens précis en cybersécurité : c'est la décision de l'autorité publique qui accepte les risques d'un système d'information. Ne jamais écrire « homologué » ou « agréé ».

## 2. Données

### 2.1 Tableau

| Nom | Producteur | Accès exact | Format | Résolution | Couverture du 66 | Date | Licence | Test du 29/12/2026 |
|---|---|---|---|---|---|---|---|---|
| DICRIM par commune | Ministère, BRGM (GASPAR) | `https://georisques.gouv.fr/api/v1/gaspar/dicrim?code_insee=66136` (10 codes par appel) | JSON | commune, année | 128 communes sur 226 | années 1900 (9 valeurs fausses) à 2024 | Licence Ouverte | 200, les 226 communes interrogées ; CORS ouvert |
| Risques recensés par commune | idem | `https://georisques.gouv.fr/api/v1/gaspar/risques?code_insee=66038` | JSON | commune | oui | non indiquée | idem | 200 |
| Plans de prévention (PPRN) | idem | `https://georisques.gouv.fr/api/v1/gaspar/pprn?codeInsee=66038` | JSON | commune | oui | continue | idem | 200, renvoie le plan inondation de Canohès |
| Arrêtés de catastrophe naturelle | idem | `https://georisques.gouv.fr/api/v1/gaspar/catnat?code_insee=66038` | JSON | commune | oui | continue | idem | 200, 14 lignes pour Canohès |
| TRI par commune | idem | `https://georisques.gouv.fr/api/v1/gaspar/tri?code_insee=66136` | JSON | commune | **non** | sans objet | idem | 200 mais vide, même pour Perpignan : ne pas utiliser |
| Rapport de risques officiel | idem | `https://georisques.gouv.fr/api/v1/rapport_pdf?code_insee=66038` | PDF | commune ou adresse | oui | du jour | idem | 200, 1,25 Mo ; porte la mention « délivré à titre informatif » |
| Vigilance crues par tronçon | Vigicrues (SCHAPI, SPC) | `https://www.vigicrues.gouv.fr/services/InfoVigiCru.geojson` (corrigé au contrôle : l'adresse avec `/1/` répond 302 vers celle-ci) | GeoJSON | tronçon | Agly, Têt, Réart, Tech | temps réel | Licence Ouverte 2.0 | 200, 1,09 Mo ; pas de CORS, donc appel par un serveur |
| Territoire du SPC | idem | `https://www.vigicrues.gouv.fr/services/TerEntVigiCru.json?CdEntVigiCru=21&TypEntVigiCru=5` (corrigé au contrôle : l'adresse avec `/v1.1/` répond 302 vers celle-ci) | JSON | territoire | oui | temps réel | idem | 200 ; l'ancienne route `/services/1/` donne 404 |
| Règlement du SPC Méditerranée Ouest | DREAL Occitanie | `https://www.vigicrues.gouv.fr/uploads/RIC/RIC_SPC_MO.pdf` | PDF, 18,7 Mo, 117 p. | commune, station | 89 communes en vigilance, 43 en Vigicrues Flash | septembre 2024 | idem | 200, lu |
| Schéma de prévision des crues Rhône-Méditerranée | DREAL de bassin | `https://www.vigicrues.gouv.fr/uploads/SDPC/SDPC_Rhone-Mediterranee.pdf` | PDF, 26,2 Mo, 90 p. | station | oui | septembre 2025 | idem | 200, lu en partie |
| Bilan 2025 de la vigilance crues | Vigicrues | `https://www.vigicrues.gouv.fr/uploads/bilan_annuel_vigilance.pdf` | PDF, 24 p. | France | non détaillée | juillet 2026 | idem | 200, lu |
| Carte APIC et Vigicrues Flash | Météo-France, Vigicrues | `https://apic-vigicruesflash.fr/?mode=vf&area=fr` | page web | commune | 43 communes | temps réel | conditions propres au site | 200 ; aucun flux de données ouvert trouvé |
| DDRM 66 | Préfecture | `https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/47803/364931/file/Rapport+DDRM66+-+2024-11-06.pdf` | PDF, 10,2 Mo, 190 p. | commune | oui | « édition 2023 », fichier créé le 09/09/2024 | non vérifiée | corrigé au contrôle : **200**, document public ; lus au contrôle le tableau DICRIM et PCS (à partir de la p. 13) et quelques passages |
| SDACR 66, 2023-2028 | SDIS 66 | `https://www.sdis66.fr/nous-connaitre/organisation/sdacr-2023-2028/` | page web | département | oui | 2023-2028 | non vérifiée | 200 ; le document lui-même n'a pas été trouvé dans la page |
| Base LEGI | DILA | `https://echanges.dila.gouv.fr/OPENDATA/LEGI/` | XML | article | sans objet | quotidienne | Licence Ouverte | 200 ; archive de 1,2 Go non téléchargée |

### 2.2 Pièges constatés

- **Géorisques ferme préventivement.** Son bandeau annonce une fermeture du 24 au 27 décembre et du 31 décembre au 3 janvier, à cause d'un « niveau de menace informatique très élevé ». Un outil présenté à une commune doit donc fonctionner avec une copie locale datée.
- **L'année « 1900 » dans la table des DICRIM est une valeur par défaut.** Elle touche 9 communes, dont Canohès. Afficher « date inconnue », jamais « 1900 ».
- **Une absence dans GASPAR ne prouve pas l'absence de document** : la base dépend de ce que les services y saisissent. Dire « non référencé », jamais « la commune n'a pas fait son DICRIM ».
- Aucune route de l'API ne donne les PCS (`/gaspar/pcs` : 404). Corrigé au contrôle : l'état des PCS est public, dans le tableau « Risques technologiques et particuliers – DICRIM – PCS » du [DDRM](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/47803/364931/file/Rapport+DDRM66+-+2024-11-06.pdf), à partir de la p. 13. Comptage automatique du tableau, contrôlé à l'œil sur la p. 13 : 156 communes ont un DICRIM, 149 un PCS, 138 les deux, 59 ni l'un ni l'autre. Les 77 communes sans PCS totalisent 30 588 habitants. Canohès a les deux.
- Ajouté au contrôle : 41 communes ont un DICRIM dans le DDRM et pas dans GASPAR, 13 sont dans le cas inverse. Croiser les deux sources. L'état est celui de l'édition 2023 : écrire « non signalé dans le DDRM 2023 », jamais « n'a pas de PCS ». L'état à fin 2026 reste à demander à la préfecture.

### 2.3 Qui surveille quoi dans le 66 (calcul de l'étude, annexes 8 et 9 du règlement du SPC)

| Situation | Communes |
|---|---|
| Vigilance crues (tronçons Agly, Têt, Réart et Tech) | 89 |
| Vigicrues Flash | 43 |
| Au moins un des deux | 107 |
| **Aucun des deux** | **119 communes, 74 091 habitants** |

Canohès est dans la liste Vigicrues Flash, pas dans celle de la vigilance crues. Les 119 communes restent couvertes par APIC (pluies intenses), que Météo-France propose à toutes les communes de l'Hexagone.

## 3. Méthode : obligations, valeurs et règles à coder

### 3.1 Plans et documents

| Document | Qui | Contenu utile à l'outil | Délai | Source |
|---|---|---|---|---|
| **PCS** | maire | analyse des risques, enjeux, alerte, poste de commandement, moyens | élaboration 2 ans après la notification du préfet ; révision 5 ans au plus ; exercice 5 ans au plus | CSI L. 731-3, R. 731-1 à R. 731-8 |
| **PICS** | président de l'intercommunalité et maires | risques simultanés, moyens mutualisés, continuité des services | 5 ans après la loi du 25/11/2021 | CSI L. 731-4, loi 2021-1520 art. 11 III |
| **Exercice** | commune ou intercommunalité | situations « proches de la réalité au regard des risques présents sur le territoire » ; retour d'expérience obligatoire | 5 ans ; un événement réel avec retour d'expérience en tient lieu | CSI D. 731-9 à D. 731-13 |
| **DICRIM** | maire | reprend l'information du préfet, mesures et consignes | révision 5 ans ; communication au public tous les 2 ans | code env. R. 125-13 |
| **DDRM** | préfet | liste des communes exposées, risques, événements connus | révision 5 ans | code env. R. 125-12 |
| **SDACR** | préfet, préparé par le SDIS | inventaire des risques et objectifs de couverture des secours, dont les feux de végétation | révision 5 ans | CGCT L. 1424-7 |
| **État des risques (IAL)** | vendeur ou bailleur | zonages officiels à la parcelle | moins de 6 mois à la première visite | code env. L. 125-5 (modifié par la loi 2026-1158 du 11/12/2026), R. 125-24 et R. 125-25 |

À savoir aussi :

- L'analyse des risques du PCS s'appuie sur le DDRM, les PPR, les plans particuliers d'intervention et les cartes officielles d'inondation (R. 731-1). Un simulateur vient en complément de ces documents et ne peut pas les remplacer.
- La commune qui participe à un exercice intercommunal remplit sa propre obligation (D. 731-10).
- La loi 2026-791 du 16/08/2026 crée une déclaration de domicile en mairie, dont la finalité « exclusive » est la préparation des plans et l'alerte (CSI L. 731-3-1). Ces données ne peuvent pas alimenter un produit tiers (analyse).

### 3.2 Qui décide pendant la crise

| Acteur | Rôle | Source |
|---|---|---|
| Maire | prévient les fléaux et organise les secours ; en danger grave, prescrit les mesures et informe le préfet | CGCT L. 2212-2 5°, L. 2212-4 |
| Maire ou préfet | direction des opérations de secours, selon leurs pouvoirs de police | CSI L. 742-1 |
| Préfet | prend la direction si les conséquences dépassent les limites ou les capacités d'une commune ; déclenche Orsec | CSI L. 742-2 |
| Commandant des opérations de secours | met en œuvre les moyens sous l'autorité du directeur des opérations | CGCT L. 1424-4 |
| État (SCHAPI, SPC) | surveille, prévoit et informe sur les crues | code env. L. 564-1, R. 564-1 à R. 564-3 |
| Référent départemental inondation (DDTM) | conseille le préfet, traduit les prévisions en conséquences | règlement du SPC, § 3.3.3 |
| Syndicats de bassin | dispositifs locaux, sous leur responsabilité et en cohérence avec l'État | code env. L. 564-2 |

L'interlocuteur technique d'une présentation est donc la mission de référent inondation de la DDTM 66, avec le SPC Méditerranée Ouest, avant toute démarche vers les élus.

### 3.3 Les services d'alerte officiels et leurs limites

- **Vigilance crues** : quatre couleurs, risque sur 24 h, publication à 10 h et 16 h, plus souvent si besoin. Le choix de la couleur relève du SCHAPI.
- **Vigicrues Flash** : calcul automatique toutes les 15 min à partir des pluies radar ; avertissement valable 6 h. Le cours d'eau doit avoir un bassin d'au moins 10 km², réagir en 1 h 30 ou plus, et être peu influencé par les barrages, la neige ou le karst. La notice officielle avertit d'un « risque d'avertissement tardif par rapport à la crue ».
- **APIC** : pluies de durée de retour 10 ans (« intense ») ou 50 ans (« très intense »), sur 1 à 24 h, maille de 1 km, toutes les 15 min.
- **FR-Alert** : message aux téléphones d'une zone, sur demande du Premier ministre ou du préfet (CPCE L. 33-1 f bis, D. 98-8-7). Le site fr-alert.gouv.fr n'a pas pu être lu (certificat incomplet).

**Mesure de fiabilité à garder en tête.** En 2025, la vigilance crues, faite par des experts avec des données en temps réel, a eu 12,7 % de fausses alarmes, 0,50 % de non-détections et 92,7 % d'anticipations supérieures à 6 h. En 2022, les fausses alarmes étaient à 25,6 %. L'outil doit publier ses propres écarts de la même façon, et n'annoncer aucun taux qui n'a pas été mesuré. Ces taux officiels portent sur des couleurs de tronçon ; ils ne se comparent pas à un écart de hauteur d'eau.

### 3.4 Classes d'aléa à reprendre telles quelles

Débordement et submersion, plans de prévention (arrêté du 05/07/2019, art. 2) :

| Hauteur d'eau | Dynamique lente | Moyenne | Rapide |
|---|---|---|---|
| moins de 0,5 m | faible | modéré | fort (modéré possible si la hauteur est extrêmement faible) |
| 0,5 à 1 m | modéré | modéré | fort |
| 1 à 2 m | fort | fort | très fort |
| plus de 2 m | très fort | très fort | très fort |

- L'aléa de référence est le plus fort événement connu et documenté, ou la crue centennale si elle est plus forte (R. 562-11-3).
- L'arrêté ne chiffre pas la limite entre « lente » et « rapide ». Tout seuil de vitesse codé dans l'outil est un choix à afficher comme tel.
- Cartes de crise du SPC : 0 à 0,5 m, 0,5 à 1 m, 1 à 1,5 m, 1,5 à 2 m, plus de 2 m. Utiliser ces classes pour l'exercice, celles de l'arrêté pour parler d'urbanisme.
- Ne jamais écrire « zone rouge » ou « zone bleue » pour un résultat calculé : ce vocabulaire est celui du zonage réglementaire (analyse).

### 3.5 Responsabilité (analyse, à faire valider)

- Le maire et le préfet restent seuls décideurs. Pour eux, la faute pénale d'imprudence s'apprécie selon leurs missions, leurs compétences et leurs moyens (code pénal 121-3 ; CSI L. 721-2 ajoute l'urgence et les informations disponibles). Un outil qui affiche à tort « hors d'eau » peut donc peser dans leur dossier.
- L'éditeur répond de sa faute et de sa négligence (code civil 1240 et 1241). Un produit est jugé défectueux s'il n'offre pas la sécurité attendue, en tenant compte « de la présentation du produit » et « de l'usage qui peut en être raisonnablement attendu » (1245-3). Les mots de la page de vente entrent donc en compte. L'application de ce régime à un logiciel en ligne est non vérifiée.
- Un avertissement réduit le risque de méprise. Il ne supprime pas la responsabilité.
- Une fausse information « faisant croire à un sinistre et de nature à provoquer l'intervention inutile des secours » est punie de 2 ans de prison et 30 000 € d'amende (code pénal 322-14). Une capture d'écran réaliste peut circuler hors contexte : **chaque image exportée doit porter « SIMULATION » incrusté dans l'image**. Par précaution, ne pas diffuser le signal national d'alerte ni imiter un message FR-Alert.

### 3.6 Informations sensibles

La règle de base est dans l'article même qui fonde le droit à l'information : ne peuvent être mis à disposition du public les éléments « de nature à faciliter des actes susceptibles de porter atteinte à la santé, la sécurité et la salubrité publiques » (code env. L. 125-2 I). S'y ajoutent le CRPA (L. 311-5 2° d) et l'instruction du 06/11/2017 sur les sites Seveso.

| Contenu | Version publique | Version réservée à la commune |
|---|---|---|
| Périmètre de plan particulier d'intervention, cartes d'aléa agrégées, description générale d'un site | oui, source citée ; les plans mis à disposition du public sont déjà expurgés (CSI R. 741-31) | oui |
| Carte par phénomène dangereux, substances nommées, quantités, plan de site | non | non, sauf accord écrit de la préfecture |
| Point faible d'une digue, d'un barrage, d'un réseau ; choix libre d'un point de rupture | non | non, sauf accord du gestionnaire et du préfet |
| Onde de rupture de barrage | seulement ce que la préfecture a publié | selon accord |
| PCS | la version consultable, sans donnée personnelle ni information nuisant à la sécurité (CSI R. 731-8 V) | selon la commune |

Le cumul de données ouvertes peut devenir sensible, par exemple un ouvrage, son seuil de défaillance et la population en aval. La décision revient au préfet, pas à l'éditeur.

### 3.7 Données personnelles

- **Règle de conception : aucune donnée personnelle dans l'outil public.** Pas de compte, pas d'adresse envoyée au serveur : la recherche se fait dans le navigateur.
- L'adresse IP est une donnée personnelle (CNIL). Journaux techniques : 6 mois à 1 an selon la recommandation CNIL.
- Mesure d'audience sans consentement possible sous conditions : traceurs limités à 13 mois, données à 25 mois.
- **Ne jamais importer le registre des personnes âgées ou handicapées** (CASF L. 121-6-1). Seuls les agents habilités y ont accès, et sa diffusion est sanctionnée par le code pénal (226-16 à 226-24).
- Population : rester au carreau de 200 m ou à la commune. Un dommage affiché maison par maison peut désigner un foyer ; à éviter en version publique (analyse).
- Si une commune utilise des comptes : contrat de sous-traitance (RGPD art. 28), registre (30), sécurité (32), et examen du besoin d'analyse d'impact (35).

### 3.8 Accessibilité, hébergement, sécurité

- **RGAA** : l'obligation vise les personnes publiques, leurs délégataires et les entreprises au-dessus de 250 M€ de chiffre d'affaires en France. Dès qu'une commune met l'outil en ligne pour ses habitants, elle est concernée.
- Les cartes en ligne sont exemptées, sauf les cartes de localisation ou d'itinéraire, dont l'information essentielle doit exister sous forme accessible. Tout le reste (menus, textes, tableaux, PDF) reste soumis. Prévoir pour chaque scénario un **tableau et un résumé texte équivalents à la vue 3D**, un usage complet au clavier, des couleurs doublées d'un libellé et un mode sans animation.
- Version en vigueur : RGAA 4.1.2. La version 5 était annoncée pour fin 2026 ; sa sortie n'a pas été constatée. Une déclaration d'accessibilité se refait au plus tard après 3 ans.
- **Référentiel général de sécurité** : il s'impose aux téléservices des autorités administratives, communes comprises. L'homologation de sécurité est prononcée par la commune, pas par l'éditeur. L'ANSSI fournit un guide et l'outil gratuit MonServiceSécurisé.
- **Hébergement** : la doctrine de l'État n'exige SecNumCloud que pour des données d'une sensibilité particulière. Elle s'adresse aux administrations de l'État ; son effet sur une commune est non vérifié. Pour un outil sans donnée personnelle ni sensible, un hébergement dans l'Union européenne suffit (analyse). Les règles nées de NIS 2 pour les communes sont non vérifiées.
- **Continuité** : une version hors ligne est nécessaire. En crise, le réseau et les sites de l'État peuvent manquer.

### 3.9 Marchés publics (commune ou intercommunalité, services, montants hors taxes)

| Valeur estimée du besoin | Règle |
|---|---|
| moins de 60 000 € | sans publicité ni mise en concurrence ; offre pertinente, bon usage de l'argent public, pas toujours le même fournisseur (R. 2122-8) |
| moins de 100 000 € | idem si le service est **innovant**, à justifier (R. 2122-9-1, L. 2172-3) |
| 60 000 à 89 999,99 € | procédure adaptée, publicité libre ou adaptée |
| 90 000 à 215 999,99 € | procédure adaptée, publicité au BOAMP ou dans un journal d'annonces légales |
| 216 000 € et plus | procédure formalisée, publicité nationale et européenne |

Source : fiche officielle vérifiée le 21/08/2026 et code consolidé au 25/12/2026. Ces seuils changent souvent : les relire avant chaque offre.

### 3.10 Mentions à afficher (textes proposés)

**Bandeau permanent.** « Simulation pour l'exercice et l'information. Ce n'est ni une alerte, ni une prévision, ni un document réglementaire. En cas de danger, suivez les consignes du maire et du préfet et appelez le 18 ou le 112. »

**Fiche de chaque scénario.** Nom, date et auteur ; source et date de chaque donnée ; version du modèle ; hypothèses (pluie, débit, vent, ouvrages supposés intacts ou non) ; ce que le calcul ignore ; niveau de validation (non validé, comparé à la carte officielle, comparé à un événement réel) ; écart constaté.

**À côté de toute zone vide.** « Zone non étudiée » ou « pas d'eau dans ce scénario ». Jamais « sans risque ». Le site officiel fait de même : « La disparition de la couleur pour votre commune ne signifie pas la fin du risque de débordement. »

**Sources.** Nom du producteur et date de mise à jour (Licence Ouverte 2.0). La même licence interdit de donner un caractère officiel à la réutilisation ou de suggérer une caution publique : pas de Marianne, pas de logo de préfecture, pas de charte graphique de l'État.

### 3.11 Traçabilité

Conserver pour chaque calcul : identifiant, date, version du code, empreinte des fichiers d'entrée, paramètres, résultat. Le même scénario relancé doit donner le même résultat. Le journal d'un exercice (injections, décisions, heures) s'exporte pour alimenter le retour d'expérience de D. 731-12.

## 4. Cas de validation

### 4.1 Contrôles faits le 29/12/2026

| Contrôle | Résultat |
|---|---|
| Quel SPC pour le 66 ? | Méditerranée Ouest : page du territoire 21, API et règlement concordent |
| DICRIM des 226 communes | 128 référencés dans GASPAR ; 9 dates fausses ; 2023 : 5 ; 2024 : 2 ; plus gros lot en 2014 (47) ; 156 dans le DDRM, édition 2023 (ajouté au contrôle) |
| Canohès | plan inondation présent dans GASPAR, zone sismique 3, Vigicrues Flash oui, vigilance crues non, DICRIM daté « 1900 » |
| API TRI | vide pour Canohès et pour Perpignan, pourtant dans un TRI : la route est inutilisable |
| Seuils de marché | fiche officielle et code consolidé concordent (60 000 €) |

### 4.2 Conditions à remplir avant une présentation à une autorité

Ces critères sont un choix de l'étude. Aucun texte lu ne fixe de seuil de validation pour un simulateur.

1. **Classes** : les 12 cases du tableau du § 3.4 sont testées automatiquement, avec les valeurs limites 0,5, 1 et 2 m.
2. **Carte officielle** : emprise et hauteurs comparées à la carte TRI ou au PPRI ; l'écart est affiché dans l'outil.
3. **Événement réel** : crue de janvier 2020 puis Agly 1999, avec les critères de `methode-inondation.md` (erreur médiane sous 30 cm, 80 % des repères à moins de 80 cm), sans retoucher les paramètres entre les deux.
4. **Erreurs dangereuses** : compter à part les endroits réellement inondés que l'outil montre secs. L'État juge lui-même qu'« une fausse alarme est préférable à une non-détection ».
5. **Sensibilité** : au moins trois jeux d'hypothèses par scénario, affichés en fourchette.
6. **Relecture extérieure** : avis écrit de la DDTM (référent inondation), du SPC, du syndicat de bassin et du SDIS, chacun sur sa partie.
7. **Exercice d'essai** : une commune volontaire, un scénario, un retour d'expérience. On juge l'utilité avant de parler de vente.

## 5. Limites et ce qu'il ne faut pas affirmer

**Ce que l'outil peut dire**

- « Aide à préparer un exercice de PCS ou de PICS. »
- « Illustre des scénarios à partir de données publiques citées et datées. »
- « Support pour les actions de communication prévues tous les deux ans. »
- « Écart mesuré sur tel événement : tant de centimètres. »

**Ce qu'il ne doit jamais dire**

- « Homologué », « certifié », « agréé », « conforme à la loi Matras », « validé par la préfecture » sans écrit.
- « Rend la commune conforme » : la conformité vient de l'arrêté du maire, de l'exercice et du retour d'expérience.
- « Prévoit », « alerte », « temps réel », « vous avez X minutes ».
- « Votre maison est hors zone », ou tout document ressemblant à un état des risques. Renvoyer vers Géorisques.
- « Remplace Vigicrues, APIC, FR-Alert, le PPRI ou le DDRM. »
- « La commune X n'a pas de PCS » ou « pas de DICRIM » sur la seule foi de GASPAR ou du DDRM de 2023.

**Ce que cette étude n'a pas pu établir**

- Contenu du SDACR 66 : non lu. Le DDRM 66 est accessible (corrigé au contrôle), mais n'a été lu qu'en partie.
- Nombre de PCS à fin 2026 : non vérifié ; 149 dans le DDRM, édition 2023. Nombre de PICS adoptés : non vérifié.
- Texte d'origine du décret 2022-907, arrêté technique de FR-Alert, règles NIS 2 pour les communes, statut d'un logiciel au regard des produits défectueux : non vérifiés.
- Doctrine du ministère de l'Intérieur sur les exercices : site inaccessible aux requêtes (403).
- Cerema : seule la page d'offre sur les inondations a été lue. Elle confirme un appui à la préparation de crise, sans critère de validation. L'outil public OSIRIS-Inondation était injoignable (503) ; à examiner, car il peut couvrir une partie du besoin.
- Les formules à éviter ci-dessus et les mentions du § 3.10 sont des propositions. Un juriste doit les relire.

## 6. Cas d'usage

1. **Préparer et jouer l'exercice quinquennal** d'une commune ou d'une intercommunalité : scénario local, injections horodatées, journal exporté pour le retour d'expérience. C'est l'usage le plus solide, car il répond à une obligation et ne touche pas à la décision réelle.
2. **Réunion publique ou scolaire** : montrer un événement passé et les consignes, en appui des actions de communication dues tous les deux ans et de la journée nationale de la résilience (CSI R. 731-15).
3. **Réviser l'analyse des risques d'un PCS ou d'un PICS** : visualiser les risques simultanés entre communes voisines, avec les cartes officielles en premier plan et la simulation en complément.
4. **Informer les 119 communes sans vigilance crues ni Vigicrues Flash** : expliquer ce qui n'est pas surveillé chez elles, et les renvoyer vers l'abonnement APIC et le syndicat de bassin.

Ordre conseillé : version publique sans donnée sensible, essai avec une commune volontaire, avis de la DDTM et du SPC, puis version réservée.

## 7. Sources

**Lois, décrets, arrêtés (AIDA, Ineris), tous ouverts en 200**

- Loi 2021-1520 du 25/11/2021, art. 10, 11 et 13 : https://aida.ineris.fr/reglementation/loi-ndeg-2021-1520-251121-visant-a-consolider-modele-securite-civile-valoriser
- Décret 2023-881 du 15/09/2023, information préventive : https://aida.ineris.fr/reglementation/decret-ndeg-2023-881-150923-pris-lapplication-larticle-125-2-code-lenvironnement
- Décret 2023-284 du 18/04/2023, prévision des crues : https://aida.ineris.fr/reglementation/decret-ndeg-2023-284-180423-relatif-missions-surveillance-cours-deau-prevision-crues
- Décret 2022-1289 du 01/10/2022, information des acquéreurs et locataires : https://aida.ineris.fr/reglementation/decret-ndeg-2022-1289-011022-relatif-a-linformation-acquereurs-locataires-risques
- Arrêté du 05/07/2019, qualification de l'aléa : https://aida.ineris.fr/reglementation/arrete-050719-relatif-a-determination-qualification-representation-cartographique
- Instruction du 06/11/2017, informations sensibles : https://aida.ineris.fr/reglementation/instruction-gouvernement-061117-relative-a-mise-a-disposition-conditions-dacces
- Loi 2026-381 du 19/05/2026, prévention des inondations (lue ; elle ne modifie pas les règles du PCS) : https://aida.ineris.fr/reglementation/loi-ndeg-2026-381-190526-visant-a-soutenir-collectivites-territoriales-prevention

**Codes consolidés au 25/12/2026** (relais associatif des données Légifrance, réutilisation commerciale interdite par ce site ; à relire sur https://www.legifrance.gouv.fr)

- https://codes.droit.org/ : sécurité intérieure, collectivités territoriales, environnement, relations entre le public et l'administration, commande publique, postes et communications électroniques, action sociale, pénal, civil

**Prévision et alerte**

- Territoire Méditerranée Ouest : https://www.vigicrues.gouv.fr/territoire/21
- Règlement du SPC, schéma de bassin et bilan 2025 : adresses au § 2.1
- Documentation de l'API : https://www.vigicrues.gouv.fr/services/v1.1
- Notice Vigicrues Flash : https://apic-vigicruesflash.fr/static/doc/faq_vf.3ab4e7e6ab26.pdf
- Brochure APIC et Vigicrues Flash : https://apic-vigicruesflash.fr/static/doc/Brochure_APIC_Vigicrues_Flash.be58914e1d1a.pdf

**Information préventive**

- Obligations des communes : https://www.georisques.gouv.fr/agir-sur-mon-territoire/les-obligations-reglementaires-de-linformation-preventive
- Fermetures de Géorisques : https://www.georisques.gouv.fr/fonctionnalites-georisques-indisponibles
- État des risques (vérifié le 16/12/2026) : https://www.service-public.gouv.fr/particuliers/vosdroits/F12239

**Données, accessibilité, sécurité, achats**

- Licence Ouverte 2.0 : https://github.com/etalab/licence-ouverte/blob/master/LO.md
- CNIL, journalisation : https://www.cnil.fr/fr/la-cnil-publie-une-recommandation-relative-aux-mesures-de-journalisation
- CNIL, mesure d'audience : https://www.cnil.fr/fr/cookies-solutions-pour-les-outils-de-mesure-daudience
- CNIL, donnée personnelle : https://www.cnil.fr/fr/definition/donnee-personnelle
- CNIL, analyse d'impact : https://www.cnil.fr/fr/ce-quil-faut-savoir-sur-lanalyse-dimpact-relative-la-protection-des-donnees-aipd
- RGAA, champ d'application : https://accessibilite.numerique.gouv.fr/obligations/champ-application/
- RGAA 5, annonce du 02/03/2026 : https://design.numerique.gouv.fr/articles/2026-03-02-rgaa5/
- ANSSI, réglementation des collectivités (2020) : https://messervices.cyber.gouv.fr/guides/securite-numerique-des-collectivites-territoriales-lessentiel-de-la-reglementation
- ANSSI, homologation de sécurité : https://messervices.cyber.gouv.fr/guides/lhomologation-de-securite-des-systemes-dinformation
- Doctrine cloud de l'État : https://www.numerique.gouv.fr/offre-accompagnement/cloud-administrations/programme/
- Seuils des marchés publics (vérifié le 21/08/2026) : https://entreprendre.service-public.gouv.fr/vosdroits/F23371
- Cerema, risques d'inondation : https://www.cerema.fr/fr/activites/services/prevenir-risques-inondations
