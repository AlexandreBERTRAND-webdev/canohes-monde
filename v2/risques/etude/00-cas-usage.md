# Cas d'usage de l'outil Risques 66 : liste classée

Synthèse du 29/12/2026, tirée des 30 notes de ce dossier. Leurs quelque 157 cas d'usage se recoupent beaucoup : il en reste 64, répartis en trois niveaux.

- **Niveau 1** : faisable maintenant avec des données ouvertes (cas 1 à 27).
- **Niveau 2** : faisable si quelqu'un fournit une donnée ou un accord ; le détenteur est nommé (cas 28 à 47).
- **Niveau 3** : pas crédible, à refuser (cas 48 à 64).

Dans chaque niveau, les cas sont rangés du plus convaincant au moins convaincant. Quatre critères ont servi : la décision appartient vraiment à celui qui regarde l'écran, la donnée a été testée, le résultat peut être contrôlé, rien n'est utilisé pendant une crise réelle. Ce classement est un jugement tiré des notes. **Aucune mairie n'a encore été interrogée.**

Les noms entre parenthèses renvoient aux notes où les données et les chiffres sont sourcés. Le § 6 dit ce qui a été rouvert pour cette synthèse. « Existe » décrit le code lu ce jour, sans que l'outil ait été relancé.

## 1. Les quatre cas à montrer en premier à une mairie

| Cas | Pourquoi il convainc | Ce qu'il faut avouer |
|---|---|---|
| **1. Compter les enjeux du plan communal de sauvegarde (PCS)** | Le code de la sécurité intérieure demande au PCS d'identifier les enjeux (R. 731-2). À Argelès, la chambre régionale des comptes a constaté en 2023 qu'il n'y avait « pas de recensement précis des populations concernées ». Elle l'a fait elle-même en croisant les carreaux INSEE de 200 m et la carte des risques forts, ce que fait aussi l'outil | Les hauteurs d'eau officielles ne couvrent que 51 communes. Le calcul retrouve le total de l'État pour la crue rare (98 857 habitants contre 99 254) et échoue de 18 % sur la crue moyenne |
| **2. Jouer l'exercice d'une petite commune** | Un exercice est dû au moins tous les cinq ans (L. 731-3), suivi d'un retour d'expérience (D. 731-12). 117 communes sur 226 ont moins de 500 habitants. L'outil fournit un scénario local et une trace écrite, sans toucher à une vraie crise | Le journal d'exercice n'est pas encore construit. Le déroulé doit être relu par le SDIS ou la préfecture |
| **3. Voir qui perd l'accès quand une route est coupée** | Fermer un passage est une décision que le maire prend lui-même. Dans l'arc méditerranéen, de 1980 à 2020, 50 des 115 décès par inondation liés à un véhicule ont eu lieu en tentant de franchir un pont ou un gué. Le résultat est un écart avant et après, plus solide qu'un temps absolu | Deux défauts du réseau routier sont à corriger avant (§ 5). Les gués communaux sont à saisir avec la mairie |
| **4. Réunion publique et DICRIM** | L'écran part de la carte de l'État, donc la mairie n'a pas à défendre notre calcul. La commune doit mener des actions de communication tous les deux ans. À Saint-Cyprien, la première recommandation de la chambre régionale est de renforcer l'information de la population sur les risques naturels | Aucune carte officielle ne donne d'heure d'arrivée de l'eau. Une zone sans couleur n'est pas une zone sans risque |

Ils s'enchaînent sur une seule commune et un seul scénario : la carte officielle, les habitants concernés, la route coupée, puis la question « que faites-vous maintenant ? ». Ils partagent les mêmes données, servent à une commune de 300 habitants comme à une ville, et aucun ne demande au maire de croire une prévision.

**Choix de la commune.** Prendre une commune couverte par la carte des hauteurs d'eau du TRI et dotée de repères de crue nivelés. Canohès n'a pas de zone TRI : elle convient mal pour une première démonstration de crue.

**Remplaçants selon la commune** : le débroussaillement (cas 5) en commune forestière, les campings (cas 6) et la submersion (cas 12) sur la côte, la neige et l'isolement (cas 16) en montagne.

**Ne pas commencer par** l'aspect réaliste, un feu qui « arrive » à une heure donnée, un coût en euros ou une rupture de digue. Ne pas annoncer non plus « le premier simulateur 3D » : ForeFire est gratuit et calcule déjà des feux dans le 66 (`outils-existants`).

## 2. Niveau 1 : faisable maintenant avec les données ouvertes

### 1. Compter les enjeux du PCS (à montrer en premier)
- **Qui** : maire, secrétaire de mairie, chargé de prévention de l'intercommunalité.
- **Décision** : quels quartiers évacuer d'abord, combien de places d'accueil prévoir.
- **Données** : carreaux INSEE de 200 m, bâti IGN, hauteurs du TRI (51 communes) ou emprise naturelle des crues (213 communes, sans hauteur), écoles, campings (`population-enjeux`, `inondation-officiel`).
- **Écran** : une page par scénario avec habitants, logements, établissements par type, fourchette et date des sources. Le bilan et la fiche imprimable existent ; la fourchette sur les habitants d'une crue manque.
- **Limite** : on compte des habitants à leur domicile, ni des sinistrés ni des vacanciers. Écrire « entre 1 050 et 1 550 » et « moins de 20 ». Le registre des personnes vulnérables n'entre jamais dans l'outil.

