"""Écrit v2/generateur/donnees66/enseignes.json : pour chaque enseigne, ce qu'il faut pour la reconnaître sans copier de logo.
Chaque couleur dit d'où elle vient ; `vu` dit sur quoi la forme a été constatée. Tailles médianes mesurées dans le département (magasins.json).
Usage : python -I v2/essais/mesures/enseignes_table.py v2/generateur/donnees66/enseignes.json [magasins.json]"""
import json, math, statistics, sys

# origine des couleurs : L = logo libre de droits lu sur Wikimedia Commons (fichier SVG, propriété P154 de Wikidata), S = Simple Icons (CC0),
# P = relevé sur une photo (teinte, à 15 % près : ombre et réglage de l'appareil), J = déjà dans le jeu, non vérifié, X = choisi à l'oeil, à confirmer
# vu : D = photo de rue du département (Panoramax), C = photo libre de Commons prise ailleurs en France, O = orthophoto seulement, N = rien vu, à confirmer
# volume : boite (rectangle, acrotère), portique (cadre d'entrée plus haut que le toit), tour (cube d'angle plus haut), vitree (façade vitrée, toit à une pente),
#          tuiles (toit de tuiles à croupes, avant-toit), pied (rez-de-chaussée d'immeuble), pignon (entrée sous pignon), auvent (station)
# pose de l'enseigne : toit (lettres debout sur l'acrotère), haut (lettres dans le tiers haut du mur), panneau (rectangle de couleur, lettres dedans), bandeau (au-dessus de la vitrine)
#   id : (dominante, origine, lettres, fond de panneau ou None, bardage, soubassement, accent, volume, pose, hauteur des lettres m, vitrage 0-1, totem [h, l, fond, lettres] ou None, vu, ce qui le fait reconnaître, à ne pas dessiner)
T = {
"intermarche": ("#e2001a", "S", "#e2001a", None, "#3a3b3c", "#d9c6ae", "#c23a2e", "portique", "toit", 1.6, .35, [6, 1.8, "#e2001a", "#ffffff"], "D 342_3088, 350_3092, 337_3088 ; C 4 photos", "lames verticales rouges ou anthracite au-dessus de l'entrée, grandes lettres debout sur le toit, terrasse ou galerie basse devant, rangées de chariots sous abri", "le dessin exact des lettres et leurs deux couleurs"),
"lidl": ("#0050aa", "L S", "#0050aa", "#fff000", "#8a929e", "#e3dfd9", "#e60a14", "vitree", "panneau", 1.4, .8, [6, 2.2, "#0050aa", "#ffffff"], "C 3 photos ; O Thuir", "façade d'entrée toute vitrée, toit à une seule pente avec rive métallique grise, panneau carré au coin vitré ; plus ancien : toit de tuiles", "le rond jaune cerclé de rouge"),
"spar": ("#ec1b24", "L", "#ec1b24", "#ffffff", None, None, "#157946", "pied", "bandeau", .4, .5, None, "N", "supérette de village : bandeau blanc, lettres rouges, filet vert, bacs de fruits devant", "le sapin dans son cercle"),
"mcdonalds": ("#ffbc0d", "L S", "#ffffff", "#27482f", "#cbb395", "#4a4745", "#27482f", "tuiles", "toit", .7, .4, [7, 1.6, "#27482f", "#ffbc0d"], "D 326_3084, 346_3088", "dans le 66 : un seul niveau, toit de tuiles à croupes, murs beiges, menuiseries gris foncé, lettres blanches sur le toit, voie de service à la voiture, totem brun à tête vert foncé", "les arches jaunes"),
"carrefour_city": ("#8fae1b", "P", "#8fae1b", "#6d655b", None, None, "#8fae1b", "pied", "bandeau", .4, .55, None, "C 2 photos", "rez-de-chaussée d'immeuble, bandeau gris-brun, lettres vert pomme, grandes vitrines", "le losange fléché"),
"picard": ("#2d4999", "S", "#2d4999", "#f2f4f6", "#8b9096", "#d9dbdd", None, "boite", "panneau", .7, .45, [4, 1.4, "#2d4999", "#ffffff"], "C 1 photo", "petite boîte grise, panneau blanc à lettres bleues, une seule porte, parking d'une rangée", "le flocon"),
"carrefour_express": ("#1f7a45", "J", "#ffffff", "#2f3437", None, None, "#157946", "pied", "bandeau", .35, .45, None, "C 1 photo (Catalogne)", "bandeau gris foncé, lettres claires, petite vitrine, présentoirs devant", "le losange fléché"),
"vival": ("#1c7a47", "J", "#ffffff", "#1c7a47", None, None, None, "pied", "bandeau", .35, .4, None, "N", "épicerie de village au rez-de-chaussée d'une maison ancienne, bandeau vert", "le dessin du mot"),
"aldi": ("#001e78", "L", "#ffffff", "#001e78", "#4d5461", "#c9cdd2", "#00b4dc", "boite", "haut", 1.2, .5, [6, 1.8, "#001e78", "#ffffff"], "D 350_3093 ; C 4 photos", "bardage gris-bleu foncé, auvent plat sur l'entrée au coin, vitrage sombre, mur latéral clair ; plus ancien : brique et porche de tuiles", "la grande lettre A en ruban"),
"marie_blachere": ("#4a2a1a", "J", "#ffffff", None, "#3b4250", "#3b4250", "#e8d3a8", "boite", "haut", .7, .35, [4, 1.5, "#3b4250", "#f6e0bd"], "D 350_3093", "cube gris-bleu très foncé isolé sur un parking, mot « Boulangerie » en lettres blanches au coin, baie d'accueil, terrasse", "le portrait et l'écusson"),
"biocoop": ("#4a7a2a", "J", "#ffffff", "#0c214b", "#9b8a72", None, "#5f8f3a", "boite", "panneau", .6, .5, None, "C 2 photos", "panneau foncé à lettres blanches, bois clair autour de l'entrée", "le dessin du mot"),
"utile": ("#e3001b", "J", "#ffffff", "#e3001b", None, None, "#1b4376", "pied", "bandeau", .45, .45, None, "N", "supérette de village, bandeau rouge", "la lettre U dans son carré"),
"sport_2000": ("#0a4aa0", "J", "#ffffff", "#0a4aa0", None, None, None, "pied", "bandeau", .5, .5, None, "N", "boutique de ski ou de centre-ville, bandeau bleu, présentoirs devant ; en zone commerciale : boîte à bandeau bleu", "le dessin du mot"),
"super_u": ("#e3001b", "J", "#1f86c8", "#ffffff", "#5c6368", "#c4c6c6", "#e3001b", "portique", "haut", 1.4, .3, [6, 1.8, "#e3001b", "#ffffff"], "D 334_3087 ; C 3 photos", "mur gris clair en bas, bardage gris foncé en haut, tour vitrée à l'entrée au coin, lettres bleues, bornes et chariots le long du mur", "la lettre U dans son carré arrondi"),
"proxi": ("#c4161c", "J", "#ffffff", "#c4161c", None, None, None, "pied", "bandeau", .35, .35, None, "N", "très petite épicerie de village", "le dessin du mot"),
"intersport": ("#11448f", "L", "#ffffff", "#11448f", "#d5d7d8", None, "#e30f1b", "boite", "panneau", .9, .4, [5, 1.6, "#11448f", "#ffffff"], "N", "panneau bleu à lettres blanches et filet rouge ; en station de ski : bandeau de bois et bleu", "le signe rouge devant le mot"),
"carrefour_market": ("#e0191f", "P", "#e0191f", None, "#43453f", "#cfd0cb", None, "boite", "haut", 1.3, .35, [5, 1.4, "#e0191f", "#ffffff"], "D 339_3077 (totem) ; C 2 photos", "bardage nervuré anthracite, grandes lettres rouges, totem rouge étroit au bord de la rue, station-service", "le losange fléché"),
"gifi": ("#e0414b", "P", "#ffffff", "#d3202e", "#2c313c", None, "#ede56f", "tour", "panneau", 1.6, .25, [6, 2, "#d3202e", "#ffffff"], "D 326_3084 (Prades) ; C 3 photos", "tour d'entrée rouge plus haute que le bâtiment, bardage gris-bleu très foncé, filet jaune", "le dessin du mot"),
"action": ("#001489", "L", "#ffffff", "#001489", "#d9dcdf", None, "#62b5e5", "boite", "panneau", 1.1, .35, [5, 1.6, "#001489", "#ffffff"], "O Pollestres, Perpignan Sud", "cellule d'une rangée de magasins, panneau bleu nuit au-dessus de la porte", "le dessin du mot"),
"point_p": ("#c8202f", "P", "#ffffff", "#c8202f", "#e8e6e1", None, "#c8202f", "tuiles", "panneau", .8, .3, [6, 1.5, "#c8202f", "#ffffff"], "D 349_3093", "long bâtiment bas blanc à avant-toit de tuiles, filet rouge continu, panneau rouge à gauche, totem rouge bombé, matériaux empilés dehors", "le signe rond du mot"),
"feu_vert": ("#1d8a3c", "J", "#ffffff", "#1d8a3c", "#e6e8e8", None, "#ffd200", "boite", "haut", .9, .3, [5, 1.6, "#1d8a3c", "#ffffff"], "N", "atelier auto : rangée de portes sectionnelles, bandeau vert", "le chat et le dessin du mot"),
"weldom": ("#f25c19", "L", "#f25c19", None, "#e4e4e0", None, "#181210", "boite", "haut", 1.0, .3, [5, 1.6, "#f25c19", "#ffffff"], "C 3 photos", "bâtiment blanc, lettres orange, cour de matériaux", "le dessin du mot"),
"carrefour": ("#004e9f", "S", "#004e9f", None, "#d8dadb", None, "#e0191f", "portique", "haut", 2.2, .2, [9, 2.4, "#ffffff", "#004e9f"], "D 346_3093 (galerie de Claira, murs rouge brique)", "très grande boîte claire avec galerie marchande, portiques d'entrée, station-service, Claira : murs courbes rouge brique", "le losange fléché"),
"netto": ("#e00018", "L", "#e00018", "#ffffff", "#8c8576", None, "#e06008", "boite", "panneau", 1.0, .35, [5, 1.6, "#e00018", "#ffffff"], "D 334_3087 (de loin)", "boîte beige-gris, petit portique rouge au-dessus de l'entrée", "le dessin du mot"),
"norauto": ("#0433b2", "P", "#ffffff", "#0433b2", "#c9ced2", None, "#ffd200", "boite", "panneau", 1.0, .25, [5, 1.6, "#0433b2", "#ffffff"], "C 1 photo", "panneau bleu profond sur toute la longueur, rangée de portes d'atelier", "le dessin du mot"),
"kfc": ("#f5002b", "L S", "#ffffff", "#c8102e", "#4f5051", None, "#c8102e", "tour", "panneau", .9, .45, [7, 1.6, "#c8102e", "#ffffff"], "C 3 photos", "cube gris, tour rouge au coin, bandeau rouge, voie de service à la voiture", "le portrait"),
"point_s": ("#e2001a", "X", "#ffffff", "#e2001a", "#dfe1e2", None, "#1a1a1a", "boite", "haut", .7, .2, None, "N", "garage de pneus : deux à quatre portes d'atelier, pneus empilés", "le signe du mot"),
"burger_king": ("#d62300", "L", "#ffffff", "#7a1f14", "#8a6a4f", "#b7a58e", "#ff8732", "boite", "haut", .6, .5, [8, 1.7, "#8a6a4f", "#ffffff"], "C 3 photos", "boîte brun-beige avec bandeau rouge sombre sur l'arête, lames de bois verticales, totem haut habillé de bois, terrasse", "le hamburger du logo"),
"totalenergies": ("#ff0000", "L", "#ff0000", "#f2f2f2", None, None, "#374649", "auvent", "bandeau", .5, None, [6, 1.8, "#f2f2f2", "#ff0000"], "C 3 photos", "auvent plat gris clair, totem clair, piliers fins", "le signe en ruban"),
"dyneff": ("#1a3f8a", "J", "#ffffff", "#1a3f8a", None, None, None, "auvent", "bandeau", .5, None, [5, 1.6, "#1a3f8a", "#ffffff"], "N", "auvent à bandeau bleu", "le dessin du mot"),
"esso": ("#da0013", "L", "#ffffff", "#da0013", None, None, "#0e52a5", "auvent", "bandeau", .5, None, [6, 1.8, "#ffffff", "#0e52a5"], "C 3 photos", "auvent blanc à bandeau rouge", "l'ovale"),
"leclerc": ("#0b70b5", "L", "#0b70b5", "#ffffff", "#cfd3d6", None, "#ed8b18", "portique", "haut", 2.0, .2, [9, 2.4, "#0b70b5", "#ffffff"], "O Perpignan Sud et Polygone", "très grande boîte claire, portique vitré, ombrières solaires sur le parking, station-service", "le L dans son rond"),
"auchan": ("#e30613", "L", "#e30613", None, "#c9b48f", None, "#e30613", "portique", "haut", 2.0, .15, [9, 2.4, "#e30613", "#ffffff"], "D 345_3087 (arrière, béton beige nervuré)", "grande boîte de béton beige nervuré, porches d'entrée au nord, galerie marchande", "l'oiseau"),
"leroy_merlin": ("#7bb51c", "L", "#ffffff", "#7bb51c", "#c9ced2", None, "#5b5348", "portique", "panneau", 2.2, .25, [9, 2.4, "#7bb51c", "#ffffff"], "C 3 photos ; O Perpignan Sud", "grand portique de bois sombre au-dessus des vitrages, bardage clair, panneau vert, cour des matériaux", "le triangle vert"),
"castorama": ("#0071b9", "L", "#ffdd00", "#0071b9", "#d9dcde", None, "#ffdd00", "boite", "panneau", 2.0, .2, [8, 2.2, "#0071b9", "#ffdd00"], "C 2 photos", "grande boîte claire, panneau bleu à lettres jaunes, cour des matériaux", "le dessin du mot"),
"grand_frais": ("#4e9a34", "P", "#ffffff", None, "#6b7278", None, "#87dd72", "portique", "haut", 1.3, .35, [7, 2, "#4e9a34", "#ffffff"], "C 3 photos ; O Perpignan Sud", "bardage gris, porche d'entrée saillant, abri à chariots vert, étals sous auvent", "le dessin du mot"),
"decathlon": ("#3642b8", "L", "#ffffff", "#3642b8", "#8d9396", None, None, "boite", "panneau", 2.0, .25, [8, 2.2, "#3642b8", "#ffffff"], "C 3 photos", "panneau rectangulaire bleu à lettres blanches sur boîte grise", "la forme fléchée du signe"),
"but": ("#ed1c24", "L", "#ffffff", "#ed1c24", "#2f3a4d", None, "#ed1c24", "tour", "panneau", 2.0, .25, [7, 2, "#ed1c24", "#ffffff"], "C 2 photos", "bardage bleu nuit, carré rouge au coin", "le dessin du mot"),
"boulanger": ("#fd5300", "L S", "#fd5300", None, "#2b2a29", None, "#fd5300", "boite", "haut", 1.6, .25, [7, 2, "#fd5300", "#ffffff"], "D 344_3087 ; C 2 photos", "à Perpignan Sud : long bardage noir partagé avec Kiabi, lettres orange, cylindre gris au bout ; ailleurs : bardage bleu clair et portique orange", "le signe devant le mot"),
"bricomarche": ("#ed1d24", "L", "#ffffff", "#ed1d24", "#584642", None, "#ffffff", "boite", "panneau", 1.2, .25, [6, 1.8, "#ed1d24", "#ffffff"], "C 3 photos", "lames de bois verticales brun foncé, lettres rouges et blanches, cour des matériaux", "le dessin du mot"),
"mr_bricolage": ("#eb0029", "L", "#eb0029", "#ffffff", "#e6e4df", None, "#43b02a", "boite", "toit", 1.2, .3, [6, 1.8, "#eb0029", "#ffffff"], "C 1 photo", "lettres rouges debout sur le toit, auvent blanc devant l'entrée", "le personnage"),
}
# --- fiches complétées le 24/12/2026. L : code couleur lu dans le fichier SVG du logo (enseignes_couleurs.py) ; X : couleur connue de l'enseigne, choisie à l'oeil, à confirmer sur photo ;
# fond blanc et lettres sombres quand la couleur n'est pas sûre : une enseigne neutre plutôt qu'une couleur inventée
NEUTRE = ("#ffffff", "#2f3438")
T |= {
"carrefour_contact": ("#157946", "J", "#ffffff", "#2f3437", "#d9d6ce", "#cfd0cb", "#157946", "boite", "bandeau", .7, .4, [4, 1.4, "#157946", "#ffffff"], "N", "petit supermarché de village, bandeau gris foncé à lettres claires, filet vert", "le losange fléché"),
"casino": ("#00542d", "L", "#ffffff", "#00542d", "#dcdcd6", None, None, "pied", "bandeau", .5, .45, None, "N", "supérette, bandeau vert foncé", "le dessin du mot"),
"8_a_huit": ("#003900", "L", "#ffffff", "#003900", None, None, None, "pied", "bandeau", .4, .45, None, "N", "supérette, bandeau vert très foncé", "le dessin du mot"),
"monoprix": ("#e30613", "L", "#ffffff", "#e30613", None, None, None, "pied", "bandeau", .6, .6, None, "N", "magasin de centre-ville, bandeau rouge", "le dessin du mot"),
"vie_claire": ("#5b8c2a", "X", "#ffffff", "#5b8c2a", "#d9d6ce", None, None, "pied", "bandeau", .4, .5, None, "N", "petite boutique bio, bandeau vert", "le dessin du mot"),
"brico_depot": ("#e2001a", "X", "#ffffff", "#e2001a", "#c9ced2", None, "#e2001a", "boite", "panneau", 2.0, .15, [8, 2.2, "#e2001a", "#ffffff"], "N", "entrepôt gris clair, grand panneau rouge", "le dessin du mot"),
"brico_cash": ("#ed1c24", "L", "#ed1c24", "#ffde17", "#c9ced2", None, "#ed1c24", "boite", "panneau", 1.4, .2, [6, 1.8, "#ffde17", "#ed1c24"], "N", "entrepôt, panneau jaune à lettres rouges", "le dessin du mot"),
"chausson": ("#2f3438", "X", *NEUTRE[::-1], "#dfe1e2", None, None, "boite", "panneau", .9, .25, None, "N", "négoce de matériaux ; couleur de l'enseigne non vérifiée, panneau neutre", "le signe du mot"),
"gamm_vert": ("#00833f", "X", "#ffffff", "#00833f", "#e2e2da", None, "#00833f", "boite", "panneau", 1.0, .35, [5, 1.6, "#00833f", "#ffffff"], "N", "jardinerie, panneau vert, serre et cour", "la fleur"),
"jardiland": ("#3a7d1e", "X", "#ffffff", "#3a7d1e", "#dad7cc", None, "#3a7d1e", "boite", "panneau", 1.4, .4, [6, 1.8, "#3a7d1e", "#ffffff"], "N", "grande jardinerie, serre vitrée, panneau vert", "le dessin du mot"),
"conforama": ("#e30613", "L", "#ffffff", "#e30613", "#e6e2d8", None, "#e30613", "boite", "panneau", 2.0, .25, [8, 2.2, "#e30613", "#ffffff"], "N", "grande boîte claire, panneau rouge", "le dessin du mot"),
"ikea": ("#0058a3", "L S", "#fbd914", "#0058a3", "#0058a3", None, "#fbd914", "boite", "haut", 1.6, .3, None, "N", "boîte bleue, lettres jaunes", "l'ovale"),
"jysk": ("#143c8a", "X", "#ffffff", "#143c8a", "#d9dcdf", None, None, "boite", "panneau", 1.2, .5, [5, 1.6, "#143c8a", "#ffffff"], "N", "cellule de zone commerciale, panneau bleu foncé", "l'oie"),
"darty": ("#e30613", "L", "#ffffff", "#e30613", "#d5d7d8", None, "#e30613", "boite", "panneau", 1.4, .35, [6, 1.8, "#e30613", "#ffffff"], "N", "panneau rouge à lettres blanches", "le dessin du mot"),
"electro_depot": ("#0a4a9c", "X", "#ffd500", "#0a4a9c", "#d5d7d8", None, "#ffd500", "boite", "panneau", 1.6, .2, [7, 2, "#0a4a9c", "#ffd500"], "N", "entrepôt, panneau bleu à lettres jaunes", "le dessin du mot"),
"noz": ("#054da2", "L", "#ffffff", "#054da2", "#d5d7d8", None, None, "boite", "panneau", 1.4, .3, [5, 1.6, "#054da2", "#ffffff"], "N", "déstockeur en zone commerciale, panneau bleu", "le dessin du mot"),
"stokomani": ("#d6006c", "X", "#ffffff", "#d6006c", "#d9dcdf", None, None, "boite", "panneau", 1.4, .3, [6, 1.8, "#d6006c", "#ffffff"], "N", "déstockeur, panneau rose vif", "le dessin du mot"),
"centrakor": ("#d5123a", "X", "#ffffff", "#d5123a", "#d9dcdf", None, None, "boite", "panneau", 1.3, .35, [5, 1.6, "#d5123a", "#ffffff"], "N", "bazar de zone commerciale, panneau rouge", "le dessin du mot"),
"foirfouille": ("#e2001a", "X", "#ffdd00", "#e2001a", "#e0dccf", None, "#ffdd00", "boite", "panneau", 1.3, .3, [5, 1.6, "#e2001a", "#ffdd00"], "N", "bazar, panneau rouge à lettres jaunes", "le dessin du mot"),
"bm": ("#1e3c8c", "X", "#ffffff", "#1e3c8c", "#d9dcdf", None, None, "boite", "panneau", 1.6, .35, [5, 1.6, "#1e3c8c", "#ffffff"], "N", "bazar, panneau bleu", "le dessin du mot"),
"tedi": ("#0b4ea2", "X", "#ffdd00", "#0b4ea2", "#d9dcdf", None, None, "boite", "panneau", 1.0, .4, None, "N", "bazar, panneau bleu à lettres jaunes", "le dessin du mot"),
"kiabi": ("#111532", "L", "#ffffff", "#111532", "#2b2a29", None, None, "boite", "haut", 1.6, .35, [7, 2, "#111532", "#ffffff"], "D 344_3087", "à Perpignan Sud : long bardage noir partagé avec Boulanger, lettres blanches", "le dessin du mot"),
"gemo": ("#2f3438", "X", *NEUTRE[::-1], "#d9dcdf", None, None, "boite", "panneau", 1.2, .35, None, "N", "couleur de l'enseigne non vérifiée, panneau neutre", "le dessin du mot"),
"chaussea": ("#e3000f", "X", "#ffffff", "#e3000f", "#d5d7d8", None, None, "boite", "panneau", 1.0, .35, None, "N", "chausseur de zone commerciale, panneau rouge", "le dessin du mot"),
"quick": ("#e3000f", "X", "#ffffff", "#e3000f", "#5b5452", "#8c8680", "#e3000f", "boite", "haut", .7, .5, [7, 1.6, "#e3000f", "#ffffff"], "N", "restaurant isolé sur son parking, lettres blanches sur bardage gris-brun", "le dessin du mot"),
"euromaster": ("#00377b", "X", "#ffffff", "#00377b", "#dfe1e2", None, None, "boite", "panneau", .9, .25, None, "N", "atelier de pneus, rangée de portes sectionnelles, bandeau bleu foncé", "le dessin du mot"),
"metro": ("#002d72", "X", "#ffe500", "#002d72", "#002d72", None, "#ffe500", "boite", "haut", 2.0, .2, [8, 2.2, "#002d72", "#ffe500"], "N", "grande boîte bleue, lettres jaunes", "le dessin du mot"),
}
# autres marques : le nom, la couleur du panneau et celle des lettres seulement. (motif, nom, fond, lettres, origine)
AUTRES = [
("renault", "Renault", "#1a1a1a", "#ffffff", "L"), ("peugeot", "Peugeot", "#16181a", "#ffffff", "X"), ("citro[eë]n", "Citroën", "#f2f2f2", "#d5281e", "X"), ("dacia", "Dacia", "#4d5a45", "#ffffff", "X"),
("^ford\\b", "Ford", "#00095b", "#ffffff", "L"), ("^opel", "Opel", "#f7d900", "#1a1a1a", "X"), ("toyota", "Toyota", "#eb0a1e", "#ffffff", "X"), ("volkswagen", "Volkswagen", "#001e50", "#ffffff", "X"),
("^nissan", "Nissan", "#1a1a1a", "#ffffff", "X"), ("^honda", "Honda", "#cc0000", "#ffffff", "X"), ("hyundai", "Hyundai", "#002c5f", "#ffffff", "X"), ("^porsche", "Porsche", "#1a1a1a", "#ffffff", "X"),
("^tesla", "Tesla", "#f2f2f2", "#cc0000", "X"), ("^audi\\b", "Audi", "#1a1a1a", "#ffffff", "X"), ("^kia\\b", "Kia", "#05141f", "#ffffff", "X"), ("^suzuki", "Suzuki", "#f2f2f2", "#003087", "X"),
("buffalo grill", "Buffalo Grill", "#b3121d", "#ffffff", "X"), ("domino", "Domino's Pizza", "#0072b5", "#ffffff", "L"), ("starbucks", "Starbucks", "#00704a", "#ffffff", "X"), ("^flunch", "Flunch", "#d8232a", "#ffffff", "X"),
("franprix", "Franprix", "#ec6237", "#ffffff", "L"), ("leader price", "Leader Price", "#e30613", "#ffffff", "L"), ("carglass", "Carglass", "#e4140a", "#ffdd00", "L"), ("^midas", "Midas", "#1a1a1a", "#ffd100", "X"),
("kiloutou", "Kiloutou", "#ffd100", "#1a1a1a", "X"), ("^loxam", "Loxam", "#e2001a", "#ffffff", "X"), ("cuisinella", "Cuisinella", "#e2001a", "#ffffff", "X"), ("^(cuisines? )?schmidt", "Schmidt", "#e30613", "#ffffff", "X"),
("socoo", "SoCoo'c", "#ef7d00", "#ffffff", "X"), ("^cr[ée]dit agricole", "Crédit Agricole", "#007d8f", "#ffffff", "X"), ("^la poste", "La Poste", "#ffd100", "#1f4696", "X"), ("^banque populaire", "Banque Populaire", "#0a4aa0", "#ffffff", "X"),
("caisse d.[ée]pargne", "Caisse d'Épargne", "#e2001a", "#ffffff", "X"), ("^bnp", "BNP Paribas", "#00915a", "#ffffff", "X"), ("^cr[ée]dit mutuel", "Crédit Mutuel", "#00529c", "#ffffff", "X"), ("^lcl\\b", "LCL", "#1c3f94", "#ffdd00", "X"),
("soci[ée]t[ée] g[ée]n[ée]rale|^sg\\b", "Société Générale", "#1a1a1a", "#e60028", "X"), ("^orange$", "Orange", "#ff7900", "#1a1a1a", "X"), ("^sfr\\b", "SFR", "#e2001a", "#ffffff", "X"), ("^bouygues", "Bouygues Telecom", "#109dba", "#ffffff", "X"),
("^zeeman", "Zeeman", "#ffd500", "#0a3a7a", "X"), ("^subway", "Subway", "#00573d", "#ffc20d", "X"), ("^foot locker", "Foot Locker", "#1a1a1a", "#e52935", "L"), ("^b ?& ?b h[oô]tel", "B&B Hotels", "#081c19", "#b1d600", "L"),
("^(bp|b\\.p\\.)\\b", "BP", "#007f3e", "#ffe500", "X"), ("^shell", "Shell", "#ffd500", "#dd1d21", "X"), ("^avia\\b", "Avia", "#d8232a", "#ffffff", "X"), ("^agip|^eni\\b", "Eni", "#ffd100", "#1a1a1a", "X"), ("^oil!", "OIL!", "#691e79", "#ffffff", "L"),
("banque postale", "La Banque Postale", "#1b3a7a", "#ffffff", "J"), ("^cic\\b", "CIC", "#0a6a9f", "#ffffff", "J"), ("optic 2000", "Optic 2000", "#0b2e6f", "#ffffff", "J"), ("^krys", "Krys", "#d8101c", "#ffffff", "J"),
("basic.?fit", "Basic-Fit", "#ff7a00", "#1a1a1a", "J"), ("orange bleue", "L'Orange Bleue", "#ef7d17", "#ffffff", "J"), ("^repsol", "Repsol", "#ff8200", "#ffffff", "X"), ("^cepsa", "Cepsa", "#d8232a", "#ffffff", "X"), ("^elan\\b", "Elan", "#f2f2f2", "#d8232a", "X"),
]
ENTREE = {"intermarche": "#c23a2e", "leroy_merlin": "#5b5348", "gifi": "#d3202e", "but": "#ed1c24", "kfc": "#c8102e", "super_u": "#4b5a63", "grand_frais": "#565c61", "leclerc": "#9fb2bd", "auchan": "#d8c9a8", "carrefour": "#b7bcc0"}   # teinte du portique ou de la tour
# enseignes dont seule la couleur a une source : même modèle que leur genre, dans cette couleur
SEULE = {}
ORIGINE = dict(L="logo SVG de Wikimedia Commons (Wikidata P154)", S="Simple Icons (CC0)", P="relevé sur photo, teinte à 15 % près", J="valeur actuelle du jeu, non vérifiée", X="choisie à l'oeil, à confirmer")

