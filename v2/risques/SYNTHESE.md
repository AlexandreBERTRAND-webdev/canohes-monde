# Risques 66 : ce qui est réaliste, et avec quelles données

29 décembre 2026. L'outil est prêt, à part du jeu, sur la même carte 3D du département. On choisit une commune, un risque et ses réglages ; le calcul se fait dans le navigateur. Il n'est pas en ligne : il attend ton GO (en bas de page).

## Le verdict, risque par risque

| Risque | Faisable ? | Confrontation au réel |
|---|---|---|
| Inondation | Oui, c'est le plus solide avec la mer | Perpignan, scénario moyen de l'État : 75 % de la zone officielle retrouvée, 26 % du calcul en dehors |
| Submersion par la mer | Oui | Canet, niveau centennal de 2 m : 81 % de la zone officielle retrouvée, 3 % en dehors |
| Incendie | Oui pour comparer des scénarios, non pour annoncer une heure d'arrivée | Trois vrais feux rejoués : un bon au début, un moyen, un raté |
| Séisme | Oui pour un séisme supposé, non pour une prévision | Séisme de 1996 : 83 % de 23 localités à moins d'un degré d'intensité |
| Tsunami | Oui, comme illustration | Aucun tsunami mesuré ici, donc hauteur à terre non vérifiée |
| Routes coupées | Oui, en écart avant et après | Temps de trajet non comparés à de vrais trajets |

## Incendie

Le feu suit la végétation réelle. La carte forestière de l'IGN distingue 32 types de peuplements dans le 66. Les plus étendus sont la lande et la garrigue (25 % des surfaces cartées), le chêne vert et le chêne-liège (15 %), les feuillus mélangés (15 %), le pin à crochets (11 %) et le hêtre (4 %) ; le pin d'Alep, le pin maritime et le châtaignier y sont aussi. Chaque type devient un combustible avec sa charge, sa hauteur et son humidité, d'après des modèles publiés (États-Unis et Portugal). La vitesse vient de l'équation de Rothermel, la référence du domaine, avec le vent, la pente et la sécheresse.

Les trois feux rejoués, sans rien régler pour tomber juste :

- **Trévillach, juillet 2026** : 233 ha calculés en 2 h 14, 220 mesurés. Au bout de 17 h, le calcul donne 7 359 ha contre 1 037 : il ne simule pas les pompiers.
- **Saint-André, août 2023** : 26 à 96 ha selon l'hypothèse, 66 mesurés.
- **Cerbère, avril 2023** : échec, 27 à 52 ha contre 668. Le vent relevé à la station n'était sans doute pas celui du feu.

La carte forestière date de 2015, et les zones brûlées depuis y ont encore leur ancienne végétation. L'outil affiche donc toujours une fourchette.

## Inondation

Le calcul fait couler l'eau sur le relief laser de l'IGN, avec les débits publiés par l'État. Sur la crue de janvier 2020 (tempête Gloria), là où le calcul met de l'eau, l'écart médian aux repères de crue est de 32 cm. Mais 58 repères sur 182 restent au sec dans le calcul, qui est en général trop bas. C'est bon à l'échelle d'un quartier, insuffisant pour une rue. Les digues tiennent toujours : une rupture n'est pas simulée.

À savoir : l'État ne donne des hauteurs d'eau en données ouvertes que pour 51 communes sur 226. Canohès n'en fait pas partie.

## Séisme

Oui, on peut faire quelque chose de sérieux : supposer un séisme et en estimer les effets. L'outil rejoue celui de 1996 (Saint-Paul-de-Fenouillet), celui de 1428, ou un séisme que tu places toi-même, jusqu'à une magnitude de 6,5. Il donne l'intensité ressentie, puis les logements inutilisables et les habitants à reloger, par quartier de 200 m, selon l'âge du bâti.

Ce qu'il ne fera pas :

- **Prédire** une date, un lieu ou une force. Personne ne sait le faire.
- **Juger une maison.** Aucune donnée ouverte ne dit comment elle est construite.
- **Compter les morts.** Le meilleur modèle européen ouvert ne tombe à un facteur 2 près que dans 8 à 10 séismes passés sur 35.

Le point faible est le sol : je n'ai pas trouvé de mesures ouvertes pour la plaine du Roussillon. Une erreur d'un demi-degré d'intensité double ou divise par deux les dégâts. Un sismologue doit relire avant toute présentation officielle.

## Les autres données trouvées

241 jeux de données sont recensés, avec leur adresse et leur licence. Les plus utiles pour la suite :

- **Population** : habitants par carreaux de 200 m, écoles et effectifs, maisons de retraite, campings et population d'été.
- **Secours** : casernes, hôpitaux, schéma départemental des pompiers.
- **Météo** : vent, pluie, neige et grêle heure par heure, pluie radar.
- **Eau** : débits des rivières, niveau des nappes, restrictions de sécheresse, réseaux d'eau potable.
- **Climat futur** : projections par commune, hausse de la mer, recul de la côte.
- **Sols** : argiles, glissements de terrain, avalanches passées (cette dernière sous autorisation).
- **Réseaux** : postes électriques, trafic routier, sites industriels.
- **Argent** : barèmes de l'État pour chiffrer les dégâts d'une crue. Le résultat va de 10 à 69 M€ pour une même crue, donc à montrer en fourchette seulement.

Un risque manque encore : les anciennes mines. 39 communes sont classées « affaissement minier » par l'État, sans carte ouverte.

Avant un usage commercial, quelques licences sont à faire préciser par écrit, dont celles de la liste nationale des feux et de la zone d'évacuation tsunami.

## Contrôles faits

Les calculs d'eau et de feu retrouvent les solutions connues. Les six risques et un écran de téléphone simulé passent dans un vrai navigateur, sans erreur. Jamais essayé sur un vrai téléphone, ni montré à une mairie ou aux pompiers.

## Mise en ligne

Version : `bf14c88e1b8f656a4c8d6e5af97b37ff080b6080`

Adresse prévue : https://alexandrebertrand-webdev.github.io/canohes-monde-essai/risques/ (elle ne marche pas encore). Le jeu reste à son adresse, sans changement visible. Pas de calcul 3D à refaire.

Pour publier, réponds : **« GO Risques 66, version bf14c88, sur l'adresse d'essai »**.