### 2. Jouer l'exercice d'une petite commune (à montrer en premier)
- **Qui** : maire, adjoints, secrétaire, correspondant incendie et secours.
- **Décision** : quand activer le PCS, qui prévenir, quelle salle ouvrir.
- **Données** : un scénario local ; le PCS et les moyens, apportés et saisis par la commune (`usages-communes`, `reglementaire-autorites`).
- **Écran** : chronologie d'événements horodatés, carte 3D, bouton « décision prise », journal exporté pour le retour d'expérience. À construire ; les scénarios et la frise existent.
- **Limite** : mention « exercice » sur chaque image. La cohérence du déroulé dépend d'une relecture par les secours.

### 3. Voir qui perd l'accès quand une route est coupée (à montrer en premier)
- **Qui** : maire, police municipale, services techniques, Département.
- **Décision** : quoi fermer et dans quel ordre, où placer les agents, quel détour annoncer aux secours.
- **Données** : réseau routier IGN, zones inondables, centres de secours, hôpitaux (`routes-trafic`, `secours`).
- **Écran** : habitants coupés ou rallongés de plus de 5 et 15 minutes, avant et après fermeture. Existe pour une route fermée ; l'ordre de fermeture et la saisie des gués sont à construire.
- **Limite** : circulation fluide, donc temps minimaux. Les ponts ne sont pas jugés. Le réseau s'arrête au département, ce qui exagère l'isolement de la Cerdagne et du Capcir. La carte des points faibles reste réservée à la mairie.

### 4. Réunion publique et DICRIM (à montrer en premier)
- **Qui** : maire, syndicat de rivière, DDTM, associations.
- **Décision** : quoi montrer, quelles consignes répéter, quel quartier rencontrer.
- **Données** : carte officielle, un événement passé, comptes par quartier (`inondation-officiel`, `crues-historiques`, `ux-crise`).
- **Écran** : trois vues au plus, carte de l'État devant, coupe du terrain, mire graduée à 0,5, 1 et 2 m. Un mode présentation est à construire.
- **Limite** : hauteurs en classes, au 1/25 000. Notre simulation reste masquée par défaut et s'intitule « scénario indicatif ».

### 5. Débroussaillé ou pas
- **Qui** : maire, garde, propriétaires, syndicat forestier.
- **Décision** : quels secteurs contrôler et relancer d'abord.
- **Données** : végétation et relief IGN, zonage de l'obligation, arrêté préfectoral du 23/06/2025 (`incendie-modele`, `incendie-donnees`).
- **Écran** : même départ, même vent, abords des maisons nettoyés ou non, avec la fourchette. La case existe ; la comparaison côte à côte est à construire.
- **Limite** : on compare deux calculs du même modèle, encore non validé pour le 66. Aucune donnée ouverte ne dit si une parcelle est débroussaillée : ne jamais en désigner une.

### 6. Campings en août
- **Qui** : maire, exploitant, SDIS, office de tourisme.
- **Décision** : évacuer ou regrouper, à quelle heure, par où ; quelle affiche, dans quelles langues.
- **Données** : 173 campings et 32 634 emplacements (INSEE 2026), polygones IGN, routes, scénarios de feu et de crue (`population-enjeux`, `usages-communes`).
- **Écran** : le même camping en août et en novembre, avec un temps minimal de sortie en fourchette. À construire.
- **Limite** : une capacité n'est pas une présence. Le cahier de prescriptions du camping est à fournir par la mairie. Fiche individuelle réservée à l'exploitant et à la mairie.

### 7. Fiche des risques : ce qui existe et ce qui manque
- **Qui** : maire, secrétaire, bureau d'études, DDTM.
- **Décision** : quel document mettre à jour ou réclamer.
- **Données** : arrêtés CatNat, plans de prévention, sismicité, argiles 2026, radon, mouvements de terrain, installations classées, dossier départemental (DDRM) (`reglementaire-autorites`, `sols-avalanches`, `industriel-tmd`, `seisme-alea`).
- **Écran** : une page pour chacune des 226 communes, avec la date de chaque source et la mention « non étudié ». À construire.
- **Limite** : écrire « non signalé dans le DDRM 2023 », jamais « n'a pas de PCS ». Le site industriel se montre à l'échelle de la commune, sans zone d'effet.

### 8. Qui me prévient ?
- **Qui** : maire, service de prévision des crues, syndicats.
- **Décision** : quelle surveillance locale organiser là où l'État ne prévoit pas.
- **Données** : tronçons de Vigicrues, liste de Vigicrues Flash (`reglementaire-autorites`).
- **Écran** : une carte des communes avec le service qui les couvre et le lien d'abonnement. À construire.
- **Limite** : 119 communes (74 091 habitants) n'ont ni l'un ni l'autre, mais l'avertissement APIC sur les pluies intenses leur reste ouvert. Liste à faire confirmer par la DREAL.

### 9. Choisir les lieux d'accueil
- **Qui** : maire, préfecture, SDIS.
- **Décision** : quelle salle ouvrir, hors de l'eau, hors de la fumée et encore accessible.
- **Données** : 111 gymnases et salles polyvalentes de 400 m² et plus dans 67 communes, zones de crue, panache calculé avec un vent de ± 20° (`secours`, `fumees-air`).
- **Écran** : les salles qui restent utilisables pour chaque scénario, et leur nombre de places théorique. À construire.
- **Limite** : la surface déclarée ne dit ni le chauffage ni l'accord du maire. La fumée se donne en direction et en fréquence de passage, jamais en concentration.

