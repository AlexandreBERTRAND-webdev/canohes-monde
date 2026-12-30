// La place que l'écran laisse à la carte, en pixels : { g, h, l, b } (gauche, haut, largeur, bas). Le panneau la donne, la carte et le plan la lisent.
export const place = { libre: () => ({ g: 0, h: 0, l: innerWidth, b: innerHeight }) };
