"""Extrait régional d'OpenStreetMap (Geofabrik, sinon le miroir d'OpenStreetMap France), téléchargé une seule fois pour tous les modules de données communes. communs.py l'efface à la fin."""
import os, time, urllib.request

URL = ("https://download.geofabrik.de/europe/france/languedoc-roussillon-latest.osm.pbf", "https://download.openstreetmap.fr/extracts/europe/france/languedoc_roussillon-latest.osm.pbf")


def pbf(dest):
    """Chemin de region.osm.pbf dans `dest`, téléchargé s'il manque."""
    f = os.path.join(dest, "region.osm.pbf")
    for e in range(6):
        if os.path.exists(f) and os.path.getsize(f) > 1e8:
            return f
        try:
            urllib.request.urlretrieve(URL[e % 2], f + ".part")
            os.replace(f + ".part", f)
        except Exception as x:
            print("OpenStreetMap : nouvel essai", e, x, flush=True); time.sleep(10 * 2 ** e)
    raise RuntimeError("extrait OpenStreetMap indisponible")