### 10. Écoles : garder les élèves, retenir les parents
- **Qui** : maire, directeurs, parents délégués, transport scolaire.
- **Décision** : mettre à l'abri sur place, fixer le point où les parents attendent.
- **Données** : écoles et effectifs, zones inondables, routes d'accès (`population-enjeux`, `usages-communes`).
- **Écran** : l'accès à l'école à l'entrée et à la sortie, sous plusieurs scénarios. À construire.
- **Limite** : positions parfois fausses, à contrôler avec la mairie. Ne jamais présenter l'étage comme sûr par principe. Version réservée.

### 11. Former les élus
- **Qui** : conseillers municipaux, association des maires, Département.
- **Décision** : se répartir les rôles et repérer ce qui manque.
- **Données** : la fiche de la commune et le calendrier de ses obligations (`usages-communes`).
- **Écran** : parcours de 30 minutes suivi d'un mini-exercice. À construire.
- **Limite** : le PCS doit être présenté au conseil après son renouvellement (R. 731-3). Le parcours complète les formations existantes et ne remplace pas la lecture du plan.

### 12. Submersion : la mer aux quatre niveaux de l'État
- **Qui** : communes côtières, ports, Perpignan Méditerranée.
- **Décision** : secteurs à évacuer, accès aux plages à fermer.
- **Données** : niveaux de 1,30, 2,00, 2,40 et 2,80 m NGF, cartes du TRI (`submersion-trait-de-cote`).
- **Écran** : montée de la mer, habitants et surface à chaque niveau. Existe ; à 2,00 m, de Canet à Saint-Cyprien, l'outil retrouve 78 % de la carte de l'État.
- **Limite** : ni l'effet des vagues ni la rupture d'un cordon ne sont calculés dans le détail.

### 13. L'outil face à la réalité
- **Qui** : DDTM, SDIS, syndicats, université, élus sceptiques.
- **Décision** : quel crédit accorder à l'outil, et sur quel risque.
- **Données** : 524 repères de crue dans 57 communes, contours de feux réels, cartes du TRI (`crues-historiques`, `incendies-historiques`).
- **Écran** : observé et calculé côte à côte, échecs compris. Les écarts sont écrits dans les textes de contrôle ; la page est à construire.
- **Limite** : le bilan est inégal. En janvier 2020, l'écart médian aux repères est de 0,32 m, et un repère sur trois environ reste au sec dans le calcul. Le feu de Cerbère est un échec. 169 communes n'ont aucun repère.

### 14. Rejouer un feu réel pour discuter du moment d'alerter
- **Qui** : maires des Aspres et du Conflent, SDIS, préfecture.
- **Décision** : à quel moment prévenir, regrouper ou demander de l'aide.
- **Données** : Saint-André (14/08/2023), Trévillach (juillet 2026), vent horaire mesuré (`incendies-historiques`, `meteo-vent-pluie`).
- **Écran** : progression du feu avec les heures connues, puis arrêt sur image avant chaque décision. À construire.
- **Limite** : raconter le feu observé, sans faire croire que le modèle l'aurait prévu. Les heures fines du front manquent : à demander au SDIS 66.

### 15. Repères de crue et mémoire des feux
- **Qui** : maire, syndicat, école, association d'histoire.
- **Décision** : où poser un repère, quel événement raconter.
- **Données** : base nationale des repères, feux recensés depuis 1974 (`crues-historiques`, `incendies-historiques`).
- **Écran** : la hauteur d'eau connue placée sur la vue 3D, avec source et date ; la liste des feux de la commune. À construire.
- **Limite** : citer « © VIGICRUES » et la date. Pas d'usage commercial de la base des feux BDIFF avant une réponse écrite du ministère sur sa licence.

### 16. Tempête et neige en plaine
- **Qui** : maire, services techniques, écoles, communes de montagne.
- **Décision** : fermer parcs, marchés et chantiers ; quelles rues déneiger d'abord.
- **Données** : rafales de Klaus (2009) et de Nils (2026), hauteurs de neige de 1992 et 2010, jours de neige par altitude (`tempete-neige-grele`).
- **Écran** : exercice heure par heure à partir de mesures, et fiche d'altitude par hameau. À construire.
- **Limite** : la valeur vient d'une station, pas de la commune. Aucun seuil public ne dit quand une route ferme.

### 17. Sécheresse : comprendre la situation
- **Qui** : maire, service d'eau, agriculteurs.
- **Décision** : comment expliquer les restrictions, quand préparer un secours en eau.
- **Données** : VigiEau, nappes, humidité des sols, cours d'eau à sec (`canicule-secheresse-eau`).
- **Écran** : une page par commune, et les années 2022 à 2025 rejouées avec pluie, sol, nappe et arrêtés. À construire.
- **Limite** : « crise » désigne un niveau de restriction et ne dit rien du robinet. VigiEau contient des écarts avec les arrêtés, qui seuls font foi.

### 18. Climat de la commune en 2030, 2050 et 2100
- **Qui** : élus, service d'urbanisme, porteur d'un dossier de subvention.
- **Décision** : quelle marge prendre dans un plan ou un ouvrage.
- **Données** : 17 indicateurs de Climadiag pour les 226 communes, trajectoire officielle de réchauffement (`climat-futur`).
- **Écran** : dix chiffres avec fourchette, puis un curseur sur la mer, la pluie et les jours à risque de feu. À construire.
- **Limite** : la hausse des pluies extrêmes va de −5 à +35 % et rien n'est établi pour les crues centennales. La licence des indicateurs feu et mer est à clarifier avec Météo-France.

