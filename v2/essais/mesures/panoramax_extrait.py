"""Catalogue des photos de rue Panoramax du département, sans télécharger une seule image.
Usage : python panoramax_extrait.py <sortie.parquet> [lon0 lat0 lon1 lat1]
Source : export hebdomadaire GeoParquet du catalogue (27 Go, lu à distance par duckdb, seules les lignes utiles sont lues).
Le catalogue demande de passer par cet export plutôt que par une grille d'appels à l'API de recherche.
Colonnes : id, lon, lat, cap (degrés, 0 = nord, sens des aiguilles), date, licence, angle (champ de vision horizontal, 360 = panorama), appareil, gps (précision en m), instance, auteur, suite, hd, sd."""
import sys, time
import duckdb

U = "https://api.panoramax.xyz/data/geoparquet/panoramax.parquet"
s, b = sys.argv[1], [float(v) for v in sys.argv[2:6]] or [1.70, 42.32, 3.20, 42.93]
c = duckdb.connect()
c.execute("SET memory_limit='500MB'; SET threads=3; INSTALL httpfs; LOAD httpfs;")
t = time.time()
c.execute(f"""COPY (SELECT id, bbox.xmin lon, bbox.ymin lat, "view:azimuth" cap, datetime date, license licence,
  "pers:interior_orientation".field_of_view angle, "pers:interior_orientation".camera_model appareil, "quality:horizontal_accuracy" gps, instance.name instance,
  providers[1].name auteur, collection suite,
  list_filter(assets, lambda a: list_contains(a.roles, 'data'))[1].href hd, list_filter(assets, lambda a: list_contains(a.roles, 'visual'))[1].href sd,
  "pers:interior_orientation".sensor_array_dimensions taille, "panoramax:horizontal_pixel_density" densite
  FROM read_parquet('{U}') WHERE bbox.xmin BETWEEN {b[0]} AND {b[2]} AND bbox.ymin BETWEEN {b[1]} AND {b[3]}) TO '{s}' (FORMAT parquet, COMPRESSION zstd)""")
print(f"lu en {time.time() - t:.0f} s")
for q in ("SELECT count(*), min(date), max(date) FROM t", "SELECT year(date) an, count(*) n, sum((angle = 360)::int) pano FROM t GROUP BY 1 ORDER BY 1",
          "SELECT instance, licence, count(*) FROM t GROUP BY 1, 2 ORDER BY 3 DESC", "SELECT appareil, angle, taille, count(*) n FROM t GROUP BY 1, 2, 3 ORDER BY 4 DESC LIMIT 25", "SELECT auteur, count(*) n FROM t GROUP BY 1 ORDER BY 2 DESC LIMIT 12"):
    print(q)
    for r in c.execute(q.replace("FROM t", f"FROM read_parquet('{s}')")).fetchall():
        print("  ", r)
