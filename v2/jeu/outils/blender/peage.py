"""Gare de péage : pièces fabriquées dans Blender (module bpy, sans fenêtre) et rangées dans public/ouvrages/peage.glb.

  /home/alex/projets/canohes-v2-wt/outils-blender/bin/python v2/jeu/outils/blender/peage.py [image de contrôle.png]

Repère d'une pièce, en mètres : x = sens de passage, y = à gauche du conducteur, z = haut ; origine au sol, au milieu de la pièce.
Pièces : ilot, cabine, borne, barriere, signal (au-dessus d'une voie, face au conducteur), auvent (une voie de large, 5,6 m sur 13), poteau.
Chacune existe en version « _loin », sans arrondis ni petits détails. La couleur (sRGB) est dans l'attribut de sommet _teinte, la matière dans
_sty (codes de rendu/routes.js : 10 métal, 11 béton, 13 peinture, 14 vitre, 15 lampe). Aucune marque, aucun logo."""
import math, os, sys
import bpy
import bmesh                                                       # après bpy, qui le fournit
from mathutils import Matrix, Vector

ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(ICI, "..", "..", "public", "ouvrages", "peage.glb")
METAL, BETON, PEINTURE, VITRE, LAMPE = 10, 11, 13, 14, 15
BLANC, GRIS, SOMBRE, BLEU = (.86, .865, .86), (.62, .635, .65), (.16, .175, .19), (.13, .27, .46)
ROUGE, VERT, VERRE, ACIER = (.74, .13, .11), (.25, .95, .45), (.23, .31, .35), (.66, .68, .70)