### 19. Séisme : dimensionner le relogement
- **Qui** : préfecture, intercommunalité, communes de Cerdagne, du Conflent et des Fenouillèdes.
- **Décision** : combien de personnes reloger, quels quartiers reconnaître d'abord.
- **Données** : âge du bâti (INSEE), équation d'intensité publiée pour la France, méthode employée par le BRGM (`seisme-alea`, `seisme-bati`).
- **Écran** : intensité et logements inutilisables en fourchette, pour 1996, 1428 ou un séisme choisi. Existe.
- **Limite** : un demi-degré d'intensité double à peu près le résultat. Jamais de maison, de date ni de victimes. Relecture par un sismologue avant tout usage officiel.

### 20. Qui perd le courant en restant au sec
- **Qui** : maire, préfecture.
- **Décision** : combien de personnes informer et héberger hors de la zone inondée.
- **Données** : postes et lignes basse tension publiés par Enedis, cartes du TRI (`reseaux-cascade`).
- **Écran** : un total par commune, en fourchette, calculé à l'avance. À construire.
- **Limite** : pour la crue moyenne, l'ensemble des habitants privés de courant va de 21 200 à 95 100. Rien n'est validé localement. Aucune position ni liste de postes ne doit atteindre le navigateur.

### 21. Chantiers : comparer deux organisations
- **Qui** : services techniques, gestionnaires de voirie, police municipale.
- **Décision** : fermer trois semaines ou alterner huit semaines, à quelle saison.
- **Données** : chantier saisi par la mairie, réseau IGN, comptages du Département, horaires de bus, écoles (`chantiers-publics`).
- **Écran** : détour, habitants touchés, et alerte si la déviation passe en zone inondable. Le détour existe ; bus, trafic et calendrier manquent.
- **Limite** : la base nationale DiaLog ne contient que 3 arrêtés du 66, donc tout se saisit. Pas de bouchons, pas d'heure d'arrivée des secours.

### 22. Dossier de subvention
- **Qui** : maire, secrétaire, intercommunalité.
- **Décision** : demander quoi, à qui, seul ou groupé.
- **Données** : présence d'un plan de prévention, taux des aides, comptes publics, projets déjà aidés (`usages-communes`).
- **Écran** : ce que la commune peut demander, son reste à charge et la fiche des enjeux à joindre. À construire.
- **Limite** : les règles changent, chaque taux porte sa date. L'outil n'annonce pas une aide acquise.

### 23. Séance en classe
- **Qui** : enseignants, syndicats de rivière, médiateurs.
- **Décision** : faire retenir les bons gestes, préparer l'exercice de l'école.
- **Données** : une crue passée, un scénario officiel, la rupture de Malpasset en 1959 comme cas réel étudié (`usages-etat-secours-assurance`, `barrages`).
- **Écran** : parcours de 45 minutes, sans victimes ni maison reconnaissable. À construire.
- **Limite** : relecture par un enseignant. Malpasset se trouve hors du département et doit être présenté ainsi.

### 24. Savoir où demander une étude
- **Qui** : petite commune, syndicat, intercommunalité.
- **Décision** : quoi écrire dans le cahier des charges, quels lieux faire expertiser.
- **Données** : pentes IGN, mouvements de terrain recensés, routes, cartes officielles et leurs trous (`sols-avalanches`, `outils-existants`).
- **Écran** : liste de lieux à regarder et de données manquantes, exportable. À construire.
- **Limite** : c'est un tri. Sur trois secteurs testés, le repérage des pentes à éboulis marche bien dans l'un, moyennement dans un autre et pas mieux que le hasard dans le troisième.

### 25. Défibrillateurs et hameaux éloignés
- **Qui** : maire, SDIS, associations de secourisme.
- **Décision** : où former aux premiers gestes, quel appareil rendre accessible la nuit.
- **Données** : base nationale des défibrillateurs, 41 centres de secours, isochrones IGN (`secours`).
- **Écran** : appareils sans accès de nuit ou sans maintenance déclarée ; classes de temps de route. À construire.
- **Limite** : état déclaré par le propriétaire, temps théorique sans mobilisation. Une carte des secteurs mal couverts ne se publie pas.

### 26. Stations d'épuration en zone inondable
- **Qui** : syndicat d'assainissement, intercommunalité.
- **Décision** : quelles stations vérifier, quelle liste corriger.
- **Données** : 181 stations (Sandre), cartes du TRI (`reseaux-cascade`).
- **Écran** : nombre de stations et part de capacité exposée. À construire.
- **Limite** : hors des 51 communes du TRI, « zéro » veut dire « pas étudié ». Pas de coût ni de durée de panne.

### 27. Élagage avant l'hiver
- **Qui** : services techniques, Département.
- **Décision** : quels bords de route visiter d'abord.
- **Données** : hauteur de végétation LiDAR à 0,5 m, routes IGN (`tempete-neige-grele`).
- **Écran** : mètres de voirie à portée d'un arbre. Méthode décrite, pas codée.
- **Limite** : c'est une géométrie, sans probabilité de chute. Contrôle sur place obligatoire.

## 3. Niveau 2 : faisable avec une donnée ou un accord à demander

### 28. Urbanisme : où ne pas construire davantage
- **À demander à la DDTM 66** : les fichiers SIG des plans de prévention récents, publiés en PDF seulement (25 communes en application anticipée, dont Canohès et Perpignan).
- **Qui** : élus, service d'urbanisme, bureau d'études.
- **Décision** : garder une zone d'expansion de crue ou une coupure agricole.
- **Données** : plans de prévention, TRI, document d'urbanisme (`inondation-officiel`, `usages-communes`).
- **Écran** : le projet posé sur les cartes officielles, avec les habitants ajoutés en zone à risque.
- **Limite** : l'outil éclaire un débat, la DDTM tranche.

