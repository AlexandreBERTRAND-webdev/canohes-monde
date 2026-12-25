// Matière des bâtiments. Trois usages du même fichier :
// - façades et toits (couche murs), avec ou sans trous (TROUS_BATI) là où des baies modelées remplacent le dessin ;
// - détails (DETAILS_BATI) : débords, génoises, garde-corps ;
// - baies et objets modelés tout près du joueur (PRES_BATI).
precision highp sampler2DArray;
uniform sampler2DArray tMat, tMatN, tTravC, tTravM, tTravN;
uniform vec3 uMenuiseries[16];
uniform float uTailles[16];
uniform float uNuit;
uniform vec3 uSoleilMonde, uCielHaut, uCielBas;
varying vec3 vLoc;

// partagé entre les trois étapes (couleur, relief, éclat)
vec3 bN, bT;                          // normale et tangente dans le monde
vec2 bRelief;                         // pente locale (matière + travée)
float bVitre, bAlea, bMetal, bRugosite, bMiroir;
vec3 bEclat;
bool bTrou = false;                   // point à ne pas dessiner : écarté tout à la fin (batiments.js). Un « discard » plus tôt fausse les dérivées des pixels voisins : traits noirs autour des fenêtres

float hacheB(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float bruitB(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hacheB(i), hacheB(i + vec2(1, 0)), f.x), mix(hacheB(i + vec2(0, 1)), hacheB(i + 1.0), f.x), f.y);
}
vec3 lineaireB(vec3 c) { return pow(max(c, 0.0), vec3(2.2)); }
/* Mélange d'entiers : même résultat dans batiments_pres.js, au bit près. */
uint melangeB(uint a, uint b) { uint h = a * 0x9E3779B1u ^ b * 0x85EBCA77u; h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; return h ^ (h >> 15); }

/* Matière du mur ou du toit, projetée en vraies dimensions. La direction du mur est arrondie au seizième de tour : le dessin reste net et ne tremble pas. */
vec3 matiereB(float couche, vec2 metres, float force) {
  vec2 p = metres / uTailles[int(couche)];
  p.y = -p.y;
#ifdef RELIEF_BATI
  vec2 n = texture(tMatN, vec3(p, couche)).rg * 2.0 - 1.0;
  bRelief += n * force;
#endif
  return texture(tMat, vec3(p, couche)).rgb * 2.0;
}
/* Coordonnées d'un mur en mètres, sans couture d'un pan à l'autre. */
vec2 metresB() {
  if (abs(bN.y) > 0.7) return vLoc.xz;
  float g = floor(atan(bN.z, bN.x) * 2.546479 + 0.5) / 2.546479;
  return vec2(dot(vLoc.xz, vec2(sin(g), -cos(g))), vLoc.y);
}
/* Vieillissement d'un enduit ou d'une pierre : nuages de teinte, coulures verticales, reprises, fissures fines. bas : hauteur au-dessus du sol (m). */
vec3 patineB(vec3 mur, vec2 m, float hb, float bas, bool enduit, float taches) {
  // coulures : quelques traînées par plaques, jamais un rayage régulier
  float coulures = bruitB(vec2(m.x * 2.1 + hb * 31.0, m.y * 0.23)) * (0.35 + 0.65 * bruitB(m * vec2(0.37, 0.21) + hb * 23.0)) * (0.55 + 0.45 * bruitB(vec2(m.x * 8.0, m.y * 0.5 + hb * 9.0)));
  mur *= (enduit ? 0.90 + 0.15 * taches : 0.86 + 0.24 * taches) * (1.0 - (0.06 + 0.12 * hb) * smoothstep(0.22, 0.62, coulures));
  if (enduit) {
    float reprise = smoothstep(0.60, 0.66, bruitB(m * vec2(0.31, 0.43) + hb * 77.0));
    mur *= mix(vec3(1.0), hb > 0.5 ? vec3(1.05, 1.035, 1.0) : vec3(0.93, 0.945, 0.96), reprise * 0.8);        // enduit repris à un autre moment
#ifdef FIN_BATI
    vec2 c = floor(m / vec2(3.7, 4.3) + hb * 17.0), q = m - (c - hb * 17.0) * vec2(3.7, 4.3);                  // une fissure au plus par pan de 4 m, presque verticale, en dents de scie
    float u = hacheB(c + 3.1), y0 = 0.4 + 2.2 * hacheB(c + 7.7), l = 0.7 + 1.2 * hacheB(c + 1.9), y = (q.y - y0) / l, large = length(fwidth(m));
    float x = 1.0 + 1.7 * u + (u - 0.5) * 0.9 * y + 0.22 * (bruitB(vec2(q.y * 2.3, u * 90.0)) - 0.5) + 0.07 * (bruitB(vec2(q.y * 11.0, u * 60.0)) - 0.5);
    float fissure = (1.0 - smoothstep(0.0012, 0.0035 + large * 0.6, abs(q.x - x))) * smoothstep(0.0, 0.25, y) * smoothstep(1.0, 0.5, y) * step(u, 0.30) * (1.0 - smoothstep(0.004, 0.02, large));
    mur *= 1.0 - 0.45 * fissure;
#endif
  }
  // pied de mur : remontées d'humidité et éclaboussures, à hauteur irrégulière
  float bord = 0.35 + 0.55 * taches + 0.25 * coulures;
  mur *= mix(vec3(0.62, 0.61, 0.58), vec3(1.0), smoothstep(-0.05, bord, bas));
  return mur * (1.0 - 0.13 * (1.0 - smoothstep(0.0, 1.6, bas)));
}
#ifdef TROUS_BATI
uniform vec4 uBaies[40];              // demi-largeur, bas, haut des côtés, flèche de l'arc
uniform vec3 uOeil;                   // x et z de la caméra, distance en deçà de laquelle les baies sont modelées
#endif

