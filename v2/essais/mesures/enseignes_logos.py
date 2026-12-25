"""Couleurs dominantes des enseignes d'après le logo montré par leur page Wikipédia en français : on ne garde que les codes couleur et leur part, jamais l'image.
Usage : python -I v2/essais/mesures/enseignes_logos.py <sortie.json> "Page|Page|..."   (une page à la fois, 1,2 s entre deux)"""
import collections, io, json, re, sys, time, urllib.parse, urllib.request
import numpy as np
from PIL import Image

UA = {"User-Agent": "Mozilla/5.0 (script de mesure)"}


def lis(u):
    for k in range(5):
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=40).read()
        except Exception as e:
            time.sleep(5 * 2 ** k); err = e
    raise err


api = lambda **k: json.loads(lis("https://fr.wikipedia.org/w/api.php?" + urllib.parse.urlencode(dict(k, format="json"))))
lettres = lambda t: re.sub(r"\W", "", t).lower()
R = {}
for t in sys.argv[2].split("|"):
    try:
        d = api(action="query", titles=t, redirects=1, generator="images", gimlimit=60, prop="imageinfo", iiprop="url", iiurlwidth=300); cle = lettres(re.sub(r"\(.*\)", "", t))[:6]
        P = [p for p in d.get("query", {}).get("pages", {}).values() if p.get("imageinfo") and re.search(r"\.(svg|png|gif)$", p["title"], re.I) and not re.search("commons|wiki|disambig|icon|loupe", p["title"], re.I) and (re.search("logo", p["title"], re.I) or cle in lettres(p["title"]))]
        P.sort(key=lambda p: (cle not in lettres(p["title"]), not re.search("logo", p["title"], re.I), -int((re.findall(r"20\d\d", p["title"]) or [0])[-1])))
        if not P:
            print(t, "rien", flush=True); time.sleep(1); continue
        a = np.asarray(Image.open(io.BytesIO(lis(P[0]["imageinfo"][0]["thumburl"]))).convert("RGBA")).reshape(-1, 4); o = a[a[:, 3] > 200][:, :3]; q = o // 24; L = []
        for v, n in collections.Counter(map(tuple, q)).most_common(40):
            if all(sum(abs(int(x) - int(y)) for x, y in zip(v, w[0])) > 3 for w in L):
                L.append((v, n, o[(q == v).all(1)].mean(0)))
        R[t] = dict(fichier=P[0]["title"], transparent=round(float((a[:, 3] < 50).mean()), 2), couleurs=[("#%02x%02x%02x" % tuple(int(round(x)) for x in w[2]), round(w[1] / max(len(o), 1), 2)) for w in L[:4]]); print(t, R[t], flush=True)
    except Exception as e:
        print(t, "ECHEC", repr(e)[:90], flush=True)
    json.dump(R, open(sys.argv[1], "w"), ensure_ascii=False, indent=1); time.sleep(1.2)