### 29. Exercice intercommunal
- **À demander à l'intercommunalité, au syndicat de rivière et à la préfecture** : inventaire des moyens, plans, scénario relu.
- **Qui** : président et services de l'intercommunalité, maires, SDIS, préfecture.
- **Décision** : à qui envoyer véhicules, salles et agents quand plusieurs communes sont touchées.
- **Données** : scénario officiel, moyens saisis, routes (`usages-communes`, `usages-etat-secours-assurance`).
- **Écran** : état et demandes de chaque commune, moyens restants, une vue par service.
- **Limite** : l'organisation est plus difficile que l'outil. Un exercice à cinq partenaires a déjà eu lieu le 06/10/2026, animé par un bureau d'études. Sur la Têt, savoir d'abord qui a obtenu le marché de gestion de crise d'avril 2026.

### 30. Tsunami : quitter la plage à pied
- **À demander à l'université Paul-Valéry et à l'État** : l'accord pour reprendre la zone à évacuer, publiée sans licence. **Au CENALT ou au BRGM** : le délai d'un glissement sous-marin proche.
- **Qui** : 11 communes littorales, campings, ports.
- **Décision** : points hauts, parcours à pied, signaux à apprendre au public.
- **Données** : zone officielle, relief LiDAR, scénarios publiés (`tsunami`).
- **Écran** : zone à évacuer, temps de marche, déroulé de l'alerte minute par minute. La vague simulée existe déjà.
- **Limite** : vagues de 0,2 à 1,5 m dans les sources lues. Les 5 m sont une altitude de sécurité. Selon le scénario, la première vague arrive en 13 à 100 minutes. La hauteur à terre n'est pas validée.

### 31. Ma commune est-elle dans l'onde d'un barrage ?
- **À demander à la DDTM 66** : la couche SIG de l'onde de Vinça et de l'Agly, et l'accord pour l'afficher. D'autres départements la publient.
- **Qui** : maire, préfecture, habitants de l'aval.
- **Décision** : points hauts, sens de l'évacuation, contenu du PCS.
- **Données** : plans particuliers d'intervention publics, avec leurs temps d'arrivée (`barrages`).
- **Écran** : carte et temps officiels, consignes, date du plan.
- **Limite** : jamais notre propre calcul d'onde, et rien sur l'état de l'ouvrage.

### 32. Comparer et classer des travaux contre les crues
- **À demander au syndicat de rivière** (Têt, Agly, Réart ou Tech) : son modèle hydraulique et ses études de digues. **Au maître d'ouvrage** : les coûts.
- **Qui** : intercommunalité, syndicat, conseil municipal, agriculteurs.
- **Décision** : quel bassin, quelle digue, quelle place rendre à la rivière.
- **Données** : lames d'eau avant et après, habitants, tables de dommages de l'État (`dommages-economie`, `usages-communes`).
- **Écran** : différence d'habitants exposés et fourchette de dommages, poids des critères visibles.
- **Limite** : l'écart entre deux variantes est plus solide que chaque total. Sur un essai, les mêmes logements donnent de 10 à 69 M€ selon les hypothèses. Aucun point de rupture au choix de l'utilisateur.

### 33. Trois jours sans eau
- **À demander au service d'eau** : volume utile des réservoirs, secours, interconnexions, en accès réservé.
- **Qui** : maire, service d'eau, préfecture, ARS.
- **Décision** : combien livrer, où distribuer, qui servir d'abord.
- **Données** : réseau de chaque commune, habitants, repères de l'OMS (`canicule-secheresse-eau`).
- **Écran** : volumes par jour, points de distribution, établissements prioritaires.
- **Limite** : la coupure est choisie par l'utilisateur, sans probabilité. Réservoirs et captages ne se publient pas.

### 34. Évacuer ou rester à l'abri face au feu
- **À demander au SDIS 66** : journaux et contours horaires des feux passés. **Au Département** : comptages d'un jour de coupure.
- **Qui** : maire, préfet et commandant des secours, en exercice seulement.
- **Décision** : comparer un départ immédiat, un départ tardif et la mise à l'abri.
- **Données** : feu en fourchette, routes, points de regroupement (`incendie-modele`, `routes-trafic`).
- **Écran** : deux horloges, celle du danger et celle de l'évacuation, avec leurs marges.
- **Limite** : les deux temps sont incertains. L'évacuation donne un minimum.

### 35. Coupures agricoles et pistes contre le feu
- **À demander à la DDTM 66 et au SDIS** : réseau de pistes et de citernes, en usage restreint. **À la Chambre d'agriculture** : entretien réel des vignes et des pâtures.
- **Qui** : Département, communes forestières, agriculteurs.
- **Décision** : où garder ou recréer une parcelle entretenue.
- **Données** : parcelles déclarées, végétation, feux passés (`incendie-modele`, `usages-etat-secours-assurance`).
- **Écran** : même feu avec et sans la coupure, sautes de feu comprises.
- **Limite** : l'effet d'une vigne sur le feu n'est pas calé. État des barrières et citernes jamais publié.

### 36. Dans quel ordre rétablir le courant
- **À demander à Enedis et à la préfecture**, sous convention : schéma réel et sites prioritaires.
- **Qui** : préfecture, Enedis, SDIS, intercommunalités.
- **Décision** : où placer les groupes électrogènes.
- **Données** : autonomies saisies en séance (`reseaux-cascade`).
- **Écran** : frise de ce qui s'arrête et quand, en accès réservé.
- **Limite** : le réseau ouvert ne dit pas quel grand poste alimente quelle commune. Toute panne en chaîne calculée ici serait inventée.

