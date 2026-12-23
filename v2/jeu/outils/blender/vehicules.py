"""Modèles des véhicules : python v2/jeu/outils/blender/vehicules.py <dossier de sortie> [id ...]
Suite : node v2/jeu/outils/blender/vehicules_glb.mjs <dossier> (allègement, occlusion ambiante, GLB). Voir vehicules_outils.py."""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from vehicules_deux_roues import Moto, Velo  # noqa: E402
from vehicules_fourgon import Fourgon  # noqa: E402
from vehicules_lourds import Bus, Camion, Pompiers, Tracteur  # noqa: E402
from vehicules_outils import ecris  # noqa: E402
from vehicules_voitures import Berline, Police, Voiture  # noqa: E402
from vehicules_volants import Avion, Canadair, Helico  # noqa: E402

MODELES = {"citadine": Voiture, "berline": Berline, "police": Police, "camionnette": Fourgon, "avion": Avion, "canadair": Canadair, "helico": Helico, "bus": Bus, "pompiers": Pompiers, "camion": Camion, "tracteur": Tracteur, "moto": Moto, "velo": Velo}

if __name__ == "__main__":
    sortie, *ids = sys.argv[1:]
    Path(sortie).mkdir(parents=True, exist_ok=True)
    for i in ids or MODELES:
        t = time.time()
        objets, fiche = MODELES[i]().construit()
        ecris(f"{sortie}/{i}", objets, fiche)
        print(i, f"{time.time() - t:.1f} s")