/* Garde-corps en fer d'une porte-fenêtre, dessiné dans son propre plan à 10 cm devant le mur. p : point du plan, en m. Renvoie sa part dans le pixel. */
float gardeB(vec2 p, vec2 l) {
  if (abs(p.x) > 0.66 || p.y < 0.09 || p.y > 1.04) return 0.0;
  float barreau = clamp((0.009 - abs(fract(p.x / 0.11) - 0.5) * 0.11) / l.x + 0.5, 0.0, 1.0);
  barreau = mix(barreau, 0.17, clamp(l.x * 14.0 - 0.6, 0.0, 1.0));                             // de loin, les barreaux se fondent en un voile
  float lisse = min(min(abs(p.y - 0.115), abs(p.y - 0.83)), min(abs(p.y - 1.015) - 0.006, 0.66 - abs(p.x)));
  return max(barreau, clamp((0.013 - lisse) / l.y + 0.5, 0.0, 1.0));
}

/* Face dessinée d'une travée : mur, menuiserie et vitres d'après les images. */
vec3 dessinB(vec3 p, vec2 dx, vec2 dy, vec3 mur, vec3 a, vec3 menuiserie, bool cadres, float h, out vec3 m, out vec3 c) {
  c = textureGrad(tTravC, p, dx, dy).rgb;
  m = textureGrad(tTravM, p, dx, dy).rgb;
  vec3 n = textureGrad(tTravN, p, dx, dy).rgb;
  if (cadres) mur = mix(mur, vec3(0.70, 0.64, 0.55) * (0.6 + 0.4 * a), n.b * 0.9);
  float libre = clamp(1.0 - m.r - m.g, 0.0, 1.0);
#ifdef RELIEF_BATI
  bRelief = bRelief * m.r + (n.rg * 2.0 - 1.0) * 1.1 * (cadres ? 1.0 : 1.0 - n.b);
#endif
  bVitre = m.b;
  bRugosite = mix(mix(bRugosite, 0.55, 1.0 - m.r), 0.07, m.b);
  bAlea = h;
  float allume = step(0.58, fract(h * 13.7)) * uNuit;                                          // le soir, une fenêtre sur deux ou trois s'allume
  bEclat = m.b * allume * vec3(1.0, 0.68, 0.34) * (0.35 + 1.5 * c);
  return mur * c * m.r + menuiserie * c * m.g + lineaireB(c) * libre;
}

#ifdef PRES_BATI
varying vec4 vF;
flat varying vec4 vI;
varying vec4 vT;

