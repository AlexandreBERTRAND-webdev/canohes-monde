precision highp sampler2DArray;
uniform sampler2DArray tMat, tMatN, tTravC, tTravM, tTravN;
uniform vec3 uMenuiseries[16];
uniform float uTailles[16];
uniform vec2 uTravees[25];
uniform float uNuit;
uniform vec3 uSoleilMonde, uCielHaut, uCielBas;
varying vec3 vLoc;
varying vec2 vBati;
flat varying vec4 vInfo;
flat varying vec3 vTeinte;

// partagé entre les trois étapes (couleur, relief, éclat)
vec3 bN, bT;                          // normale et tangente dans le monde
vec2 bRelief;                         // pente locale (matière + travée)
float bVitre, bAlea, bMetal;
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

void composeBati(inout vec3 couleur) {
  float type = vInfo.x, mat = vInfo.y;
  bN = normalize(cross(dFdx(vLoc), dFdy(vLoc)));
  bRelief = vec2(0.0); bVitre = 0.0; bEclat = vec3(0.0); bMetal = 0.0;
  float hb = fract(dot(vTeinte, vec3(127.1, 311.7, 74.7)) * 43.7);
  bAlea = hb;
  vec3 teinte = lineaireB(vTeinte);
  float plat = length(bN.xz);
  bT = plat > 0.05 ? vec3(bN.z, 0.0, -bN.x) / plat : vec3(1.0, 0.0, 0.0);
  float taches = bruitB(vLoc.xz * 0.35 + vLoc.y * vec2(0.21, 0.33)) * 0.6 + bruitB(vLoc.xz * 1.3 + vLoc.yy * 0.9) * 0.4;

  if (type > 30.5) {                                       // toit
    float couche = 8.0 + mat;
    vec3 a = matiereB(couche, vBati, mat < 1.5 ? 1.25 : 0.8);
    bMetal = step(3.5, mat) * step(mat, 4.5);
    float usure = mat < 3.5 ? 0.34 : 0.14;
    couleur = teinte * a * (1.0 - usure * 0.5 + usure * taches);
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
      if (vBati.y < 0.95) { mur = vec3(0.16, 0.21, 0.23); bVitre = 0.7; }
    }
#endif
    couleur = mur;
    return;
  }

  // façade : la travée courante
  float nb = mod(vInfo.w, 32.0), drap = floor(vInfo.w / 32.0);
  bool socle = mod(drap, 2.0) > 0.5, cadres = drap > 1.5;
  vec2 k = floor(vBati), f = fract(vBati);
  if (socle && vBati.y < 0.26) mur = mix(mur, mur * vec3(0.72, 0.68, 0.64), 0.85);
  if (type < 21.5 && vBati.y < 0.9) mur *= 1.0 - 0.17 * (1.0 - smoothstep(-0.1, 0.30, vBati.y + 0.25 * taches)) * float(vBati.y > -1.9);   // éclaboussures au pied du mur
  if (type > 0.5 && k.x >= 0.0 && k.x < nb && k.y >= 0.0) {
    float h = hacheB(k + floor(hb * 977.0) + nb * 3.7 + floor(vInfo.z) * 11.0 + floor(bN.xz * 5.0 + 0.5) * 17.0);
    float couche = imageTravee(int(type + 0.5), h, hb);
    vec2 dx = dFdx(vBati), dy = dFdy(vBati);
    vec3 p = vec3(f.x, 1.0 - f.y, couche);
    vec3 c = textureGrad(tTravC, p, dx, dy).rgb, m = textureGrad(tTravM, p, dx, dy).rgb, n = textureGrad(tTravN, p, dx, dy).rgb;
    if (cadres) mur = mix(mur, vec3(0.74, 0.66, 0.54) * (0.6 + 0.4 * a), n.b * 0.9);
    vec3 menuiserie = uMenuiseries[int(vInfo.z + 0.5)] * (0.86 + 0.28 * hb);
    float libre = clamp(1.0 - m.r - m.g, 0.0, 1.0);
    couleur = mur * c * m.r + menuiserie * c * m.g + lineaireB(c) * libre;
#ifdef RELIEF_BATI
    bRelief = bRelief * m.r + (n.rg * 2.0 - 1.0) * 1.1 * (cadres ? 1.0 : 1.0 - n.b);
#endif
    bVitre = m.b;
    bAlea = h;
    float allume = step(0.58, fract(h * 13.7)) * uNuit;                                        // le soir, une fenêtre sur deux ou trois s'allume
    bEclat = m.b * allume * vec3(1.0, 0.68, 0.34) * (0.35 + 1.5 * c);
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
  if (bVitre < 0.02 && bMetal < 0.5) return bEclat;
  vec3 V = normalize(vViewPosition), W = inverseTransformDirection(reflect(-V, normalize(n + (bAlea - 0.5) * 0.03)), viewMatrix);
  float rasant = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 4.0);
  vec3 ciel = mix(uCielBas, uCielHaut, clamp(W.y * 1.4, 0.0, 1.0)) * smoothstep(-0.25, 0.12, W.y) + vec3(0.16, 0.15, 0.13) * (1.0 - smoothstep(-0.25, 0.12, W.y));
  float eclat = pow(max(dot(W, uSoleilMonde), 0.0), 180.0) * 2.2;
  float jour = 1.0 - 0.93 * uNuit;
  return bEclat + (bVitre * (0.16 + 0.62 * rasant) * ciel + bVitre * eclat * vec3(1.0, 0.92, 0.8) + bMetal * 0.10 * ciel) * jour;
}