class Piece:
    """Assemble des volumes simples dans un seul maillage, avec couleur et matière par face."""

    def __init__(self, nom, fin=True):
        self.nom, self.fin, self.bm = nom + ("" if fin else "_loin"), fin, bmesh.new()
        self.col = self.bm.loops.layers.float_color.new("Color")
        self.sty = self.bm.loops.layers.float.new("_sty_coin")

    def _peint(self, faces, col, sty):
        for f in faces:
            for l in f.loops:
                l[self.col] = (*col, 1.0); l[self.sty] = sty

    def _ajoute(self, t, col, sty, arrondi=0.0, m=None):
        """Verse le volume provisoire t dans la pièce, arêtes adoucies de « arrondi » mètres."""
        if arrondi and self.fin:
            vives = [e for e in t.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.6]
            bmesh.ops.bevel(t, geom=vives, offset=arrondi, segments=2, profile=0.6, affect="EDGES", clamp_overlap=True)
        if m is not None:
            t.transform(m)
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        provisoire = bpy.data.meshes.new("t"); t.to_mesh(provisoire); t.free()
        avant = set(self.bm.faces); self.bm.from_mesh(provisoire); bpy.data.meshes.remove(provisoire)
        self._peint([f for f in self.bm.faces if f not in avant], col, sty)

    def boite(self, x, y, z, col, sty=PEINTURE, arrondi=0.0, m=None):
        """Pavé donné par ses intervalles (x0, x1), (y0, y1), (z0, z1)."""
        t = bmesh.new(); bmesh.ops.create_cube(t, size=1.0)
        t.transform(Matrix.Translation(((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2)) @ Matrix.Diagonal((x[1] - x[0], y[1] - y[0], z[1] - z[0], 1)))
        self._ajoute(t, col, sty, arrondi, m)

    def prisme(self, contour, z, col, sty=PEINTURE, arrondi=0.0, m=None):
        """Contour fermé (x, y) monté de z0 à z1."""
        t = bmesh.new(); bas = [t.verts.new((x, y, z[0])) for x, y in contour]; haut = [t.verts.new((x, y, z[1])) for x, y in contour]; n = len(contour)
        t.faces.new(bas[::-1]); t.faces.new(haut)
        for i in range(n):
            t.faces.new((bas[i], bas[(i + 1) % n], haut[(i + 1) % n], haut[i]))
        self._ajoute(t, col, sty, arrondi, m)

    def tube(self, r, z, col, sty=METAL, m=None, cotes=12):
        n = cotes if self.fin else 6
        self.prisme([(r * math.cos(k * math.tau / n), r * math.sin(k * math.tau / n)) for k in range(n)], z, col, sty, 0, m)

    def objet(self):
        """Termine le maillage : ombre de contact près du sol, normales lissées sauf aux arêtes vives."""
        bm = self.bm
        for f in bm.faces:
            f.smooth = True
            for l in f.loops:
                c = l[self.col]; h = l.vert.co.z
                if self.nom.split("_")[0] in ("cabine", "borne", "barriere", "poteau", "ilot"):
                    k = 0.72 + 0.28 * min(1.0, h / 0.45); l[self.col] = (c[0] * k, c[1] * k, c[2] * k, 1.0)
        for e in bm.edges:
            e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < 0.62
        bmesh.ops.triangulate(bm, faces=bm.faces)
        me = bpy.data.meshes.new(self.nom); bm.to_mesh(me); bm.free()
        # couleur et matière sont constantes sur un volume et les volumes ne partagent aucun sommet : on les passe du coin au sommet
        v = me.attributes.new("_sty", "FLOAT", "POINT"); c = me.attributes.new("_teinte", "FLOAT_VECTOR", "POINT"); sty, col = me.attributes["_sty_coin"], me.color_attributes["Color"]
        for l in me.loops:
            v.data[l.vertex_index].value = sty.data[l.index].value; c.data[l.vertex_index].vector = col.data[l.index].color[:3]
        me.attributes.remove(me.attributes["_sty_coin"])
        o = bpy.data.objects.new(self.nom, me); bpy.context.collection.objects.link(o); return o


def stade(l, w, n):
    """Contour allongé à bouts ronds : longueur l, largeur w."""
    r = w / 2; a = [(-math.pi / 2 + k * math.pi / n) for k in range(n + 1)]
    return [(l / 2 - r + r * math.cos(t), r * math.sin(t)) for t in a] + [(-l / 2 + r - r * math.cos(t), -r * math.sin(t)) for t in a]


def ilot(fin):
    """Îlot de 17,2 m sur 1,6 : bordure de granit, dessus de béton, musoir rond à bandes blanches et potelets à chaque bout."""
    p = Piece("ilot", fin); n = 8 if fin else 3
    p.prisme(stade(17.2, 1.6, n), (-0.3, 0.18), (.70, .695, .675), BETON, 0.025)
    p.prisme(stade(16.9, 1.3, n), (0.1, 0.205), (.60, .585, .55), BETON)
    for s in (-1, 1):
        m = Matrix.Translation((s * 7.72, 0, 0))
        for z0, z1, c, r in ((0.18, 0.52, SOMBRE, .50), (0.52, 0.74, (.9, .9, .88), .505), (0.74, 0.96, SOMBRE, .50), (0.96, 1.10, (.9, .9, .88), .505)):
            p.tube(r, (z0, z1), c, PEINTURE, m, 20)
        if fin:
            p.tube(.40, (1.10, 1.16), SOMBRE, PEINTURE, m, 20)
            for y in (-.52, .52):
                p.tube(.055, (0.2, 1.02), ACIER, METAL, Matrix.Translation((s * 5.9, y, 0)))
                p.tube(.057, (0.80, 0.92), ROUGE, PEINTURE, Matrix.Translation((s * 5.9, y, 0)))
    return p.objet()


def cabine(fin):
    """Cabine vitrée d'un agent : 2,9 m sur 1,3, allège pleine, vitres sur les quatre côtés, casquette fine."""
    p = Piece("cabine", fin); X, Y = 1.45, 0.62; z0, za, zv, zt = 0.2, 1.12, 2.42, 2.62
    p.boite((-X, X), (-Y, Y), (z0, za), BLANC, PEINTURE, 0.04)
    p.boite((-X - .012, X + .012), (-Y - .012, Y + .012), (za - .24, za - .10), BLEU, PEINTURE)
    p.boite((-X + .05, X - .05), (-Y + .05, Y - .05), (za, zv), VERRE, VITRE)
    p.boite((-X, X), (-Y, Y), (zv, zt), BLANC, PEINTURE, 0.02)
    p.boite((-X - .28, X + .28), (-Y - .16, Y + .16), (zt, zt + .11), (.78, .79, .79), PEINTURE, 0.03)
    if fin:
        for x in (-X + .035, -.42, .42, X - .035):                              # montants fins
            for y in (-Y + .03, Y - .03):
                p.boite((x - .035, x + .035), (y - .032, y + .032), (za, zv), GRIS, METAL)
        for y in (-Y - .10, Y - .02):                                            # tablette sous le guichet
            p.boite((-.40, .40), (y, y + .12), (za - .02, za + .03), ACIER, METAL, .008)
        p.boite((X - .02, X + .03), (-.02, .46), (z0 + .05, zv - .06), GRIS, METAL, .01)      # porte à l'arrière
        p.boite((X + .03, X + .07), (.02, .06), (1.05, 1.25), SOMBRE, METAL)
        p.boite((-.55, .35), (-.38, .38), (zt + .11, zt + .43), GRIS, PEINTURE, .04)          # climatiseur
        p.boite((-.9, .9), (-.07, .07), (zv - .10, zv - .055), (1, .97, .88), LAMPE)          # tube au plafond
    return p.objet()


def borne(fin):
    """Borne de paiement à hauteur de vitre : corps incliné, écran, fente, boutons, petit toit et lampe. La face est vers y négatif (le conducteur)."""
    p = Piece("borne", fin)
    p.boite((-.36, .36), (-.24, .26), (.2, 1.62), GRIS, PEINTURE, .045)
    p.boite((-.30, .30), (-.262, -.20), (.62, 1.52), SOMBRE, PEINTURE, .02)
    p.boite((-.50, .50), (-.46, .34), (1.72, 1.79), BLEU, PEINTURE, .025)
    p.boite((-.28, .28), (-.10, .20), (1.60, 1.73), GRIS, PEINTURE)
    if fin:
        p.boite((-.20, .12), (-.275, -.25), (1.22, 1.44), (.35, .62, .72), LAMPE, .006)       # écran
        for i, c in enumerate(((.85, .72, .16), (.86, .87, .86), (.20, .58, .30))):
            p.boite((-.20 + i * .12, -.12 + i * .12), (-.278, -.25), (1.06, 1.13), c, PEINTURE, .008)
        p.boite((-.18, .10), (-.272, -.25), (.92, .955), ACIER, METAL); p.boite((-.16, .08), (-.276, -.25), (.93, .945), (.03, .03, .03), PEINTURE)
        p.boite((-.20, .14), (-.285, -.25), (.70, .82), ACIER, METAL, .01)                    # réceptacle
        p.boite((.17, .26), (-.272, -.25), (1.26, 1.42), ACIER, METAL)                         # interphone
        p.boite((-.34, .34), (-.36, -.30), (1.695, 1.722), (1, .97, .88), LAMPE)
    return p.objet()


def barriere(fin):
    """Barrière ouverte : coffret d'un mètre et lisse fine, presque verticale, qui se couche vers y négatif quand elle se ferme."""
    p = Piece("barriere", fin)
    p.boite((-.17, .17), (-.19, .19), (.2, 1.12), BLANC, PEINTURE, .035)
    p.boite((-.19, .19), (-.21, .21), (1.12, 1.17), SOMBRE, PEINTURE, .015)
    m = Matrix.Translation((-.21, 0, 1.0)) @ Matrix.Rotation(math.radians(-8), 4, "X")     # 82 degrés
    lon, n = 3.1, 7
    for i in range(n):
        p.boite((-.02, .02), (-.05, .05), (i * lon / n, (i + 1) * lon / n), ROUGE if i % 2 else (.92, .92, .90), PEINTURE, 0, m)
    if fin:
        p.boite((-.035, .10), (-.09, .09), (-.16, .12), ACIER, METAL, .015, m)
    return p.objet()


def signal(fin):
    """Panneau suspendu au-dessus d'une voie : flèche verte allumée et cartouche clair, tournés vers le conducteur (x négatif). Origine sous l'auvent."""
    p = Piece("signal", fin)
    p.boite((-.09, .09), (-1.15, 1.15), (-1.12, -.12), SOMBRE, PEINTURE, .03)
    p.boite((-.03, .03), (-.8, -.74), (-.14, .02), ACIER, METAL); p.boite((-.03, .03), (.74, .8), (-.14, .02), ACIER, METAL)
    x = (-.105, -.085)
    fleche = [(-.09, .32), (-.09, 0), (-.30, 0), (0, -.36), (.30, 0), (.09, 0), (.09, .32)]
    m = Matrix.Translation((-.10, -.55, -.60)) @ Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    p.prisme(fleche, (-.01, .01), VERT, LAMPE, 0, m)
    p.boite(x, (.12, .98), (-.98, -.26), BLEU, PEINTURE)
    if fin:                                                                                  # dessin d'une carte et de pièces, sans marque
        y0 = -.112; p.boite((y0, -.10), (.26, .84), (-.62, -.34), (.93, .93, .91), PEINTURE); p.boite((y0 - .004, -.10), (.26, .84), (-.46, -.40), SOMBRE, PEINTURE)
        for y in (.38, .55, .72):
            p.tube(.065, (-.006, .006), (.93, .82, .35), PEINTURE, Matrix.Translation((y0, y, -.80)) @ Matrix.Rotation(math.pi / 2, 4, "Y"), 14)
    return p.objet()


def auvent(fin):
    """Une voie d'auvent (5,6 m de large, 13 de profondeur) : sous-face claire, rive fine et légèrement cintrée, rampes de lumière. Origine sous la dalle."""
    p = Piece("auvent", fin); D, w, n = 6.5, 2.8, 10 if fin else 4
    haut = lambda x: .42 + .55 * (1 - (x / D) ** 2)                                           # dos cintré
    prof = [(-D, 0), (D, 0)] + [(D - 2 * D * k / n, haut(D - 2 * D * k / n)) for k in range(n + 1)]
    m = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))                      # (x, z) monté selon y
    p.prisme(prof, (-w, w), (.74, .75, .755), PEINTURE, 0, m)
    for s in (-1, 1):
        x = (s * D - .05, s * D + .05)
        p.boite(x, (-w, w), (-.06, .50), BLANC, PEINTURE); p.boite((x[0] - .008, x[1] + .008), (-w, w), (.05, .15), BLEU, PEINTURE)
        p.boite((s * 2.6 - .07, s * 2.6 + .07), (-1.5, 1.5), (-.05, .01), (1, .98, .92), LAMPE)
    if fin:
        for x in (-4.6, 0, 4.6):                                                              # joints de la sous-face
            p.boite((x - .012, x + .012), (-w, w), (-.004, .004), SOMBRE, PEINTURE)
        p.boite((-D, D), (-.012, .012), (-.004, .004), SOMBRE, PEINTURE)
    return p.objet()