/* Pièce derrière la vitre : une boîte de 3 m, murs, plancher, plafond, une porte et un tableau au fond. r : direction du regard dans le repère du mur. */
vec3 pieceB(vec3 o, vec3 r, float h) {
  vec3 inv = 1.0 / (r + vec3(1e-5)), t = max((vec3(-1.5, 0.0, -3.4) - o) * inv, (vec3(1.5, 2.65, 0.0) - o) * inv);
  float d = min(t.x, min(t.y, t.z));
  vec3 p = o + r * d, papier = h < 0.25 ? vec3(0.62, 0.55, 0.43) : h < 0.5 ? vec3(0.50, 0.55, 0.52) : h < 0.75 ? vec3(0.66, 0.62, 0.55) : vec3(0.58, 0.42, 0.33), c;
  if (d == t.y) c = r.y < 0.0 ? vec3(0.24, 0.13, 0.07) * (0.8 + 0.3 * step(0.5, fract(p.x * 3.0))) : vec3(0.62);
  else {
    c = papier;
    if (d == t.z) {
      float x = p.x * (h > 0.5 ? 1.0 : -1.0);
      if (abs(x - 0.75) < 0.42 && p.y < 2.05) c = abs(x - 0.75) < 0.36 && p.y < 1.99 ? vec3(0.30, 0.19, 0.11) : vec3(0.52, 0.48, 0.42);
      else if (abs(x + 0.55) < 0.42 && abs(p.y - 1.5) < 0.28) c = abs(x + 0.55) < 0.37 && abs(p.y - 1.5) < 0.23 ? mix(vec3(0.12, 0.22, 0.28), vec3(0.45, 0.30, 0.14), bruitB(p.xy * 5.0 + h * 40.0)) : vec3(0.10, 0.07, 0.05);
      else if (p.y < 0.85 && x < 0.1) c = vec3(0.22, 0.14, 0.09);                              // buffet
    }
  }
  return c * mix(0.42, 0.10, clamp(-p.z / 3.4, 0.0, 1.0)) * (0.55 + 0.45 * smoothstep(0.0, 1.2, p.y));
}

