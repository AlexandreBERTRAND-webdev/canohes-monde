precision highp sampler2DArray;
uniform sampler2DArray tMat, tMatN, tTravC, tTravM, tTravN, tTravH;
uniform vec3 uMenuiseries[16];
uniform float uTailles[16];
uniform vec2 uTravees[25];
uniform float uNuit;
uniform vec3 uSoleilMonde, uCielHaut, uCielBas;
varying vec3 vLoc;
varying vec2 vBati;
flat varying vec4 vInfo;
flat varying vec3 vTeinte;
varying vec3 vNuance;                 // même couleur, interpolée : l'écart avec vTeinte donne la distance au débord du toit

// partagé entre les trois étapes (couleur, relief, éclat)
vec3 bN, bT;                          // normale et tangente dans le monde
vec2 bRelief;                         // pente locale (matière + travée)
float bVitre, bAlea, bMetal, bRugosite, bMiroir;
vec2 bPente = vec2(0.0);              // décalage du regard dans la travée, par mètre de profondeur (0 : trop loin pour creuser)
float bFlanc = 0.0;                   // 1 sur le côté d'un tableau de fenêtre ou d'un volet
vec3 bEclat;

float hacheB(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float bruitB(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hacheB(i), hacheB(i + vec2(1, 0)), f.x), mix(hacheB(i + vec2(0, 1)), hacheB(i + 1.0), f.x), f.y);
}
vec3 lineaireB(vec3 c) { return pow(max(c, 0.0), vec3(2.2)); }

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

/* Façade d'un seul tenant : type de l'ouverture de la travée k, d'après un nombre tiré de la couleur du bâtiment.
   Même calcul que ouvertures() dans v2/generateur/batiments_facades.py, qui pose seuils et marches devant les portes. */
