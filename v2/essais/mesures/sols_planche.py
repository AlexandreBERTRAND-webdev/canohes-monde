"""Planche : photo aérienne IGN, puis sol du jeu (une image par dossier de plaques), parkings IGN de plus de 500 m2 en rouge.
Usage : sols_planche.py <parkings500.json ou -> <sortie.jpg> x0 y0 cote <dossier des .sol> [autre dossier ...]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sols_outils import *
pk, sortie, x0, y0, cote, *dos = sys.argv[1:]
x0, y0, cote, px = float(x0), float(y0), float(cote), 900
G = [] if pk == "-" else [g for g, _ in geojson(pk) if g.bounds[0] < x0 + cote and g.bounds[2] > x0 and g.bounds[1] < y0 + cote and g.bounds[3] > y0]
ims = [image(x0, y0, cote, px)] + [colorie(fenetre(d, x0, y0, cote), px) for d in dos]
cote_a_cote([contours(m, G, x0, y0, cote) for m in ims]).save(sortie, quality=88)