void composeBati(inout vec3 couleur) {
  float image = vI.x, garde = step(15.5, vI.y), piece = vI.y - 16.0 * garde, h = vF.w;
  bN = inverseTransformDirection(normalize(vNormal), viewMatrix);
  bRelief = vec2(0.0); bVitre = 0.0; bEclat = vec3(0.0); bMetal = 0.0; bMiroir = 0.0; bRugosite = 0.9; bAlea = h;
  float plat = length(bN.xz);
  bT = plat > 0.05 ? vec3(bN.z, 0.0, -bN.x) / plat : vec3(1.0, 0.0, 0.0);
  vec3 teinte = lineaireB(vT.rgb);
  float ombre = vT.a;
  if (piece > 3.5) {                                       // objets : couleur propre
    if (piece < 4.5) { bRugosite = 0.55; couleur = teinte * (0.92 + 0.12 * bruitB(vLoc.xz * 5.0 + vLoc.yy * 3.0)); }
    else if (piece < 5.5) { bRugosite = 0.5; couleur = teinte; }
    else if (piece < 6.5) {                                // tuile : aucune n'a la couleur de sa voisine
      vec3 a = matiereB(8.0, vF.xz * vec2(0.6, 1.0) + h * 17.0, 0.3);
      couleur = teinte * (0.72 + 0.5 * h) * mix(vec3(1.0), h > 0.5 ? vec3(1.08, 0.97, 0.84) : vec3(0.95, 0.95, 0.96), 0.8) * (0.45 + 0.55 * a);
    } else if (piece < 7.5) { bRugosite = 0.8; couleur = teinte * (0.8 + 0.4 * bruitB(vF.xy * 60.0)); }
    else if (piece < 8.5) { couleur = teinte; bEclat = vec3(1.0, 0.72, 0.38) * 2.2 * uNuit; bRugosite = 0.25; }
    else if (piece < 9.5) couleur = vec3(0.012);
    else couleur = teinte * (0.72 + 0.5 * h) * mix(0.05, 0.85, smoothstep(0.70, 0.76 + fwidth(vF.x), length(vF.xy)));      // bout d'une tuile : bord de terre cuite, creux sombre
    couleur *= ombre;
    return;
  }
  vec2 metres = metresB();
  float taches = bruitB(vLoc.xz * 0.35 + vLoc.y * vec2(0.21, 0.33)) * 0.6 + bruitB(vLoc.xz * 1.3 + vLoc.yy * 0.9) * 0.4;
  vec3 menuiserie = uMenuiseries[int(vI.z + 0.5)];
  if (piece > 1.5 && piece < 2.5) {                        // bois peint, vu de côté
    couleur = menuiserie * (0.80 + 0.25 * bruitB(vec2(vF.x * 40.0 + vF.z * 40.0, vF.y * 1.5 + h * 9.0))) * ombre;
    bRugosite = 0.6;
    return;
  }
  if (piece > 2.5) {                                       // appuis, seuils, encadrements : pierre ou ciment
    vec3 a = matiereB(6.0, metres * 1.7, 0.5);
    couleur = vec3(0.50, 0.45, 0.375) * (0.55 + 0.45 * a) * (0.86 + 0.28 * taches) * ombre;
    return;
  }
  vec3 a = matiereB(vI.w, metres, vI.w < 0.5 ? 0.35 : 0.9), mur = teinte * a * (0.92 + 0.13 * taches);
  if (piece < 0.5) { couleur = mix(mur, vec3(0.62, 0.59, 0.53) * a, vI.w < 1.5 ? 0.35 : 0.0) * ombre; return; }          // tableau, souvent blanchi à la chaux
  // face dessinée
  vec2 f = vec2(vF.x / 3.0 + 0.5, vF.y / 2.9);
  vec3 V = inverseTransformDirection(normalize(vViewPosition), viewMatrix), r = -vec3(dot(V, bT), V.y, max(dot(V, bN), 0.06)), m, c;
  vec2 dx = dFdx(f), dy = dFdy(f);
  couleur = dessinB(vec3(f.x, 1.0 - f.y, image), dx, dy, mur, a, menuiserie, false, h, m, c) * ombre;
  if (m.b > 0.02) {
    vec3 dedans;
    if (image > 19.5 && image < 22.5) {                    // boutique : les étagères sont 60 cm derrière la vitre
      vec2 q = f + clamp(r.xy / -r.z * 0.6, -0.9, 0.9) / vec2(3.0, 2.9);
      vec4 g = vec4(textureGrad(tTravC, vec3(q.x, 1.0 - q.y, image), dx, dy).rgb, textureGrad(tTravM, vec3(q.x, 1.0 - q.y, image), dx, dy).b);
      dedans = lineaireB(mix(vec3(0.20, 0.17, 0.14), g.rgb, g.a)) * 0.8;
      couleur = mix(couleur, dedans, m.b);
      bEclat = m.b * dedans * (0.10 + 1.6 * uNuit);
    } else if (image < 28.5 && dot(c, vec3(0.333)) < 0.34) {
      dedans = pieceB(vF.xyz, r, h);
      couleur = mix(couleur, dedans, m.b * (1.0 - smoothstep(0.26, 0.34, dot(c, vec3(0.333)))));
      bEclat = m.b * step(0.58, fract(h * 13.7)) * uNuit * vec3(1.0, 0.68, 0.34) * (0.12 + 3.2 * dedans);
    }
  }
  if (garde > 0.5) {
    float fer = gardeB(vF.xy - r.xy / r.z * (vF.z - 0.10), fwidth(vF.xy) + 1e-4) * step(vF.z, 0.09);
    couleur = mix(couleur, vec3(0.012, 0.012, 0.014), fer); bVitre *= 1.0 - fer; bEclat *= 1.0 - fer; bRelief *= 1.0 - fer; bRugosite = mix(bRugosite, 0.5, fer);
  }
}
#else
uniform vec2 uTravees[25];
varying vec2 vBati;
flat varying vec4 vInfo;
flat varying vec3 vTeinte;
varying vec3 vNuance;                 // même couleur, interpolée : l'écart avec vTeinte donne la distance au débord du toit et l'ombre des angles rentrants

/* Façade d'un seul tenant : type de l'ouverture de la travée k, d'après un nombre tiré de la couleur du bâtiment.
   Même calcul que ouvertures() dans v2/generateur/batiments_facades.py (seuils et marches) et que ouverture() dans batiments_pres.js. */