### 37. Fermeture de l'A9, de la RD66 ou de la voie ferrée
- **À demander à ASF** : trafic d'un jour de pointe. **Au Département** : comptages quotidiens pendant une fermeture datée. **À SNCF Réseau** : alimentation et circulations.
- **Qui** : préfecture, exploitants, communes traversées par la déviation.
- **Décision** : itinéraires de repli, accueil des naufragés de la route.
- **Données** : trafic 2024 de l'A9, comptages du Département (`routes-trafic`, `usages-etat-secours-assurance`).
- **Écran** : véhicules à accueillir par heure, communes traversées, gares isolées en totaux.
- **Limite** : pas de longueur de bouchon sans matrice des déplacements (Perpignan Méditerranée, Région). Aucun tronçon ferré fragile affiché.

### 38. Avalanches passées en 3D
- **À demander à INRAE** : l'autorisation écrite de reprendre ses cartes et son registre d'avalanches. **Au service RTM** : une relecture.
- **Qui** : communes de montagne, stations, Département.
- **Décision** : quel accès fermer, où demander une expertise.
- **Données** : emprises observées, pentes IGN (`sols-avalanches`).
- **Écran** : emprises passées drapées sur le relief, pentes de départ possibles.
- **Limite** : ces cartes montrent le passé et n'ont pas de valeur réglementaire. Notre calcul automatique s'arrête trop haut dans 15 couloirs sur 23.

### 39. Recul de la côte
- **À demander à la commune et à son bureau d'études** : la carte locale. **À l'observatoire de la côte catalane** : les levés récents.
- **Qui** : Collioure, Torreilles et Port-Vendres, puis les autres communes côtières.
- **Décision** : quand commander l'étude, que prévoir pour un camping ou un accès.
- **Données** : traits de côte de 1953 à 2022, un profil tous les 50 m (`submersion-trait-de-cote`).
- **Écran** : lignes passées et taux avec leur dispersion.
- **Limite** : le passé est crédible, la position en 2050 ne l'est pas (cas 60).

### 40. Chaleur : où ouvrir un lieu frais
- **À demander à la mairie** : lieux climatisés, horaires, ouverture en canicule.
- **Qui** : centre communal d'action sociale, urbanisme.
- **Décision** : où ouvrir un lieu, où planter.
- **Données** : âge par carreau, type de quartier du Cerema (118 communes) (`canicule-secheresse-eau`).
- **Écran** : effectifs par carreau et distance à pied au lieu frais.
- **Limite** : pas de température rue par rue, pas de décès par commune, jamais le registre des personnes fragiles.

### 41. Messages et seuils préparés d'avance
- **À demander à la commune** : ses moyens d'alerte. **Au syndicat ou au service de prévision des crues** : les seuils locaux.
- **Qui** : maire, agent d'astreinte, communication.
- **Décision** : à quel signal appeler, frapper aux portes ou ouvrir la salle.
- **Données** : seuils publics de Vigicrues et de Météo-France (`usages-communes`, `reglementaire-autorites`).
- **Écran** : tableau « signal, action, message prêt », testé pendant l'exercice.
- **Limite** : aucun envoi depuis l'outil. FR-Alert se demande au préfet.

### 42. Après la crise
- **À demander à la commune** : photos, constats, journal de crise. **À la DDTM** : l'emprise relevée.
- **Qui** : maire, secrétaire, association des maires.
- **Décision** : demander la reconnaissance CatNat, corriger le PCS.
- **Données** : arrêtés passés, zone touchée (`usages-communes`, `incendie-donnees`).
- **Écran** : dossier daté, puis comparaison du scénario et de la réalité.
- **Limite** : la simulation ne prouve pas un dégât et n'entre pas dans la demande.

### 43. Crue et saison agricole
- **À demander à la Chambre d'agriculture** : relecture des coûts et des pratiques locales.
- **Qui** : agriculteurs, syndicats, Département.
- **Décision** : que protéger ou déplacer selon la saison.
- **Données** : parcelles déclarées, tables de dommages de l'État (`dommages-economie`).
- **Écran** : la même crue en août, en novembre et en février, en totaux par culture.
- **Limite** : le coût dépend beaucoup de la vitesse de l'eau, mal connue. Pas de nom d'exploitant ni de coût par exploitation.

### 44. Poste de commandement d'une grande commune
- **À demander à la ville de Perpignan et à Perpignan Méditerranée** : parkings souterrains, ponts, moyens, droits d'accès, convention.
- **Qui** : direction des risques, police municipale, voirie, bus.
- **Décision** : priorités entre quartiers, en exercice.
- **Données** : TRI, bus, chantiers (`usages-communes`).
- **Écran** : une vue par service et une main courante commune.
- **Limite** : pas de crue rue par rue sans étude locale. Hébergement contrôlé nécessaire.

### 45. Exercice commun avec la Catalogne
- **À demander à la protection civile et aux pompiers de Catalogne** : plans municipaux, réseau, points de contact.
- **Qui** : SDIS 66, communes des Albères et leurs voisines.
- **Décision** : quand demander l'aide de l'autre côté, par quelle route.
- **Données** : relief et végétation des deux versants (`usages-etat-secours-assurance`).
- **Écran** : carte continue à la frontière, en français et en catalan.
- **Limite** : l'outil s'arrête aujourd'hui au département. Deux systèmes de données à raccorder.