int ouverture(int type, bool mel, ivec2 k, int n, float h) {
  ivec3 c = ivec3(vTeinte * 255.0 + 0.5);
  int s = c.r * 73 + c.g * 151 + c.b * 199, fen = !mel || (s / 5) % 5 < 3 ? 1 : 3;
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
  if (!mel) return type;
  if (type == 11 || type == 4) return (k.x + s) % (2 + (s / 7) % 3) == 0 ? (type == 11 ? 12 : 4) : 11;   // immeuble : colonnes de loggias ou de baies
  if (type == 5) return h < 0.5 ? 0 : h < 0.8 ? 5 : 11;    // pignon d'immeuble
  if (type == 18) return h < 0.45 ? 0 : 18;
  return h < 0.30 ? 0 : h < 0.52 ? 5 : type;               // côté : quelques travées aveugles ou petites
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

#ifdef PARALLAXE_BATI
/* Relief (m) de la travée au point p ; hors de la travée, le nu du mur. */
float hauteurB(vec2 p, float couche, vec2 dx, vec2 dy) {
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return 0.0;
  return textureGrad(tTravH, vec3(p.x, 1.0 - p.y, couche), dx, dy).r * 1.2 - 0.85;
}

/* Direction du regard dans le repère de la travée, atténuée avec la distance. */
void regardB() {
  float force = 1.0 - smoothstep(24.0, 42.0, length(vViewPosition));
  vec3 V = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
  float face = dot(V, bN);
  if (force <= 0.0 || face < 0.12) return;
  vec3 px = inverseTransformDirection(-dFdx(vViewPosition), viewMatrix), py = inverseTransformDirection(-dFdy(vViewPosition), viewMatrix);
  float lx = length(dFdx(vViewPosition)), ly = length(dFdy(vViewPosition));
  vec2 ds = vec2(dot(px, bT) * lx, dot(py, bT) * ly), dz = vec2(px.y * lx, py.y * ly), du = vec2(dFdx(vBati.x), dFdy(vBati.x)), dv = vec2(dFdx(vBati.y), dFdy(vBati.y));
  vec2 parMetre = vec2(dot(du, ds) / max(dot(ds, ds), 1e-12), dot(dv, dz) / max(dot(dz, dz), 1e-12));
  bPente = vec2(dot(V, bT), V.y) / max(face, 0.3) * parMetre * force;
}

/* Creuse la travée : le regard entre dans la carte de hauteur (fenêtres et portes en retrait, volets et appuis en saillie). Renvoie la position touchée dans la travée. */
vec2 creuse(vec2 f, float couche, vec2 dx, vec2 dy) {
  if (dot(bPente, bPente) == 0.0) return f;
  const float HAUT = 0.13, FOND = 0.78, PAS = 12.0;
  float d = -HAUT, avant = -HAUT;
  for (float i = 0.0; i <= PAS; i += 1.0) {
    float t = i / PAS;
    d = mix(-HAUT, FOND, t * t * 0.55 + t * 0.45);                                             // pas serrés près du nu du mur
    if (hauteurB(f - bPente * d, couche, dx, dy) >= -d) break;
    avant = d;
  }
  for (int i = 0; i < 4; i++) {                                                                // dichotomie : bords de volets nets
    float m = 0.5 * (avant + d);
    if (hauteurB(f - bPente * m, couche, dx, dy) >= -m) d = m; else avant = m;
  }
  // deux centimètres plus loin : sur le côté d'un tableau, on lit franchement la couleur du mur au lieu d'hésiter entre mur et menuiserie
  float biais = length(bPente);
  vec2 q = f - bPente * d - bPente / biais * 0.0075 * smoothstep(0.03, 0.12, biais);
  bFlanc = smoothstep(0.02, 0.07, hauteurB(q, couche, dx, dy) + d);
  return clamp(q, 0.002, 0.998);
}
#endif

/* Garde-corps en fer d'une porte-fenêtre, dessiné dans son propre plan à 10 cm devant le mur. Renvoie sa part dans le pixel. */
float gardeB(vec2 f, vec2 dx, vec2 dy) {
  vec2 p = f + bPente * 0.10, l = vec2(abs(dx.x) + abs(dy.x), abs(dx.y) + abs(dy.y)) * vec2(3.0, 2.9) + 1e-4;
  float x = (p.x - 0.5) * 3.0, y = p.y * 2.9;
  if (abs(x) > 0.66 || y < 0.09 || y > 1.04) return 0.0;
  float barreau = clamp((0.009 - abs(fract(x / 0.11) - 0.5) * 0.11) / l.x + 0.5, 0.0, 1.0);
  barreau = mix(barreau, 0.17, clamp(l.x * 14.0 - 0.6, 0.0, 1.0));                             // de loin, les barreaux se fondent en un voile
  float lisse = min(min(abs(y - 0.115), abs(y - 0.83)), min(abs(y - 1.015) - 0.006, 0.66 - abs(x)));
  return max(barreau, clamp((0.013 - lisse) / l.y + 0.5, 0.0, 1.0));
}

void composeBati(inout vec3 couleur) {
  float type = vInfo.x, mat = vInfo.y;
  bN = inverseTransformDirection(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), viewMatrix);   // près de la caméra, vViewPosition est bien plus précis que vLoc
  bRelief = vec2(0.0); bVitre = 0.0; bEclat = vec3(0.0); bMetal = 0.0; bMiroir = 0.0; bRugosite = 0.92;
  float hb = fract(dot(vTeinte, vec3(127.1, 311.7, 74.7)) * 43.7);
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
  if (type > 30.5) {                                       // toit
    float couche = 8.0 + mat;
    vec3 a = matiereB(couche, vBati, mat < 1.5 ? 1.25 : 0.8);
    bMetal = step(3.5, mat) * step(mat, 4.5) * 0.35;
    bRugosite = mat < 0.5 ? 0.86 : mat < 1.5 ? 0.74 : mat < 2.5 ? 0.52 : mat < 3.5 ? 0.82 : mat < 4.5 ? 0.42 : mat > 5.5 && mat < 6.5 ? 0.12 : 0.92;
    float usure = mat < 3.5 ? 0.34 : 0.14;
    couleur = teinte * a * (1.0 - usure * 0.5 + usure * taches);
    if (mat < 3.5) {                                       // aucune tuile n'a tout à fait la couleur de sa voisine, et les réparations font des plaques
      vec2 t = vBati / (mat < 0.5 ? vec2(0.21, 0.345) : vec2(0.245, 0.45));
      float net = clamp(1.4 - max(fwidth(t.x), fwidth(t.y)) * 1.6, 0.0, 1.0), u = hacheB(floor(t) + floor(hb * 61.0)), plaque = bruitB(vBati * 0.22 + hb * 40.0);
      couleur *= 1.0 + net * 0.34 * (u - 0.5);
      if (mat < 1.5) couleur *= mix(vec3(1.0), u > 0.5 ? vec3(1.08, 0.98, 0.84) : vec3(0.93, 0.95, 0.98), net * 0.8) * mix(vec3(0.90, 0.93, 0.92), vec3(1.07, 1.01, 0.92), plaque);
    }
    if (mat < 3.5) couleur = mix(couleur, couleur * vec3(0.80, 0.86, 0.70), smoothstep(0.62, 0.9, taches) * 0.5 * hb);   // mousse et lichen
    if (mat > 5.5 && mat < 6.5) { bVitre = 0.8; couleur = vec3(0.30, 0.38, 0.35) * a; }
    return;
  }

  // coordonnées du mur en mètres
  vec2 metres;
  if (abs(bN.y) > 0.7) metres = vLoc.xz;
  else { float g = floor(atan(bN.z, bN.x) * 2.546479 + 0.5) / 2.546479; metres = vec2(dot(vLoc.xz, vec2(sin(g), -cos(g))), vLoc.y); }
  if (mat > 6.5 && type > 27.5) metres = metres.yx;
  float rude = mat < 0.5 ? 0.35 : mat < 1.5 ? 0.9 : 1.1;
  vec3 a = matiereB(mat, metres, rude);
  bool enduit = mat < 1.5;
  bRugosite = mat > 4.5 && mat < 5.5 ? 0.46 : mat > 6.5 ? 0.72 : 0.93;
  vec3 mur = teinte * a * (enduit ? 0.92 + 0.13 * taches : 0.88 + 0.2 * taches);

  if (type > 24.5) {
#ifdef DETAILS_BATI
    if (type < 25.5) {                                     // génoise : deux rangs de tuiles sous l'égout
      vec2 p = vec2(vBati.x / 0.21, vBati.y * 2.0); p.x += 0.5 * floor(p.y);
      vec2 f = vec2(fract(p.x) - 0.5, fract(p.y));
      float d = length(f * vec2(1.0, 0.95)), net = clamp(1.6 - fwidth(p.x) * 2.2, 0.0, 1.0);
      vec3 terre = vec3(0.46, 0.21, 0.12);
      vec3 g = d < 0.30 ? terre * 0.22 : d < 0.46 ? terre : mur * 0.9;
      mur = mix(mix(mur, terre, 0.42) * 0.72, g, net) * (0.75 + 0.25 * f.y);
    } else if (type < 26.5) {                              // garde-corps à barreaux
      float x = fract(vBati.x / 0.12), y = vBati.y, l = fwidth(vBati.x) / 0.12;
      bool plein = y > 0.94 || y < 0.07 || (l < 0.8 ? x < 0.24 : hacheB(gl_FragCoord.xy) < 0.3);
      if (mat > 6.5) plein = plein || fract(vBati.x / 0.14) < 0.72;
      if (!plein) discard;
    } else if (type < 27.5) {                              // garde-corps vitré
      if (vBati.y < 0.95) { mur = vec3(0.16, 0.21, 0.23); bVitre = 0.7; bRugosite = 0.08; }
    } else if (type > 28.5) {                              // bord de toit : bouts ronds des tuiles canal
      vec2 q = vec2(abs(fract(vBati.x / 0.21) - 0.5) * 0.21, vBati.y - 0.015);
      float d = length(q), net = clamp(1.6 - fwidth(vBati.x) * 10.0, 0.0, 1.0);
      if (net > 0.6 && d > 0.105 && vBati.y > 0.06) discard;
      mur = mix(mur * 0.8, d < 0.082 ? mur * 0.16 : mur * (0.8 + 2.0 * (d - 0.08)), net);
    }
#endif
    if (type < 28.5 && type > 27.5 && vBati.y < 0.0) mur *= vBati.y > -0.10 ? 0.86 : vBati.y > -0.15 ? 0.45 : 1.0;      // couronnement de cheminée et son ombre
    couleur = mur;
    return;
  }

  // façade : la travée courante
  float nb = mod(vInfo.w, 32.0), drap = floor(vInfo.w / 32.0);
  bool socle = mod(drap, 2.0) > 0.5, cadres = drap > 1.5;
  vec2 k = floor(vBati), f = fract(vBati);
  if (socle && vBati.y < 0.26) mur = mix(mur, mur * vec3(0.72, 0.68, 0.64), 0.85);
  if (type < 21.5 && vBati.y < 0.9) mur *= 1.0 - 0.17 * (1.0 - smoothstep(-0.1, 0.30, vBati.y + 0.25 * taches)) * float(vBati.y > -1.9);   // éclaboussures au pied du mur
  vec2 pente = vec2(dFdx(vNuance.g), dFdy(vNuance.g));
  if (dot(pente, pente) > 1e-13) mur *= 1.0 - 0.42 * exp(-max(0.0, (vTeinte.g - vNuance.g) * 29.0) * 3.2);     // ombre douce sous le débord du toit
  if (type > 0.5 && k.x >= 0.0 && k.x < nb && k.y >= 0.0) {
    float h = hacheB(k + floor(hb * 977.0) + nb * 3.7 + floor(vInfo.z) * 11.0 + floor(bN.xz * 5.0 + 0.5) * 17.0);
    float melange = floor(vInfo.z / 16.0);
    int choix = ouverture(int(type + 0.5), melange > 0.5, ivec2(k + 0.5), int(nb + 0.5), fract(h * 5.31));
    if (choix == 0) { couleur = mur; return; }
    float couche = imageTravee(choix, h, hb);
    vec2 dx = dFdx(vBati), dy = dFdy(vBati);
#ifdef PARALLAXE_BATI
    regardB();
    vec2 devant = f;
    f = creuse(f, couche, dx, dy);
#endif
    vec3 p = vec3(f.x, 1.0 - f.y, couche);
    vec3 c = textureGrad(tTravC, p, dx, dy).rgb, m = textureGrad(tTravM, p, dx, dy).rgb, n = textureGrad(tTravN, p, dx, dy).rgb;
    if (cadres) mur = mix(mur, vec3(0.74, 0.66, 0.54) * (0.6 + 0.4 * a), n.b * 0.9);
    vec3 menuiserie = uMenuiseries[int(mod(vInfo.z, 16.0) + 0.5)] * (0.86 + 0.28 * hb);
    float libre = clamp(1.0 - m.r - m.g, 0.0, 1.0);
    couleur = mur * c * m.r + menuiserie * c * m.g + lineaireB(c) * libre;
#ifdef RELIEF_BATI
    bRelief = bRelief * m.r + (n.rg * 2.0 - 1.0) * 1.1 * (cadres ? 1.0 : 1.0 - n.b);
#endif
    bVitre = m.b;
    bRugosite = mix(mix(bRugosite, 0.55, 1.0 - m.r), 0.07, m.b);
    bAlea = h;
    float allume = step(0.58, fract(h * 13.7)) * uNuit;                                        // le soir, une fenêtre sur deux ou trois s'allume
    bEclat = m.b * allume * vec3(1.0, 0.68, 0.34) * (0.35 + 1.5 * c);
    couleur *= 1.0 - 0.22 * bFlanc;
    if (choix == 2) {
#ifdef PARALLAXE_BATI
      float fer = gardeB(devant, dx, dy);
#else
      float fer = gardeB(f, dx, dy);
#endif
      couleur = mix(couleur, vec3(0.012, 0.012, 0.014), fer); bVitre *= 1.0 - fer; bEclat *= 1.0 - fer; bRelief *= 1.0 - fer; bRugosite = mix(bRugosite, 0.5, fer);
    }
  } else couleur = mur;
}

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
#endif
#else
  eclat = pow(max(dot(W, uSoleilMonde), 0.0), 180.0) * 2.2;                                    // sans matériau physique, le soleil se reflète ici
#endif
  return bEclat + (bMiroir * ciel + bVitre * (0.16 + 0.62 * rasant) * ciel + bVitre * eclat * vec3(1.0, 0.92, 0.8) + bMetal * 0.28 * ciel) * jour;
}