int ouverture(int type, bool mel, ivec2 k, int n, float h, int s) {
  int fen = !mel || (s / 5) % 5 < 3 ? 1 : 3;
  bool grande = (k.x + s / 17) % 3 == 0;
  if (type == 20) {                                        // côté rue
    if (k.y > 0) {
      int g = (s / 11) % 5;
      return (mel ? grande : g < 2 || (g == 2 && k.x == (s / 13) % n)) ? 2 : fen;
    }
    int p = (s / 7) % n;
    if (k.x == p) return mel ? 7 : n > 2 && s % 9 == 0 ? 9 : 6;
    if (n > 1 && k.x == (p + 1) % n && (s / 3) % 10 < (mel ? 5 : 2)) return 8;
    return !mel && n > 3 && s % 2 == 0 && k.x == (p + 2) % n ? 6 : fen;
  }
  if (type == 23) {                                        // côté cour ou jardin
    if (k.y > 0) return mel && grande ? 2 : fen;
    return (k.x + s) % 3 == 0 || (n < 3 && k.x == 0) ? (mel ? 4 : 2) : fen;
  }
  if (!mel || type == 2) return type;                      // type 2 marqué « mélange » : porte-fenêtre devant un vrai balcon, sans garde-corps peint
  if (type == 11 || type == 4) return (k.x + s) % (2 + (s / 7) % 3) == 0 ? (type == 11 ? 12 : 4) : 11;   // immeuble : colonnes de loggias ou de baies
  if (type == 5) return h < 0.5 ? 0 : h < 0.8 ? 5 : 11;    // pignon d'immeuble
  if (type == 18) return h < 0.40 ? 0 : 18;
  return h < 0.22 && n > 2 ? 0 : h < 0.42 ? 5 : type;      // côté : quelques travées aveugles ou petites, jamais tout un mur nu
}

/* Numéro d'image d'une travée : variantes tirées par bâtiment (style) et par fenêtre (volets ouverts, mi-clos, fermés). */
float imageTravee(int type, float h, float hb) {
  vec2 v = uTravees[type];
  if (type == 1) return h < 0.62 ? v.x + step(0.5, hb) : h < 0.86 ? v.x + 2.0 : v.x + 3.0;
  if (type == 2) return v.x + step(0.68, h);
  if (type == 3) return v.x + (h < 0.55 ? 0.0 : h < 0.84 ? 1.0 : 2.0);
  if (type == 4 || type == 11) return v.x + step(0.7, h);
  if (type == 6 || type == 7 || type == 8) return v.x + step(0.5, hb);
  if (type == 12) return v.x + step(0.5, fract(hb * 7.0));
  return v.x + floor(h * v.y * 0.999);
}

void toitB(inout vec3 couleur, vec3 teinte, float mat, float hb, float taches) {
  float couche = 8.0 + mat;
  vec3 a = matiereB(couche, vBati, mat < 1.5 ? 1.25 : 0.8);
  bMetal = step(3.5, mat) * step(mat, 4.5) * 0.35;
  bRugosite = mat < 0.5 ? 0.86 : mat < 1.5 ? 0.74 : mat < 2.5 ? 0.52 : mat < 3.5 ? 0.82 : mat < 4.5 ? 0.42 : mat > 5.5 && mat < 6.5 ? 0.12 : 0.92;
  float usure = mat < 3.5 ? 0.34 : 0.14;
  couleur = teinte * a * (1.0 - usure * 0.5 + usure * taches);
  if (mat < 3.5) {                                         // aucune tuile n'a tout à fait la couleur de sa voisine, et les réparations font des plaques
    vec2 t = vBati / (mat < 0.5 ? vec2(0.21, 0.345) : vec2(0.245, 0.45));
    float net = clamp(1.4 - max(fwidth(t.x), fwidth(t.y)) * 1.6, 0.0, 1.0), u = hacheB(floor(t) + floor(hb * 61.0)), plaque = bruitB(vBati * 0.22 + hb * 40.0);
    couleur *= 1.0 + net * 0.34 * (u - 0.5);
    if (mat < 1.5) couleur *= mix(vec3(1.0), u > 0.5 ? vec3(1.08, 0.98, 0.84) : vec3(0.93, 0.95, 0.98), net * 0.8) * mix(vec3(0.88, 0.92, 0.92), vec3(1.07, 1.01, 0.92), plaque);
    couleur = mix(couleur, couleur * vec3(0.78, 0.85, 0.70), smoothstep(0.58, 0.9, taches) * 0.6 * hb);   // mousse et lichen
    couleur *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.5, vBati.y));                                       // l'égout, toujours plus sale
  }
  if (mat > 5.5 && mat < 6.5) { bVitre = 0.8; couleur = vec3(0.30, 0.38, 0.35) * a; }
}