### 46. Prévention avec un assureur
- **À demander à la CCR ou à l'observatoire des risques (ONRN)** : sinistres passés par commune et droit de réemploi.
- **Qui** : commune, assureur, association des maires.
- **Décision** : quelles actions de prévention engager d'abord.
- **Données** : coûts assurés de 1995 à 2021, arrêtés CatNat (`dommages-economie`).
- **Écran** : sinistres passés, exposition, actions possibles, sans prime ni note.
- **Limite** : aucun fichier n'a pu être lu, le serveur coupe la connexion (retesté ce jour). Réessayer d'un autre poste après le 04/01/2027.

### 47. Valeur sauvée par les secours
- **À demander au SDIS 66** : moyens engagés, chronologie, contour réel.
- **Qui** : SDIS, Département.
- **Décision** : justifier un budget de lutte.
- **Données** : feu réel, scénario sans intervention, valeur des biens (`usages-etat-secours-assurance`).
- **Écran** : bilan après l'événement, en fourchette.
- **Limite** : la partie « sans intervention » est très incertaine et le SDIS dispose déjà d'une estimation faite avec un autre outil. À garder pour la fin.

## 4. Niveau 3 : pas crédible, à refuser

| Demande | Qui la fera | Décision espérée | Donnée manquante | Écran à proposer à la place | Pourquoi refuser |
|---|---|---|---|---|---|
| **48. Alerter ou conduire une crise en cours** | maire, SDIS | évacuer maintenant | mesures en direct, modèle validé en continu | lien vers Vigicrues, la vigilance et la préfecture | l'outil n'est ni une alerte ni une prévision ; une erreur coûterait des vies |
| **49. Instruire un permis, juger une parcelle** | instructeur, habitant | accorder ou refuser | étude à la parcelle | liste des zonages officiels et lien vers le règlement, après avis juridique | cartes au 1/25 000, risque juridique pour la commune |
| **50. Informer un acheteur** | notaire, agence | acheter ou non | document réglementé | lien vers https://errial.georisques.gouv.fr/ | le service officiel existe et la vente peut être annulée |
| **51. Fixer un tarif d'assurance** | assureur | prime, refus | sinistres par bien | cas 46 | les coûts varient trop à hauteur d'eau égale |
| **52. Inonder rue par rue sans étude locale** | ville, presse | quelle rue fermer | réseau pluvial, murets, seuils | classes de hauteur par quartier | l'écart médian de 0,32 m en 2020 dépasse souvent ce qui sépare deux rues |
| **53. Faire céder un barrage ou une digue au choix** | élu, syndicat | qui serait noyé | études de danger | onde officielle (cas 31), Malpasset (cas 23) | information sensible, calcul qui engage l'État et l'exploitant |
| **54. Annoncer le coût unique d'une crue, d'un feu ou d'un séisme** | élu, presse | voter un budget | hauteur des planchers, durée, coûts locaux | fourchette avant et après travaux (cas 32) | de 10 à 69 M€ pour une même crue ; rien d'utilisable pour le feu ni le séisme |
| **55. Compter les morts et les blessés** | presse, préfecture | dimensionner les secours | comportements, présence réelle | habitants à reloger | sur 35 séismes meurtriers passés, le modèle européen ouvert tombe à un facteur 2 près dans 8 à 10 cas seulement (`seisme-bati`) |
| **56. Prédire un séisme ou les dégâts d'une maison** | habitant | partir, renforcer | rien ne permet de le savoir | séisme supposé, par quartier | la DREAL écrit que la date, le lieu et l'intensité sont impossibles à prévoir |
| **57. Montrer le trafic en direct ou la longueur d'un bouchon** | automobiliste, police | changer de route | comptages en direct, matrice des déplacements | détour à route libre, Inforoute 66 | aucune donnée ouverte en temps réel dans le 66 |
| **58. Donner la pollution d'une fumée et ses effets sur la santé** | maire, ARS | confiner | émissions, mesures (trois stations de particules) | direction du panache et communes dessous | concentration non vérifiable, conséquences médicales |
| **59. Dater une coupure d'eau ou le retour du courant** | maire, habitant | stocker, rentrer chez soi | état des réseaux | coupure supposée (cas 33 et 36) | aucune donnée ne le permet, l'exploitant seul peut le dire |
| **60. Tracer la côte de 2050** | propriétaire, commune | construire, relocaliser | évolution future du sable | évolution passée et fourchette pédagogique | une ligne unique serait lue comme une limite de propriété |
| **61. Montrer l'effet de deux Canadair** | SDIS, élu | demander des moyens | loi calée entre largages et surface | fiche des moyens nationaux, feu sans intervention | aucune relation publiée et vérifiée ne donne la surface sauvée |
| **62. Dessiner la zone d'effet d'un site industriel ou compter les matières dangereuses** | riverain, élu | éviter un secteur | quantités par site, flux par produit | présence d'un site ou d'une canalisation dans la commune, enveloppe officielle du plan d'Opoul-Périllos | les cartes par phénomène ont une diffusion restreinte ; aucun comptage public |
| **63. Chiffrer la perte des commerçants pendant un chantier** | mairie, commerçants | indemniser | chiffre d'affaires, clientèle | commerces exposés et durée (cas 21) | aucune méthode générale reconnue |
| **64. Cartographier grêle, verglas, foudre ou arbres qui vont tomber** | agriculteur, voirie | protéger, dégager | observations locales, état des arbres | fréquence observée à une station | données absentes ou arrêtées, carte inventée |

## 5. À régler avant toute présentation