# plan type tiré de 214 parkings réels lus sur la photo aérienne (parking_type.py) ; « constaté » = mesuré, « usage » = cote courante à garder comme réglage
PARKING = {
    "cotes_d_usage_non_mesurees": ["longueur_place", "allee"], "contour": "surface OpenStreetMap amenity=parking ou BD TOPO equipement_de_transport ; jamais un rectangle inventé si l'une des deux existe",
    "m2_par_m2_de_magasin": [2.0, 3.2, 6.2], "places_pour_1000_m2": [19, 29, 42], "largeur_place": 2.5, "longueur_place": 5.0, "allee": 6.0,
    "trame": "sens lu sur la photo ; à défaut, axe de la façade d'entrée (écart médian constaté 1,9 degré, 157 parkings sur 211 à moins de 10 degrés)",
    "traits": "places posées des deux côtés des allées OpenStreetMap (service=parking_aisle, connues pour 206 parkings sur 216) ; sans allée : 61 % de la surface a ses traits perpendiculaires à la façade d'entrée, 39 % parallèles",
    "devant_l_entree": "bande libre de 6 à 8 m (trottoir, passage piéton, places larges marquées en bleu) : usage, à régler",
    "chariots": "un abri contre la façade d'entrée et un îlot au milieu du parking au-delà de 100 places : usage ; 31 abris seulement sont dans OpenStreetMap",
    "ombrieres": "OpenStreetMap generator:source=solar hors bâtiment, ou building=roof / carport : 66 ombrières, 36 468 m2, 17 parkings ; la photo complète (Canohès, Auchan Supermarché 349_3083)",
    "arbres": "positions lues sur la photo ou le LiDAR, jamais une rangée inventée", "lampadaires": "aux deux bouts des rangées, un tous les 25 à 30 m : usage, aucun relevé",
    "sol": "bitume gris clair usé (175, 176, 175 sur la photo aérienne), traits blancs, flèches aux accès", "taille_mediane": {"moins de 1000 m2": [90, 4340], "1000 à 3000 m2": [150, 5360], "plus de 3000 m2": [401, 13200]},
}