#ifdef DETAILS_BATI
vec3 detailB(vec3 mur, float type, float mat) {
  if (type < 25.5) {                                       // génoise : deux rangs de tuiles sous l'égout
    vec2 p = vec2(vBati.x / 0.21, vBati.y * 2.0); p.x += 0.5 * floor(p.y);
    vec2 f = vec2(fract(p.x) - 0.5, fract(p.y));
    float d = length(f * vec2(1.0, 0.95)), net = clamp(1.6 - fwidth(p.x) * 2.2, 0.0, 1.0);
    vec3 terre = vec3(0.40, 0.21, 0.13), g = d < 0.30 ? terre * 0.22 : d < 0.46 ? terre : mur * 0.9;
    return mix(mix(mur, terre, 0.42) * 0.72, g, net) * (0.62 + 0.35 * f.y);
  }
  if (type < 26.5) {                                       // garde-corps à barreaux
    float x = fract(vBati.x / 0.12), y = vBati.y, l = fwidth(vBati.x) / 0.12;
    bool plein = y > 0.94 || y < 0.07 || (l < 0.8 ? x < 0.24 : hacheB(gl_FragCoord.xy) < 0.3);
    if (mat > 6.5) plein = plein || fract(vBati.x / 0.14) < 0.72;
    if (!plein) bTrou = true;
  } else if (type < 27.5) {                                // garde-corps vitré
    if (vBati.y < 0.95) { bVitre = 0.7; bRugosite = 0.08; return vec3(0.16, 0.21, 0.23); }
  } else if (type > 28.5) {                                // bord de toit : bouts ronds des tuiles canal
    vec2 q = vec2(abs(fract(vBati.x / 0.21) - 0.5) * 0.21, vBati.y - 0.015);
    float d = length(q), net = clamp(1.6 - fwidth(vBati.x) * 10.0, 0.0, 1.0);
    if (net > 0.6 && d > 0.105 && vBati.y > 0.06) bTrou = true;
    return mix(mur * 0.8, d < 0.082 ? mur * 0.16 : mur * (0.8 + 2.0 * (d - 0.08)), net);
  }
  if (type < 28.5 && type > 27.5 && vBati.y < 0.0) mur *= vBati.y > -0.10 ? 0.86 : vBati.y > -0.15 ? 0.45 : 1.0;      // couronnement de cheminée et son ombre
  return mur;
}
#endif

