varying vec3 vLoc;                    // position dans la tuile, en mètres
#ifdef PRES_BATI
// objets et baies modelés près du joueur (batiments_pres.js)
attribute vec4 aF;                    // repère de la façade (x, y, z, en huitièmes de mètre normalisés) et nombre au hasard de la travée
attribute vec4 aI;                    // image de travée, pièce (+ 16 si garde-corps devant), menuiserie, matière du mur
attribute vec4 aT;                    // couleur (sRGB) et ombre propre
varying vec4 vF;
flat varying vec4 vI;
varying vec4 vT;
void decodeBati() {
  vF = vec4(aF.xyz * 8.0, aF.w);
  vI = aI;
  vT = aT;
  vLoc = position;
}
#else
attribute float sty;
varying vec2 vBati;                   // travées et étages (mur) ou mètres (toit)
flat varying vec4 vInfo;              // type, matière, couleur des menuiseries (+ 16 si mélange), drapeau
flat varying vec3 vTeinte;            // couleur du bâtiment (sRGB)
varying vec3 vNuance;                 // la même, interpolée

void decodeBati() {
  float type = mod(sty, 32.0), matiere = floor(sty / 32.0);
  vec2 q = uv / 64.0;
  vLoc = position * vec3(modelMatrix[0][0], modelMatrix[1][1], modelMatrix[2][2]);
  vTeinte = color;
  vNuance = color;
  vInfo = vec4(type, matiere, 0.0, 0.0);
  vBati = q;
  if (type < 24.5) {
    vec2 p = q + 512.0;
    vInfo.z = floor(p.x / 32.0);
    vInfo.w = floor(p.y / 8.0);
    vBati = vec2(p.x - 32.0 * vInfo.z - 2.0, p.y - 8.0 * vInfo.w - 2.0);
  }
}
#endif
