"""Planche de photos libres (Wikimedia Commons) de façades d'enseignes : sert à relever couleurs et formes, rien n'est repris dans le jeu.
Usage : python -I v2/essais/mesures/enseignes_photos.py <sortie.jpg> <photos par enseigne> "nom=Catégorie|Catégorie" ...   ; écrit aussi <sortie>.txt : titre, auteur, licence, année de chaque photo"""
import io, json, re, sys, time, urllib.parse, urllib.request
from PIL import Image, ImageDraw, ImageFont

UA = {"User-Agent": "Mozilla/5.0 (script de mesure)"}
NON = re.compile(r"logo|\.svg|\.pdf|\.webm|interior|int[ée]rieur|ticket|sac |produit|canette|tour de france|rayon|caisse|camion|truck|v[ée]hicule|chariot|savon", re.I)
P = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 14)


def lis(u):
    for k in range(6):
        time.sleep(2.5)                                          # Wikimedia demande peu de requêtes, une à la fois, et des vignettes aux tailles prévues (500 px)
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
        except Exception as e:
            err = e; time.sleep(max(int((getattr(e, 'headers', None) or {}).get('Retry-After') or 0), 30 * 2 ** k))
    raise err


def api(**k):
    for i in range(5):
        d = json.loads(lis("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(dict(k, format="json"))))
        if "error" not in d: return d["query"]
        time.sleep(4 * 2 ** i)
    return {}


def fichiers(cat, niveau=0):
    M = api(action="query", list="categorymembers", cmtitle="Category:" + cat, cmlimit=200).get("categorymembers", [])
    F = [m["title"] for m in M if m["ns"] == 6 and not NON.search(m["title"])]
    if len(F) < 8 and niveau < 2:
        for m in [m for m in M if m["ns"] == 14 and not re.search(r"logo|interior|vehicle|Tour de|rack|Drive", m["title"], re.I)][:4]:
            F += fichiers(m["title"][9:], niveau + 1)
            if len(F) > 14: break
    return F


sortie, n, L = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
W, H, notes, rangs = 460, 300, [], []
for q in L:
    nom, cats = q.split("=")
    F = []
    for c in cats.split("|"):
        F += fichiers(c)
    F = list(dict.fromkeys(F))
    infos = []
    for k in range(0, min(len(F), 100), 50):
        for p in api(action="query", titles="|".join(F[k:k + 50]), prop="imageinfo", iiprop="url|extmetadata|size", iiurlwidth=500).get("pages", {}).values():
            if p.get("imageinfo"):
                i = p["imageinfo"][0]; m = i.get("extmetadata", {}); v = lambda c: re.sub("<[^>]+>", "", m.get(c, {}).get("value", "")).strip()
                an = re.search(r"(19|20)\d\d", v("DateTimeOriginal") or v("DateTime")); infos.append((int(an[0]) if an else 0, p["title"], i.get("thumburl"), v("Artist")[:50], v("LicenseShortName"), i["width"] / i["height"]))
    infos.sort(key=lambda o: (-(1.1 < o[5] < 2.4), -o[0]))
    R = Image.new("RGB", (n * W, H + 18), "black"); d = ImageDraw.Draw(R); d.text((4, 1), f"{nom} ({len(F)} photos)", fill="white", font=P)
    for k, o in enumerate(infos[:n]):
        im = Image.open(io.BytesIO(lis(o[2]))).convert("RGB"); im.thumbnail((W, H)); R.paste(im, (k * W, 18)); d.text((k * W + 200, 1), f"{o[0]}", fill="yellow", font=P)
        notes.append(f"{nom} | {o[0]} | {o[1]} | {o[3]} | {o[4]}"); time.sleep(0.4)
    rangs.append(R); print(nom, len(F), flush=True)
T = Image.new("RGB", (n * W, sum(r.height for r in rangs)))
y = 0
for r in rangs:
    T.paste(r, (0, y)); y += r.height
T.save(sortie, quality=82); open(sortie + ".txt", "w").write("\n".join(notes)); print(T.size)