void composeBati(inout vec3 couleur) {
  float type = vInfo.x, mat = vInfo.y;
  vec3 face = cross(dFdx(vViewPosition), dFdy(vViewPosition));                            // près de la caméra, vViewPosition est bien plus précis que vLoc
  bN = inverseTransformDirection(face / max(length(face), 1e-20), viewMatrix);
  vec2 dx = dFdx(vBati), dy = dFdy(vBati);                 // ici, hors de toute condition : après un « return » pris par le pixel voisin, une vraie carte graphique rend n'importe quoi
  bRelief = vec2(0.0); bVitre = 0.0; bEclat = vec3(0.0); bMetal = 0.0; bMiroir = 0.0; bRugosite = 0.92;
  ivec3 octets = ivec3(vTeinte * 255.0 + 0.5);
  int s = octets.r * 73 + octets.g * 151 + octets.b * 199;
  float hb = float(melangeB(uint(s), 77u) & 65535u) / 65535.0;
  bAlea = hb;
  vec3 teinte = lineaireB(vTeinte);
  float plat = length(bN.xz);
  bT = plat > 0.05 ? vec3(bN.z, 0.0, -bN.x) / plat : vec3(1.0, 0.0, 0.0);
  float taches = bruitB(vLoc.xz * 0.35 + vLoc.y * vec2(0.21, 0.33)) * 0.6 + bruitB(vLoc.xz * 1.3 + vLoc.yy * 0.9) * 0.4;

  if (type > 29.5 && type < 30.5) {                        // miroirs du four solaire : facettes d'un demi-mètre, chacune un peu de travers
    vec2 c = vBati * 2.0, j = fract(c), l = fwidth(c);
    float bord = min(min(j.x, 1.0 - j.x), min(j.y, 1.0 - j.y)), pas = max(max(l.x, l.y), 1e-4);
    float joint = mix(clamp((0.04 - bord) / pas + 0.5, 0.0, 1.0), 0.08, smoothstep(0.08, 0.3, pas));   // joints entre facettes, fondus de loin
    float net = 1.0 - smoothstep(0.06, 0.35, pas);                                      // de loin, les facettes se fondent sans moirage
    bAlea = mix(0.5, hacheB(floor(c)), net); bRelief = (vec2(bAlea, hacheB(floor(c) + 7.0)) - 0.5) * 0.05 * net;
    bMiroir = 0.85 - 0.6 * joint; bRugosite = 0.3; couleur = vec3(0.05);
    return;
  }
  if (type > 30.5) { toitB(couleur, teinte, mat, hb, taches); return; }

  vec2 metres = metresB();
  if (mat > 6.5 && type > 27.5) metres = metres.yx;
  bool enduit = mat < 1.5;
  vec3 a = matiereB(mat, metres, mat < 0.5 ? 0.45 : mat < 1.5 ? 1.0 : 1.15);
  bRugosite = mat > 4.5 && mat < 5.5 ? 0.46 : mat > 6.5 ? 0.72 : 0.93;
  vec3 mur = teinte * a;
  if (type > 24.5) {
    mur *= 0.9 + 0.15 * taches;
#ifdef DETAILS_BATI
    mur = detailB(mur, type, mat);
#endif
    couleur = mur;
    return;
  }

  // façade : vieillissement, soubassement, ombres douces, puis la travée courante
  float nb = mod(vInfo.w, 32.0), drap = floor(vInfo.w / 32.0), bas = vBati.y * 2.9;
  bool socle = mod(drap, 2.0) > 0.5, cadres = drap > 1.5;
  vec2 k = floor(vBati), f = fract(vBati);
  if (mat < 4.5 || mat > 5.5) mur = patineB(mur, metres, hb, bas, enduit, taches);
  if (socle) {                                             // soubassement cimenté : bord à la main, léger ressaut, teinte proche du mur
    float bord = 0.62 + 0.25 * hb + 0.05 * bruitB(vec2(metres.x * 1.7, hb * 9.0)), d = bas - bord, l = fwidth(bas) + 0.004;
    mur = mix(mur * vec3(0.80, 0.79, 0.78) * (0.9 + 0.2 * taches), mur, clamp(d / l + 0.5, 0.0, 1.0)) * (1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.02 + l, abs(d))));
  }
  vec2 pente = vec2(dFdx(vNuance.g), dFdy(vNuance.g));
  if (dot(pente, pente) > 1e-13) mur *= 1.0 - 0.50 * exp(-max(0.0, (vTeinte.g - vNuance.g) * 29.0) * 2.4);     // ombre douce sous le débord du toit
  float coin = clamp((vTeinte.r - vNuance.r) / 0.16, 0.0, 1.0);
  mur *= 1.0 - 0.42 * coin * coin;                         // angle rentrant
  couleur = mur;
  if (type < 0.5 || k.x < 0.0 || k.x >= nb || k.y < 0.0) return;

  uint g = melangeB(uint(s), uint(int(k.x + 0.5) + 64 * int(k.y + 0.5) + 4096 * int(nb + 0.5)));
  float h = float(g & 65535u) / 65535.0, h2 = float(g >> 16) / 65535.0;
  int choix = ouverture(int(type + 0.5), vInfo.z > 15.5, ivec2(k + 0.5), int(nb + 0.5), h2, s);
  if (choix == 0) return;
  float couche = imageTravee(choix, h, hb);
  vec2 p = vec2((f.x - 0.5) * 3.0, f.y * 2.9);