f = sys.argv[1]; D = json.load(open(f)); M = json.load(open(sys.argv[2]))["magasins"] if len(sys.argv) > 2 else []
G = {}
for m in M:
    if m["enseigne"]:
        G.setdefault(m["enseigne"], []).append(m)
med = lambda L: round(statistics.median(L), 1) if L else None
for e in D["enseignes"]:
    for k in [k for k in e if k not in ("id", "nom", "motif", "genre")]:
        del e[k]
    t = T.get(e["id"])
    if t:
        dom, o, let, fond, bar, sou, acc, vol, pose, h, vit, tot, vu, rec, pas = t
        e["couleurs"] = {k: v for k, v in dict(dominante=dom, lettres=let, panneau=fond, bardage=bar, soubassement=sou, accent=acc).items() if v}
        e["origine_couleur"] = [ORIGINE[c] for c in o.split()]
        e["batiment"] = dict(volume=vol, vitrage=vit, **({"teinte_entree": ENTREE[e["id"]]} if e["id"] in ENTREE else {})); e["enseigne"] = dict(pose=pose, hauteur_lettres=h)
        if tot:
            e["totem"] = dict(h=tot[0], l=tot[1], fond=tot[2], lettres=tot[3])
        e["reconnait"], e["ne_pas_dessiner"], e["vu"] = rec, pas, vu; e["a_confirmer"] = vu == "N"
    elif e["id"] in SEULE:
        c, o = SEULE[e["id"]]; e["couleurs"] = dict(dominante=c); e["origine_couleur"] = [ORIGINE[o]]; e["a_confirmer"] = True
    else:
        e["a_confirmer"] = True
    L = G.get(e["id"], [])
    if L:
        S = [m for m in L if m["nature"] == "magasin"] or L
        e["dans_le_66"] = {k: v for k, v in dict(nombre=sum(m["nature"] == "magasin" for m in L), stations=sum(m["nature"] == "station" for m in L), aire_mediane=med([m["aire"] for m in S if m.get("aire")]), hauteur_mediane=med([m["h"] for m in S if m.get("h")]),
                                                facade_entree_mediane=med([math.dist(m["entree"][:2], m["entree"][2:]) for m in S if m.get("entree")])).items() if v}