1. **Établissements nommés.** L'écran de bilan (`src/ui/ui.js`, ligne 131) affiche aujourd'hui le nom des établissements touchés avec leur hauteur d'eau. Les notes `reglementaire-autorites` et `population-enjeux` réservent cette liste aux mairies et aux secours. En public : « 2 écoles, 1 maison de retraite ».
2. **Réseau routier.** Dans `src/calcul/reseau.js`, un lieu peut encore se rattacher à un nœud sans issue, et les habitants déjà inaccessibles avant la coupure sont écartés sans le dire. Les deux défauts signalés par `routes-trafic` sont toujours dans le code.
3. **Centres de secours.** L'outil prend les casernes de la BD TOPO (44 objets, anciens et nouveaux bâtiments mêlés). La liste du SDIS en compte 41.
4. **Avertissement.** Reprendre le texte unique proposé par `reglementaire-autorites` et `ux-crise`, avec le 18 et le 112, et l'incruster dans chaque image exportée.
5. **Relectures.** DDTM 66 pour les cartes d'eau, SDIS 66 pour l'exercice et le feu. Ne jamais écrire « validé », « agréé » ou « homologué » : aucune homologation nationale de ce type d'outil n'a été trouvée.
6. **Copies locales.** Géorisques ferme du 31/12 au 03/01 : aucune démonstration ne doit dépendre du service en direct.
7. **Essai avec de vraies personnes.** Montrer un écran à quelques élus et leur demander si c'est réel ou simulé, puis ce que veut dire une zone sans couleur.

## 6. Contrôles, désaccords et points non vérifiés

**Rouvert le 29/12/2026 pour cette synthèse (code HTTP et résultat)**

| Source | Résultat |
|---|---|
| [DDRM 66, édition 2023](https://www.pyrenees-orientales.gouv.fr/contenu/telechargement/47803/364931/file/Rapport+DDRM66+-+2024-11-06.pdf) | 200, 10,2 Mo ; tableau recompté sur 226 communes : 156 avec DICRIM, 149 avec PCS, 59 avec ni l'un ni l'autre |
| [Chambre régionale des comptes, Argelès, 2023](https://www.ccomptes.fr/sites/default/files/2023-10/OCR2023-47_0.pdf) | 200 ; citation retrouvée ; 1 600 à 2 000 habitants permanents et 1 266 logements en zone de risque fort, présentés comme des estimations hautes |
| [Chambre régionale des comptes, Saint-Cyprien, 2023](https://www.ccomptes.fr/sites/default/files/2023-11/OCR2023-74.pdf) | 200 ; recommandation n° 1 lue |
| [Code de la sécurité intérieure](https://codes.droit.org/payloads/Code%20de%20la%20s%C3%A9curit%C3%A9%20int%C3%A9rieure.xml) | 200 ; L. 731-3, R. 731-2, R. 731-3, R. 731-8, D. 731-9, D. 731-10 et D. 731-12 lus. Copie de codes.droit.org : à relire sur Légifrance avant de citer |
| [IGEDD, décès par inondation, 2023](https://www.igedd.developpement-durable.gouv.fr/IMG/pdf/014349-01_rapport-publie_cle563e1b.pdf) | 200 ; 115 décès liés aux véhicules, dont 50 au franchissement d'un pont ou d'un gué |
| [SDIS 66, Saint-André](https://ledepartement66.fr/wp-content/uploads/2024/11/SDIS-RETEX-Saint-Andre-Version-GRAND-PUBLIC-LABO-PO-1.pdf) | 200 ; 3 500 évacuations, dont 2 000 campeurs |
| Hauteurs du TRI, [service Géorisques](https://www.georisques.gouv.fr/services), couche `ISO_HT_01_02MOY_FXX` | 200 ; 498 objets autour de Perpignan, avec classes de hauteur |
| Réseau routier et isochrones, [Géoplateforme IGN](https://data.geopf.fr/wfs/ows) | 200 pour les deux |
| [VigiEau](https://api.vigieau.gouv.fr/api/zones?commune=66038) | 200 ; Canohès en crise pour la nappe Aspres-Réart, Têt aval en vigilance |
| Zone à évacuer en cas de tsunami (service cité dans `tsunami`) | 200 ; 11 communes du 66, 10 961 résidents |
| [DiaLog](https://dialog.beta.gouv.fr/api/regulations/json?status=all&collectivityType=departement&collectivityCode=66), postes [Enedis](https://opendata.enedis.fr/), [Climadiag](https://climadiag-commune.meteofrance.com/) | 200, 200 et 206 ; 3 arrêtés, 6 485 postes, première commune du 66 lue |
| Fichiers ONRN, `files.georisques.fr` | **échec**, connexion coupée |

Tous les autres chiffres sont repris des notes, avec leurs propres réserves, et n'ont pas été refaits ici.

**Désaccords entre les notes, ou entre une note et le code**

- Nombre de campings : 173 (INSEE 2026), 179 (base des équipements), 190 (polygones IGN). Prendre 173 pour la capacité et dire la source.
- PCS et DICRIM : la base nationale GASPAR sous-estime (128 DICRIM). Prendre le DDRM, avec sa date.
- Population : `population-enjeux` décrit une répartition fautive. Le code utilise depuis ce matin les carreaux INSEE (commit 29d4cd4). La correction a été lue dans le code, son résultat n'a pas été recontrôlé.

**Non vérifié**

- L'intérêt réel d'une mairie du 66 pour ces cas, et ce qu'elle paierait.
- Le nombre de PCS à fin 2026, et le titulaire du marché de la Têt : la base des avis publics ne montre toujours que l'appel d'offres et son rectificatif (avis 26-36198 et 26-37609).
- L'obligation de communication tous les deux ans (code de l'environnement, R. 125-13), reprise de `usages-communes` sans relecture ici.