#ifdef TROUS_BATI
  vec3 monde = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz;
  if (distance(monde.xz, uOeil.xy) < uOeil.z) {            // une vraie baie est modelée derrière : on perce le mur
    vec4 b = uBaies[int(couche + 0.5)];
    if (abs(p.x) < b.x && p.y > b.y && p.y < b.z + b.w * sqrt(max(0.0, 1.0 - p.x * p.x / (b.x * b.x)))) bTrou = true;
  }
#endif
  if (choix != 6 && choix != 7 && choix != 8 && choix != 9 && choix != 10) {                   // coulures sous l'appui de la fenêtre
    float sous = (choix == 5 ? 1.45 : choix == 18 ? 1.02 : 0.92) - p.y, lar = choix == 5 ? 0.38 : choix == 11 ? 0.9 : choix == 18 ? 0.5 : 0.64;
    if (sous > 0.0) mur *= 1.0 - (0.16 + 0.22 * h) * exp(-sous * 1.9) * smoothstep(lar + 0.06, lar - 0.10, abs(p.x)) * smoothstep(0.25, 0.8, bruitB(vec2(metres.x * 11.0, metres.y * 0.5)) * 0.7 + 0.45 * smoothstep(lar - 0.3, lar, abs(p.x)));
  }
  vec3 menuiserie = uMenuiseries[int(mod(vInfo.z, 16.0) + 0.5)], m, c;
  couleur = dessinB(vec3(f.x, 1.0 - f.y, couche), dx, dy, mur, a, menuiserie * (0.86 + 0.28 * hb), cadres, h, m, c);
  if (choix == 2 && (vInfo.z < 15.5 || type > 2.5)) {
    float fer = gardeB(p, vec2(abs(dx.x) + abs(dy.x), abs(dx.y) + abs(dy.y)) * vec2(3.0, 2.9) + 1e-4);
    couleur = mix(couleur, vec3(0.012, 0.012, 0.014), fer); bVitre *= 1.0 - fer; bEclat *= 1.0 - fer; bRelief *= 1.0 - fer; bRugosite = mix(bRugosite, 0.5, fer);
  }
}
#endif

vec3 reliefBati(vec3 n) {
#ifdef RELIEF_BATI
  vec3 t = normalize((viewMatrix * vec4(bT, 0.0)).xyz), b = cross(n, t);
  return normalize(n + (t * bRelief.x + b * bRelief.y) * 0.9);
#else
  return n;
#endif
}

/* Reflet du ciel et du soleil dans les vitres et sur les tôles, fenêtres éclairées la nuit. */
vec3 eclatBati(vec3 n) {
  if (bVitre + bMiroir + bMetal < 0.02) return bEclat;
  vec3 V = normalize(vViewPosition), W = inverseTransformDirection(reflect(-V, normalize(n + (bAlea - 0.5) * 0.03)), viewMatrix);
  float rasant = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 4.0);
  vec3 ciel = mix(uCielBas, uCielHaut, clamp(W.y * 1.4, 0.0, 1.0)) * smoothstep(-0.25, 0.12, W.y) + vec3(0.15, 0.16, 0.11) * (1.0 - smoothstep(-0.25, 0.12, W.y));
  float jour = 1.0 - 0.93 * uNuit, eclat = 0.0;
#ifdef STANDARD
#ifdef USE_ENVMAP
  ciel = getIBLRadiance(V, normalize(n + (bAlea - 0.5) * 0.03), 0.05); jour = 1.0;             // vrai ciel du domaine Lointain
  ciel *= mix(1.0, mix(0.22, 1.0, smoothstep(0.03, 0.34, W.y)), min(1.0, bVitre * 1.5));       // à hauteur d'œil, une vitre renvoie la façade d'en face, pas le ciel
#endif
#else
  eclat = pow(max(dot(W, uSoleilMonde), 0.0), 180.0) * 2.2;                                    // sans matériau physique, le soleil se reflète ici
#endif
  return bEclat + (bMiroir * ciel + bVitre * (0.13 + 0.62 * rasant) * ciel + bVitre * eclat * vec3(1.0, 0.92, 0.8) + bMetal * 0.28 * ciel) * jour;
}