def poteau(fin):
    """Deux colonnes d'acier et leur tête, de l'îlot (0,2 m) à la sous-face de l'auvent (5,5 m)."""
    p = Piece("poteau", fin)
    for x in (-3.4, 3.4):
        m = Matrix.Translation((x, 0, 0))
        p.tube(.17, (.2, 5.5), (.80, .81, .81), PEINTURE, m, 16)
        if fin:
            p.tube(.27, (.2, .30), GRIS, METAL, m, 16); p.tube(.24, (5.36, 5.5), GRIS, METAL, m, 16)
    return p.objet()


def controle(chemin, objets):
    """Image de contrôle : les pièces détaillées en ligne, avec les couleurs de sommet."""
    s = bpy.context.scene; mat = bpy.data.materials.new("c"); mat.use_nodes = True; nt = mat.node_tree
    a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Color"; g = nt.nodes.new("ShaderNodeGamma"); g.inputs[1].default_value = 2.2
    nt.links.new(a.outputs[0], g.inputs[0]); nt.links.new(g.outputs[0], nt.nodes["Principled BSDF"].inputs["Base Color"])
    place = dict(ilot=(0, 0, 0), cabine=(0.9, 0, 0), borne=(-2.6, 0, 0), barriere=(4.2, 0, 0), signal=(-6.4, -2.8, 5.5), auvent=(0, -2.8, 5.5), poteau=(0, 0, 0))
    for o in objets:
        o.hide_render = o.name.endswith("_loin")
        if not o.hide_render:
            o.location = place[o.name]; o.data.materials.append(mat)
    s.render.engine = "CYCLES"; s.cycles.samples = 24; s.cycles.device = "CPU"; s.render.threads_mode = "FIXED"; s.render.threads = 3
    s.render.resolution_x, s.render.resolution_y = 960, 600
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.55, .68, .85, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .9
    l = bpy.data.lights.new("s", "SUN"); l.energy = 3.0; lo = bpy.data.objects.new("s", l); lo.rotation_euler = (.75, .25, -.9); s.collection.objects.link(lo)
    c = bpy.data.cameras.new("c"); c.lens = 26; co = bpy.data.objects.new("c", c); s.collection.objects.link(co); s.camera = co
    co.location = (-10.5, -5.6, 2.3); co.rotation_euler = (Vector((0.5, -.6, 2.0)) - co.location).to_track_quat("-Z", "Y").to_euler()
    s.render.filepath = chemin; bpy.ops.render.render(write_still=True)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objets = [f(fin) for f in (ilot, cabine, borne, barriere, signal, auvent, poteau) for fin in (True, False)]
    os.makedirs(os.path.dirname(SORTIE), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=SORTIE, export_format="GLB", export_yup=True, export_attributes=True, export_normals=True, export_texcoords=False,
                              export_materials="NONE", export_vertex_color="NONE", export_animations=False)
    for o in objets:
        print(f"{o.name:14s} {len(o.data.polygons):6d} triangles")
    print(os.path.getsize(SORTIE) // 1024, "Ko")
    if len(sys.argv) > 1:
        controle(sys.argv[1], objets)


main()