D = dict(regles="Nom écrit en toutes lettres dans la police du jeu, couleurs dominantes et forme du bâtiment. Jamais de logo, de personnage ni de dessin de lettres d'une marque. Hauteurs de lettres et tailles de totem estimées à l'oeil sur les photos : à régler une fois dans le jeu.", origine_des_mesures="OpenStreetMap (ODbL) et BD TOPO (Etalab 2.0), mesures du 24/12/2026", parking_type=PARKING, enseignes=D["enseignes"])
open(f, "w").write("{\n" + ",\n".join(f'"{k}": {json.dumps(D[k], ensure_ascii=False)}' for k in ("regles", "origine_des_mesures", "parking_type")) + ',\n"enseignes": [\n' + ",\n".join(json.dumps(e, ensure_ascii=False) for e in D["enseignes"]) + '\n],\n"autres": [\n' + ",\n".join(json.dumps(dict(motif=m, nom=n, fond=a, lettres=b, origine=ORIGINE[o]), ensure_ascii=False) for m, n, a, b, o in AUTRES) + "\n]}\n")
print(len(D["enseignes"]), "enseignes ;", len(T), "décrites ;", sum(not e["a_confirmer"] for e in D["enseignes"]), "vues sur une photo ;", sum("couleurs" in e for e in D["enseignes"]), "avec une couleur")
