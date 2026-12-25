# Version 2 du jeu : contrat technique commun

But fixé par alex le 22/12/2026 : finir le jeu sur tout le département 66. Bâtiments, routes, panneaux et formes les plus réalistes possible ; voiture et avion agréables ; facile pour un enfant de 6 ans sur tablette ; conduite automatique et automatique accélérée.

Consignes d'alex déjà données, toujours valables :
- Routes bien plates, sans bosses (« ça saute comme un chemin de terre » = échec). Séparateur central sur autoroute. Ponts propres.
- Sol : pas de photo aérienne pixelisée sous les roues. Décor doux et arrondi, pas « pixelisé ». La photo ne sert qu'à teinter, et à regarder de loin.
- Panneaux au style et aux couleurs officiels français. Panneaux de direction seulement sur les grands axes (ronds-points, carrefours de nationales et départementales), avec les deux prochaines villes. Panneau d'entrée de village.
- Commerces OpenStreetMap avec leur nom en devanture, écoles et mairies affichées au passage.
- Vitesse maximale au choix du joueur, jusqu'à 200 km/h. Pentes ressenties. Vol à basse altitude possible.
- Tablette : commandes jamais cachées sous la barre du navigateur, pas de zoom par erreur, direction douce.
- Comptes : compte obligatoire après 5 minutes de jeu, stats, routes des autres (API https://bertrand.al/jeu-api). On garde. Crédit auteur en bas à gauche et nom « Jumeau numérique de la France », projet personnel non officiel : on garde.
- Textes et commentaires en français, sans tiret long ni demi-cadratin. Aucune IA pendant le jeu. Zéro euro : données ouvertes, GitHub Actions, GitHub Pages.

## Direction visuelle (alex, 22/12/2026, en cours de construction) : prime sur le reste
Mots d'alex : « moins style Minecraft et pixelisé, mais plus de la vraie 3D, genre GTA. Dans la mesure du possible bien sûr. »
Référence : le rendu d'un GTA (volumes pleins, lumière chaude, matières, reflets, vie dans la rue), tenu dans un navigateur et sur tablette. L'ambiance reste celle d'un jeu pour enfant : ni violence, ni armes, ni marque ou élément copié de GTA.

Refusé à la relecture, pour tous les domaines :
- Cube ou boîte brute visible à moins de 60 m : véhicule, meuble, arbre, rocher, piéton, bâtiment sans détail. Les formes courbes sont lissées (normales douces), les arêtes vues de près sont adoucies ou bordées.
- Pixels ou carrés visibles : `NearestFilter` interdit ; mipmaps et anisotropie (8 sur bureau, 4 sur tablette) partout ; pas de carrés de 1, 2 ou 5 m au sol, pas de bord de route ni de rivage en escalier.
- Matière trop grossière : à moins de 10 m, viser 200 pixels par mètre sur la route et le sol, 100 sur les façades (texture répétée plus variation à grande échelle, jamais la photo aérienne).
- Aplat uni sans matière, ou façade peinte à plat. Le relief compte : fenêtres en retrait, volets, débords de toit, bordures de trottoir, glissières en vraie géométrie de près ; normal map au-delà.
- Répétition visible du même motif, du même arbre ou de la même maison côte à côte.

Attendu, par domaine :
- Tous : matériaux `MeshStandardMaterial` (couleur, rugosité, normales) qui réagissent à la même lumière et à `J.envCiel`. Teintes naturelles du Roussillon, jamais fluo.
- Lointain et ciel : ombres douces et stables, occlusion ambiante (GTAO ou équivalent sur bureau, version peu coûteuse ou précalculée sur tablette), anticrénelage, étalonnage des couleurs chaud, léger halo du soleil. Tout ce qui est post-traitement est coupé aux niveaux 0 et 1 de `J.qualite` et mesuré.
- Véhicules : carrosseries galbées, vernis et reflets, vitres, jantes, intérieur visible ; caméra basse et dynamique.
- Bâtiments : occlusion au pied des murs et sous les toits (couleur de sommet suffit), vitres qui reflètent le ciel.
- Nature : feuillages en cartes découpées à normales arrondies, jamais des polyèdres ; herbe et buissons au bord de la route ; eau avec reflets.
- Routes : grain, usure, réparations, traces, bas-côtés sales, marquage net.
- Panneaux, décor, trafic : piétons et voitures garées crédibles, rues habitées, câbles, terrasses, lampadaires.

Arbitrage : la fluidité passe avant l'effet (30 images par seconde sur tablette, 60 sur bureau). Une matière et une lumière justes valent mieux que plus de triangles.

## Règles de travail entre agents
- Un agent = un domaine = ses fichiers. On ne modifie pas les fichiers d'un autre domaine ; besoin d'un changement ailleurs : le noter dans son compte rendu (ou petit correctif évident et signalé).
- Dossier de travail : le sien (worktree git indiqué dans la mission), branche `v2-<domaine>`. Commits fréquents. `git push -u origin v2-<domaine>` est autorisé (aucune mise en ligne ne part de ces branches). JAMAIS de push sur `main`, JAMAIS de lancement des workflows « Jeu », « Zone », « Publier la zone K », jamais de publication.
- VPS chargé (peu de mémoire, processeur bridé) : calcul lourd et captures sur GitHub Actions (`gh workflow run blocs.yml --ref v2-<domaine>`, puis `essai.yml`). En local, seulement des vérifications courtes, une à la fois : `flock /tmp/canohes-v2.verrou <commande>`. Jamais de `pkill` par nom ; on n'arrête que ses propres processus.
- Python : `/home/alex/projets/canohes-monde/.venv/bin/python` (pas d'osmium en local).
- Une capture se regarde (outil Read sur le PNG) avant de dire que c'est bon. Dire ce qui n'est pas vérifié.
- /tmp est en mémoire vive : fichiers de travail dans `v2/essais/tmp/` (ignoré par git), à vider à la fin.

## Repères
- Monde : Lambert-93 (EPSG:2154), mètres. Bloc `ix_iy` = carré de 2 000 m, coin sud-ouest (ix*2000, iy*2000). Altitude : NGF absolue partout.
- Générateur : coordonnées locales au bloc, x vers l'est, y vers le nord, z = altitude absolue (tableaux float64).
- Jeu : `x, y` = Lambert-93 absolu (nombres JS), `z` = altitude. Scène three.js : X = x - F.x, Y = z, Z = -(y - F.y), F = origine flottante. Toujours passer par `J.monde.versScene(x, y, z, cible)`.
- Cap : radians, 0 = est, sens trigonométrique (cos = x, sin = y). `mesh.rotation.y = cap` oriente vers l'avant un modèle construit avant vers +X.

## Fichiers d'un bloc : `<ix>_<iy>/`
- `d.bin` : détail (gzip). `l.bin` : version légère pour voir loin (gzip). `p.jpg` : photo aérienne 1024 x 1024 du bloc (2 m par pixel).
- Conteneur `d.bin` et `l.bin` après gzip : `u32 longueur du JSON`, JSON utf-8, bourrage à 4 octets, puis les tableaux binaires (chacun aligné sur 4 octets). Référence d'un tableau dans le JSON : `[décalage, nombre, type]`, type parmi `i8 u8 i16 u16 i32 u32 f32`, décalage compté depuis le début de la zone binaire.

JSON de `d.bin` :
```
{ v:2, bloc:[ix,iy], dep:"66",
  ter:{ n:401, pas:5, h:[...u16], z0, dz },            altitude = z0 + h*dz, ligne 0 = sud, colonne 0 = ouest, noeuds communs avec les voisins
  occ:{ n:2000, d:[...u8] },                            1 bit par m2, ligne 0 = nord, 1 = obstacle (bâtiment, glissière, muret)
  sol:{ n:1000, d:[...u8] },                            nature du sol, 2 m par pixel, ligne 0 = nord (voir plus bas)
  tuiles:{ "i_j":{ <couche>:{ pos:[...u16], o:[x,y,z], e:[ex,ey,ez], uv?:[...i16], col?:[...u8], sty?:[...u8] } } },
  routes:[ ... ], villes:[[nom,[[x,y],...]],...], ... clés ajoutées par chaque domaine ... }
```
- Tuiles de 500 m (4 x 4), triangles non indexés. `pos` est quantifié sur 16 bits dans la boîte (o, e) en repère three.js local au bloc : X = x_local, Y = altitude, Z = -y_local ; valeur = o + e * pos/65535. `uv` = valeur/64. `col` = 3 octets sRGB par sommet. `sty` = 1 octet par sommet (indice de style, libre pour le domaine propriétaire de la couche).
- Couches et propriétaires : `chaussee`, `marquage`, `trottoir`, `ouvrage`, `rail` (Routes) ; `murs`, `toits`, `details` (Bâtiments) ; `eau`, `cultures` (Nature) ; `mobilier` (Panneaux et décor) ; `plein` (tout le monde, couleur simple).
- `routes` : `{ p:[x,y,z, x,y,z, ...], l:largeur, n:nature, s:sens, nom, num, niv, imp, urb, v:km/h, vo:voies, a:"x,y", b:"x,y" }`. x, y locaux au bloc (2 décimales), z = hauteur EXACTE de la surface de la chaussée. nature : 0 route à 1 chaussée, 1 route à 2 chaussées, 2 autoroute, 3 bretelle, 4 rond-point, 5 chemin ou route empierrée. sens : 0 double, 1 dans le sens des points, -1 inverse. niv : niveau (0 sol, 1 pont, -1 tunnel). a, b : extrémités du tronçon d'origine en Lambert-93 arrondies au mètre (clé des noeuds du réseau).
- Nature du sol (`sol`) : 0 herbe rase, 1 friche ou garrigue, 2 terre nue ou labour, 3 vigne, 4 verger, 5 sous-bois feuillu, 6 sous-bois résineux, 7 roche, 8 sable, 9 cour, gravier ou sol urbain clair, 10 bitume (parking, cour), 11 pelouse alpine, 12 prairie, 13 fond d'eau, 14 terrain de sport en herbe, 15 jardin, 16 terre battue, 17 ballast.

JSON de `l.bin` : `{ v:2, bloc, ter:{ n:101, pas:20, h, z0, dz }, tuiles:{ "0_0":{ bati:{pos,o,e,col}, eau:{...} } }, arbres:{...} }`.

## Générateur : `v2/generateur/`
- `bloc.py` lance dans l'ordre, pour chaque module présent : `preparer(ctx)` de relief, routes, nature, batiments, panneaux, decor, puis `construire(ctx)` dans le même ordre, puis `leger.construire(ctx)`, puis `export.ecrire(ctx)`.
- `contexte.py` : classe `Ctx` (données, relief, photo, accumulateurs). Outils : `ctx.couche(nom)` (liste de (géométrie locale, propriétés)), `ctx.zsol(P)` relief brut lissé, `ctx.z(P)` relief FINAL (grille de 5 m, après aplanissement sous les routes), `ctx.hobj(x, y)` hauteur du sursol laser, `ctx.teinte(x, y, k)` couleur de la photo, `ctx.ajoute(couche, tri, col=, uv=, sty=)`, `ctx.meta` (dictionnaire exporté dans le JSON), `ctx.occ` (obstacles 1 m), `ctx.sol` (nature du sol 2 m), `ctx.rng`.
- Un objet appartient au bloc qui contient son centre ; surfaces continues (route, eau) coupées exactement au bord. Tout calcul qui touche au bord doit donner le même résultat des deux côtés (marge de 150 m, pas d'aléa dépendant de l'ordre : graine tirée des coordonnées avec `ctx.alea(x, y)`).
- `v2/departement/` : données communes calculées une fois (réseau, lointain, lieux), publiées avec le jeu dans `donnees/`.

## Jeu : `v2/jeu/` (modules ES, three.js et fflate par npm, assemblage par esbuild)
- `src/main.js` crée l'objet partagé `J` puis appelle `init(J)` de chaque module, et `maj(J, dt, t)` à chaque image pour ceux qui l'exportent.
- `J` : `scene`, `sceneLoin` (dessinée avant, sa propre profondeur), `camera`, `cameraLoin`, `renderer`, `qualite` `{ niveau:0..3, ombres, pixel, rayon, rayonLeger, tactile }`, `soleil` (lumière), `monde`, `joueur`, `entrees`, `reseau`, `auto`, `ui`, `son`, `options`, `bus` (événements).
- `J.joueur` : `{ mode:'voiture'|'avion', x, y, z, cap, v (m/s), tangage, roulis, dir (-1..1), vehicule, auSol }`.
- `J.entrees` : `{ gaz, frein, dir, monte, main (frein à main), klaxon }`, gaz et frein 0..1, dir -1 (droite) .. 1 (gauche), monte -1..1. Écrit par `interface/commandes.js`, ou par le pilote automatique quand `J.auto.actif`.
- `J.monde` : `solEn(x,y)` relief ; `hauteurEn(x,y,zRef)` surface roulable (route, pont ou relief) ; `routeEn(x,y,zRef,rayon)` route la plus proche `{r, d, u, z, cap, lateral, x, y}` ou null ; `obstacleEn(x,y)` ; `natureEn(x,y)` ; `blocEn(x,y)` ; `versScene(x,y,z,cible)` ; `F` origine flottante ; `pret(x,y)`.
- Blocs : `J.monde.surBloc(function*(b) { ... yield; })` pour construire les objets d'un bloc par petites tranches (rendre la main avec `yield` toutes les 1 à 2 ms) ; `J.monde.surDecharge(b => ...)`. `b` = `{ cle, ix, iy, x0, y0, meta, tab(ref) (tableau typé), groupe (THREE.Group posé en (x0, 0, -y0)), leger }`. Tout ce qui est ajouté à `b.groupe` est libéré tout seul ; marquer `materiau.userData.partage = true` pour les matériaux partagés, `texture.userData.partage = true` pour les textures partagées.
- Couches : `J.monde.couche(nom, { materiau, ombre, recoit, ordre })` déclare le matériau d'une couche ; une couche inconnue prend le matériau `plein`.
- Événements `J.bus.emet(nom, donnees)` / `J.bus.ecoute(nom, fn)` : `commune` {nom}, `lieu` {nom, type}, `mode` {mode}, `auto` {actif, vitesse, destination}, `arrivee` {destination}, `choc` {force}, `teleport` {x,y}, `option` {cle, valeur}.
- Budget tablette : moins de 1,2 million de triangles et de 350 appels de dessin par image, moins de 500 Mo. Bureau : le double.
- Pas de dépendance réseau pendant le jeu, sauf blocs, API des comptes, géocodage IGN et mesure d'audience.
- Sources affichées dans le jeu : IGN (BD TOPO, LiDAR HD, BD ORTHO), RPG, cadastre, © contributeurs OpenStreetMap, Copernicus, textures CC0.

## Interfaces entre domaines (chacun fournit les siennes, appelle les autres avec `?.`)
- Véhicules : `J.changeMode('voiture'|'avion')`, `J.teleporte(x, y, cap)` (charge les blocs, pose sur la route la plus proche en voiture), `J.remetSurRoute()`, `J.klaxonne()`, `J.vehicules` = `[{ id, nom, mode, icone }]`, `J.choisitVehicule(id)`, `J.vueSuivante()`, `J.modeles.fabrique(id, options)` → `THREE.Group` (avant vers +X, posé à y = 0, roues dans `userData.roues`), utilisé aussi par le trafic.
- Conduite automatique : `J.reseau` = `{ pret, noeuds, plusProche(x, y), itineraire({x,y}, {x,y}) → { longueur, duree, points:[[x,y],...], etapes } | null, dessine(boite, fn) }` ; `J.auto` = `{ actif, rapide, destination, restant, lance({ destination?, rapide? }), accelere(bool), arrete() }`. Sans destination : promenade par les belles routes. Marche en voiture ET en avion. Toucher la direction ou le frein rend la main au joueur. Écrit `J.entrees` ou pilote directement `J.joueur`, au choix du domaine, mais la voiture reste sur sa voie, à droite, sans à-coups.
- Allures du pilote : `J.auto.allure` = `tortue` | `lievre` | `fusee` (`J.auto.rapide` reste compris) ; `J.ui.allureChoisie()` rend la dernière allure choisie par le joueur. Événement `ruefermee` (bus) : l'arrivée d'un bloc vient de fermer une rue en escalier, le pilote refait son trajet. `J.auto.tempsReel` n'existe qu'avec le banc d'essai (`conduite/banc.js`).
- Lointain et ciel : `J.lointain.solEn(x, y)` altitude grossière partout (undefined hors carte), `J.heure` (0..24), `J.regleHeure(h)`, `J.mesure` = `{ triangles, appels }` cumulés de l'image, `J.regleQualite(niveau)`.
- Interface enfant : `J.ui.annonce(texte, { icone, duree, voix, type })`, `J.lieux` (destinations de `donnees/lieux.json` : `{ nom, x, y, cap?, type, icone, enfant, texte }`), `J.voix.dit(texte)`.
- Bouton « Route » (`interface/bouton_route.js`, `#b-route`) : seul bouton de retour, permanent pendant qu'on conduit soi-même une voiture, appelle `J.remetSurRoute()` dès que le doigt se pose. Il s'anime si `J.joueur.coince`, si `J.joueur.propose`, ou après 1,5 s d'accélérateur sans avancer ; jamais parce que la voiture est hors de la route. Aucun texte, aucune voix, aucune mission ne reproche de quitter la route.
- Panneaux et décor : `J.objets.lieuProche(x, y)` → `{ nom, type, couleur, lien, x, y }` ou null.
- `J.options` : `vmax` (km/h), `aide` (aide à la conduite, vrai par défaut), `son`, `voix`, `trafic`, `heure`, `qualite`. Enregistrées dans localStorage par l'interface ; changement annoncé par l'événement `option`.
- **Le volant est au joueur** (consigne d'alex du 23/12/2026) : dès qu'il touche à la direction, elle passe à 100 %, sur la route comme dans l'herbe, sur les trottoirs ou en plein champ. Rien ne le ramène vers la route et rien ne le bride hors de la route : le sol change l'adhérence et les secousses, jamais la vitesse permise (seule l'eau freine). L'aide se limite à : suivre la route mains lâchées quand la voiture est déjà dans l'axe, lever le pied avant un virage de la route ou un mur, dégager une voiture collée à un mur. Un carrefour ne fait ralentir que si l'aide va elle-même y tourner. Vérifié par `v2/essais/test_volant_libre.mjs` et `v2/essais/test_liberte.mjs` (comparé à une voiture sans aide), et dans le vrai jeu par « libre » (`v2/essais/test_libre_navigateur.mjs`).
- `vehicules/bas_cote.js` : hauteur du trottoir et de l'accotement dessinés, lue sous les roues du joueur (jamais en conduite automatique). `J.monde.hauteurEn` rend toujours le relief, qui passe dessous.
- Ordre de `init` et de `maj` : voir `src/main.js`. Tous les fichiers de module existent déjà ; on les remplit, on n'ajoute pas d'import dans `main.js` (un domaine peut créer d'autres fichiers et les importer depuis les siens).
- Données statiques du jeu : `v2/jeu/public/` (textures CC0, sons, images), copiées telles quelles dans le site. Budget total 12 Mo, chargées à la demande si possible. Licences notées dans `v2/jeu/public/LICENCES.md` (une section par domaine).
- Données calculées une fois : `python v2/departement/<reseau|lointain|lieux>.py <communs> <sortie>`, publiées dans `donnees/`.

## Ajouts constatés à l'intégration (22/12/2026)
- `d.bin` : `routes[].dv` (dévers en millièmes par point, positif quand la gauche monte, lu par `J.monde.hauteurEn`) ; `trous` (`[[i, j], ...]` mailles de relief de 5 m retirées aux entrées de tunnel) ; `giratoires`, `peages`, `monuments_modeles` (ouvrages déjà dessinés par Routes : viaduc Séjourné, pont Gisclard) ; `bati` (`vitrines`, `entrees`, format en tête de `batiments.py`).
- `l.bin` : `boites` (bâtiments simplifiés, codage dans `leger.code_boites`, affichage dans `rendu/loinbati.js`). Depuis le 24/12/2026, `h` est la hauteur à l'égout, `p` la montée du toit en décimètres, et l'octet `m` dit la forme : murs visibles (1, 2, 4, 8), puis 0 plat, 16 deux pans, 32 croupes, 48 un pan (64 : il monte de l'autre côté). Un bloc sans `p` se lit comme avant.
- `J.monde.vise = [[x, y], ...]` : points du trajet à charger d'avance (pilote automatique). `J.monde.indexRelief(cel, pas)` : partagé avec le lointain. `J.trafic.feu(x, y, cap, t)` : état d'un feu tricolore, commun au trafic, au pilote et au décor.
- Assemblage : `SANS_COMPTE=1` donne la version d'essai à partager (ni compte, ni limite de 5 minutes, ni mesure d'audience).
- Un bloc peut n'avoir aucune route (montagne, mer) : tout module du générateur doit le supporter.
- Couche `bordure` (Routes, bordures de trottoir affichées de près). `meta.escaliers` = `[{p, nom, a, b}]` : rues interdites aux voitures. `meta.peages` = `[x, y, angle, largeur, z, voies, profondeur, [sens par voie]]`. Dans `chaussee`, le bleu de la couleur donne le type de bord (0 enrobé, 0,5 terre, 1 caniveau).
- Bâtiments : `meta.bati.lots`, `bati.objets`, `bati.tuiles` (version lointaine par lots, objets de façade, baies modelées de près), format en tête de `batiments.py`.
- Les tableaux d'une tuile (position, couleur, uv) sont vidés une fois envoyés à la carte graphique : on ne les lit que dans un constructeur `surBloc`. `bloc.meta.tuiles` n'existe plus. `J.etapes` et `J.monde.enAttente(rayon)` disent où en est la préparation.
- En mer, `natureEn` peut répondre 8 (sable) : tester aussi `solEn(x, y) < -0.4`.

## Vitesse du pilote automatique (alex, 23/12/2026)
Mots d'alex : « l'option pour aller vite, je veux que ça aille encore plus vite des fois, rouler peut-être à 200 km/h par exemple, ou 300 km/h, et je parle du mode automatique ». Trois allures : Tortue (vitesse autorisée), Lièvre (pointes à 200 km/h), Fusée (300 km/h et plus sur route dégagée).

## Format 3 des blocs et chargement (domaine Lointain, 23/12/2026)
- Quatre fichiers par bloc : `d.bin` (tout ce qui se voit de loin ou sert à rouler), `n.bin` (vu seulement de près : couches `details` et `bordure`, `bati.objets`, `bati.tuiles`), `l.bin`, `p.jpg`. Toute mise en ligne doit copier `n.bin`. Le jeu lit encore les blocs de format 2.
- Codage : `v2/generateur/compact.py` (maillages rangés de voisin en voisin, positions au centimètre, annoncées d'après les triangles voisins) et `export.Boite` (4e élément d'une référence = transformation). Décodage : `v2/jeu/src/noyau/decode.js`, utilisable dans Node (`decompresse`, `ouvre`, `routes`, `couche`). Essai aller et retour : `v2/essais/test_format.mjs`.
- Rien ne change pour les modules du jeu : `b.tab(ref)`, `b.meta.routes[].p` et `dv`, couches déclarées par `J.monde.couche`. Nouveau : `J.monde.surPres(function*(b) { ... })`, appelé quand `n.bin` arrive (parfois plusieurs secondes après `surBloc`) ; `mesh.userData.ou` = tuile « i_j » ; `mesh.userData.cases` = cases visibles (`debuts`, `fins`, `boites`, et pour les murs `lot`, `genre`, `lots`).
- L'échelle d'un maillage de couche vaut 655,35 m : son emprise réelle est dans `geometry.boundingBox` (0..1) et `userData.cases.tout`, pas dans `scale`.
- Bâtiments : la version complète ou simplifiée d'un lot de 125 m est choisie par `rendu/plages.js` (`MURS_PRES`).
- Calcul complet : `gh workflow run blocs.yml -f blocs=tout -f paquets=20`. Le travail `controle` relit la fiche de chaque bloc, dit ce qui manque et range dans l'artefact `complet` où prendre chaque bloc, avec une répartition en six sites. Reprise : même commande avec `-f precedent="<numéros des calculs>"`.
- Un module du générateur en échec laisse le bloc sortir sans lui, et le contrôle le refuse : corriger, puis relancer avec `precedent`, seuls les blocs refusés (ou dont l'artefact a disparu) sont refaits.
- Durées limitées dans `lot.sh` : 10 minutes par essai de téléchargement, 20 par bloc (le plus lent observé en prend 5). Un bloc coupé manque au contrôle.
- Photo du sol : `monde.js` attend `p.jpg` avant de construire un bloc (quatre secondes au plus de près ; au loin le bloc n'est pas montré sans elle). Sans photo, le relief serait d'un beige uni. La matière du sol se déclare par `J.monde.relief(f)` pendant l'initialisation : les premiers blocs l'attendent.
- Rien ne doit se créer en pleine partie avec un shader nouveau : créer l'objet, même invisible, avant `chauffe` (`rendu/scene.js`), qui compile tout derrière l'écran d'attente. Un `BatchedMesh` vide doit déjà porter ses attributs.
- Essais qui lisent `d.bin` directement (`test_routes.py`, `test_autopilote.mjs`) : convertir d'abord les blocs, `node v2/essais/deserre.mjs <blocs> <sortie> [ix_iy ...]` récrit du format 2.
- Shaders : tout ce qui peut apparaître en pleine partie doit avoir été dessiné une fois derrière l'écran d'attente. `plages.montreTout` montre les objets déjà dans la scène, même cachés ou vides ; ce qui se crée plus tard (trafic, trains, avion) a son exemplaire dans `figurants` (`rendu/scene.js`).
- `J.qualite.finitions` : niveau des finitions et des ombres. Il vaut `niveau`, sauf quand le jeu baisse lui-même la qualité en pleine partie : il reste alors à 2 pour ne rien recompiler.
- Modèles du trafic : `trafic.bin` et `outils/vehicules_trafic.mjs` n'existent plus, chaque `public/vehicules/<id>.glb` porte ses niveaux de détail (`outils/blender/vehicules_glb.mjs`).
- Mesures : `v2/essais/perf.mjs`, options en tête du fichier (`auto=fusee`, `vers=X_Y` dans les blocs construits, `reseau=20`, `coupe` pour le profil). Il nomme les objets qui font compiler un shader en pleine partie.

## Fluidité sur vraie carte graphique (domaine Lointain, 23/12/2026)
- Mesure : `v2/essais/carte.mjs` (mode d'emploi en tête), sur une machine à carte graphique ; toujours la même mesure avant et après, et l'option `vrai` pour compter comme un joueur. Un navigateur sans écran lancé en Vulkan recopie chaque image au processeur : ses images par seconde ne disent rien du jeu, passer par `--use-angle=gl-egl`.
- Une matière ne sert qu'à une sorte d'objet : simple, répété (`InstancedMesh`) ou groupé (`BatchedMesh`). Partagée, three.js rebâtit la clé de son programme à chaque passage de l'un à l'autre. Copie : `jumelle(m)`, et pour l'ombre `ombrePropre(o)` (`rendu/ombres.js`). Matière transparente à double face : `forceSinglePass: true`.
- Travail de fond par petites tranches : `finTranche(J, ms)` et `compte(J, debut)` (`noyau/tranche.js`) partagent le temps d'une même image entre les domaines.
- Préparation avant de jouer : `aPart(f)` (`noyau/a_part.js`) fait un calcul hors du fil principal ; `noyau/images.js` rend les pixels d'une image de la même façon. Un module qui exporte `lisAvance(J)` est appelé dès l'ouverture de la page. Un fichier lu au démarrage par tous les appareils se déclare aussi dans les `preload` d'`index.html`, avec `as="fetch" crossorigin` s'il est lu par `fetch`.
- Une toile 2D qui devient une texture en pleine partie : `willReadFrequently`, un pixel relu après chaque dessin, puis les pixels relus par bandes dans une `DataTexture` sans retournement (`objets/planche.js`). Envoyée telle quelle, une toile de 2048 × 1024 fige l'image 45 à 60 ms.
- `createImageBitmap` avec réduction ou retournement travaille sur le fil qui l'appelle (16 ms par photo) : passer par `image()` de `noyau/images.js`.
- Dans un shader, pas de `discard` avant un `dFdx`, un `fwidth` ou une lecture de texture : retenir le trou dans une variable et le percer à la fin (traits noirs et halos blancs sous OpenGL, invisibles ailleurs).

## Réalité d'abord (alex, 24/12/2026) : prime sur les règles de style plus anciennes
Mots d'alex : « les bâtiments correspondent pas à la réalité, surtout les toits », trop de toits plats, de terrasses et de gros balcons modernes ; pas de goudron sur des parkings ; supermarchés pas reconnaissables ; murets au milieu de la route ou au mauvais endroit ; clôtures et fenêtres là où il n'y en a pas. « Tout le département, pas que Canohès. »
- Rien n'est tiré au sort quand une donnée publique dit la réalité. Ordre des preuves : relevé (laser, orthophoto 20 cm et infrarouge, photos de rue), fichier (fonciers, BDNB, BD TOPO, OCS GE, OpenStreetMap), voisins, puis habitude du territoire. Le tirage ne sert plus qu'aux petites variations de teinte.
- Une règle doit tenir dans les neuf territoires de `v2/essais/territoires.json` (25 communes), pas seulement en plaine : lauze et ardoise en montagne, vrais immeubles à balcons dans les stations.
- Aucun objet haut sur une surface roulable (route, rond-point, bretelle, pont, chemin) : `v2/generateur/roulable.py` le dit, tout le monde s'en sert.
- Données communes : un module par sujet dans `v2/departement/` (`parkings.py`, `magasins.py`, `clotures.py`, `batiments_reels.py`), lancé par `communs.py`, un fichier par sujet dans `communs/`.
  `parkings.geojson` : EPSG:2154, une surface par parking, propriétés `id, source, surface (étiquette OSM ou null), capacite, nom, acces, magasin (id ou null)` ; `parkings_places.json` : places peintes calculées.
  `magasins.json` : `id, enseigne (clé de donnees66/enseignes.json), nom, x, y, batiments [cleabs], entree [ax, ay, bx, by] (mur d'entrée), parking (id ou null)`.
- Nature du sol : deux codes de plus, 18 béton, 19 dallage ; 9 reste cour et gravier.
- Enseignes : nom en toutes lettres dans une police libre et couleurs dominantes. Aucun logo, aucun dessin protégé recopié.

### Bâtiments réels et façades (domaine Façades, 24/12/2026)
- `communs/batiments_reels.npz` : une ligne par bâtiment BD TOPO du département (année, matière du mur et du toit, niveaux, logements, balcon, côtés vitrés, volets, propriétaire public), tirée de la BDNB 2025-07-a (fichiers fonciers, diagnostics) et des parcelles des personnes morales de la DGFiP. `communs/parcelles_publiques.npz` : parcelles de l'État, des collectivités et des bailleurs. Refaire : `python v2/departement/batiments_reels.py communs` (lancé par `communs.py`, 100 Mo lus à distance).
- `communs/couleurs_murs.npz` : teinte propre des 6 400 bâtiments vus en rue, lue sur 4 460 photos Panoramax (`v2/departement/couleurs_murs.py`, relevé rangé dans `v2/departement/releves/`). Les autres bâtiments tirent dans `v2/generateur/donnees66/palettes_murs.json` : murs par territoire, âge et matière, volets comptés à l'oeil. Une seule porte d'entrée : `batiments_couleurs.couleur(b, ctx)` ; ne pas remettre de liste de couleurs ailleurs. Une couleur de mur se donne toujours en teinte vraie : la courbe de l'écran est ôtée dans `batiments_couleurs.ecran`.
- Teintes et clartés : `couleurs_murs.vraisemblable()` ôte le bleu du ciel des murs lus à l'ombre (80 façades regardées), `teintes_murs()` donne la clarté : mesurée au soleil contre la chaussée, sinon tirée ; un mur nu prend celle de la pierre du pays (`CLARTE_PIERRE`). Pierre ou enduit : `batiments_couleurs.matiere()` suit la photo quand elle est sûre (empreintes de 13 933 façades, apprises sur 248 regardées), sinon le choix des façades.
- Limite du relevé : deux passages différents dans une rue de maisons accolées ne tombent d'accord sur la maison qu'une fois sur quelques-unes (GPS à 3 ou 5 m). La gamme d'une rue est juste, la couleur d'une maison donnée l'est moins ; pour une maison qu'on connaît, l'écrire dans `styles/batiments.json`, « particuliers ».
- Le juge : `v2/essais/mesures/face_a_face_lieux.json`, 40 lieux photographiés dans les neuf territoires et deux vues aériennes. Captures par `essai.yml` (vues écrites par `face_a_face.py prepare`), puis `bash v2/essais/mesures/note_lot.sh "<essais>"` dans le champ commande de `blocs.yml`. L'écart de teinte bâtiment par bâtiment se mesure sans capture : `compare_lot.sh`.
- Piste cyclable : enrobé gris à tirets blancs. Rouge, verte ou bleue seulement là où OpenStreetMap donne la couleur (`v2/generateur/donnees66/pistes_cyclables.json`).
- Accès : `ctx.reel(p)` avec les propriétés BD TOPO du bâtiment (champs en tête de `generateur/reels.py`), déjà rangé dans `b.reel` ; `ctx.parcelle_publique(idu)`. Année à utiliser : `b.annee` ou `b.reel.annee`, jamais `date_d_apparition` seule. Une date d'après 1949 au milieu d'un vieux coeur est celle d'une rénovation : le bâtiment est rendu ancien (contrôle sur 7 blocs : déjà là sur la photo de 1950 dans 88 % des cas).
- Murs aveugles : `batiments_limites.py` (moins de 1,90 m d'un voisin ou d'un autre bâtiment, toit du voisin, pignons). Une rue, un chemin, une bande étroite ou un terrain public ne sont pas un voisin ; la façade sur rue n'est jamais murée à cause de la parcelle d'en face. La version lointaine suit les mêmes murs (`b.poses`).
- Ouvertures : `batiments_ouvertures.py` décide tout (portes, garages, volets, garde-corps, balcons), bâtiment par bâtiment : le diagnostic d'abord, sinon les voisins connus et l'habitude mesurée sur 72 800 bâtiments diagnostiqués (`BALCONS`, `ROULANTS`). Une porte ou une baie n'est jamais posée dans le vide. Le jeu ne tire plus rien de la couleur du mur ; les types RUE (20) et COUR (23) ne servent plus qu'à relire d'anciens blocs.
- Type `public` (`b.public` : mairie, bureau, culture, salle, soin, pompiers, poste), posé avant `genre()` : jamais de tôle. Les zones d'activité de la BD TOPO décident ; quelques logements de fonction ne font pas sortir un bâtiment de sa zone, un immeuble d'habitation entier, si.
- Un bâtiment habité n'est jamais un hangar : `vrai_type()` (batiments_styles.py) passe après `genre()` et rend immeuble, chalet ou annexe ce que la BD TOPO appelle « Industriel » ou laisse sans usage, d'après les logements, les étages et la hauteur. Il ne touche ni aux magasins (`b.mags`), ni aux bâtiments agricoles.
- `b.haut` : hauteur d'égout du plus haut volume qui tient au moins un quart de l'emprise ; les étages se comptent dessus. `b.h` suit le pourtour et donne le bas d'un immeuble en gradins.
- Balcons d'un immeuble : un diagnostic ne parle que de son logement. Un seul « oui » suffit ; des « non » font baisser la chance sans décider (`reels.muets`). Sans diagnostic : part relevée selon le nombre de logements (`BALCONS_IMMEUBLE`, `mesures/balcons_diagnostics.py`). Aucun balcon sans logement. Garde-corps (`b.garde_corps`) maçonné ou à barreaux, vitré seulement par exception dans le neuf (dix immeubles vus en photo).
- Une façade qui regarde une vraie rue (axe à moins de 12 m, rien entre les deux, `Limites.rue_en_face`) s'ouvre sur elle même si elle n'est pas la façade principale.
- Contrôle : `mesures/calcul_et_facades.sh` sur GitHub, puis `mesures/defauts_facades.py` (tôle, publics, rue, balcons, fenêtres bouchées), jugé sur la BD TOPO et pas sur les étiquettes du générateur.
- Matière par mur : `b.mur`, `b.col` pour la façade sur rue, `b.mur2`, `b.col2` pour pignons et arrières ; pierre du pays selon `b.pays`. Un mur de derrière qui longe une rue (`w.vu`) prend l'enduit de la façade. La matière 3 (`cayrou`) est le mur roussillonnais de galets et de briques, dessiné dans `outils/textures_batiments.py`.

### Toits (domaine Toits, 24/12/2026)
- Un toit plat se prouve. `batiments_preuves.py` relit chaque volume plat sorti du laser et additionne des logarithmes de vraisemblance : laser (pente locale, plan ajusté), photo à 20 cm (couleur comparée aux toits en pente du quartier et aux 717 toits plats sûrs, `PLATS`), fichiers (`ctx.reel` : couverture, terrasse, année), quartier. Somme positive : le volume prend une pente, calée sur le laser quand il a vu le toit. Une bande de moins de 2,6 m est rendue au pan voisin. `m.sur` dit la preuve d'un plat (`laser`, `photo` ou None) ; pas de parapet sans preuve.
- Photo : `photo20.py` télécharge neuf images de 800 m par bloc (`v_photo20/`, 15 à 25 Mo, une minute, jamais livrées), rappelé par `donnees.py`. `ctx.blancs` : correction de teinte du bloc, lue sur les chaussées. Couleur d'un toit : `photo20.Lecture` (`m.lu`, `b.lu`) : dominante des pixels au soleil, sans ombre ni feuillage, moyenne, part du toit qui a cette couleur, part de terre cuite. Sans couleur dominante (cour, pergola, panneaux), la photo ne dit rien du toit : `sans_photo` prend celle des voisins. `ctx.expo` : clarté en trop de la photo du bloc, lue sur le bitume (0 à 6), retirée des tuiles, qui reprennent 0,5 en a* et 0,9 en b* par point (la photo surexposée les délave, mesuré sur 32 blocs). Les deux se lisent toujours sur les routes de la BD TOPO, jamais sur celles du bloc construit : un bloc et sa mesure donnent la même couleur.
- Couverture : `batiments_couverture.py` (matière, teinte). Au-dessus de 850 m (450 m pour une maison), un toit gris est d'ardoise ou de lauze, à la clarté moyenne de ses versants : l'ardoise brille, son versant au soleil est presque blanc sur la photo. Tôle : hangar, peinture vive, ou toit clair partout et peu pentu ; jamais quand les fichiers disent ardoise. `affiche(m, mat)` dit ce que l'écran fait d'une couleur au soleil, mesuré sur 1 499 volumes de onze captures par `essais/mesures/toits_ecran.py` ; `teinte()` range la couleur inverse. Si l'éclairage du jeu change, refaire cette mesure. `b.photo` et `couleurs_photo` n'existent plus : utiliser `b.coul` (Lab corrigé) ou `b.coltoit`.
- Hauteur : un laser qui dépasse la BD TOPO de 2,5 m et de 60 % sans plan net a vu un arbre ; `rabaisse()` rend la hauteur de la BD TOPO, au bâtiment ou à un seul de ses volumes. Un vrai toit, même encombré, garde des fenêtres planes de 2,5 m (`pentes_laser`) : dès 4 % de sa surface (15 % s'il dépasse de plus de 6 m), un volume n'est pas abaissé ; une cage d'escalier de moins de 20 m² claire sur la photo et haute de moins de 4 m non plus. Une cabane sans hauteur dans les fichiers (503 bâtiments sur 41 blocs, dont une centaine à plus de 6 m : l'arbre qui la couvre) suit la même règle avec 3,4 m. Un grand bâtiment plus récent que le laser et couvert de tuiles reçoit un toit par aile (`batiments_formes.ailes`). Un toit de plus de 500 m² qui colle mal au laser (plus de 30 cm) est coupé même si la première coupe n'y gagne rien (`decoupe`, usines à sheds et résidences courbes : jusqu'à un volume pour 150 m² demandé, davantage quand les noues le disent). Une noue impossible à couper ne coûte que la noue (`pose_pans`) ; `b.souci` garde l'erreur d'un bâtiment retombé sur un seul volume plat, il doit rester vide.
- Chaque volume a sa matière et sa couleur (`m.mat`, `m.col`), de près (`batiments_toits.py`), en boîte à façades (`batiments_loin.py`) et dans `l.bin` (`leger.py`).
- Mesurer : `toits_releve.py` (relevé d'un bloc), `toits_bilan.py` (chiffres, et compteurs de défauts : tuiles blanches, grises, bleues ou violettes, ardoise en tôle ou blanche, bâtiments trop hauts, terrasses en pente), `toits_temoins.py` (jugement à l'aveugle), `toits_mini.py` (un coin de 200 m, photo contre toits dessinés, en quelques secondes).
