"""Couleurs des enseignes d'après leur logo publié (Wikidata P154, fichier SVG de Wikimedia Commons) : on ne garde que les codes couleur, jamais le dessin.
Usage : python -I v2/essais/mesures/enseignes_couleurs.py <sortie.json> nom=Qnnn ..."""
import collections, json, re, sys, time, urllib.parse, urllib.request

UA = {"User-Agent": "Mozilla/5.0 (script de mesure)"}
NOMS = dict(white="#ffffff", black="#000000", red="#ff0000", yellow="#ffff00", blue="#0000ff", green="#008000", orange="#ffa500")


def lis(u):
    for k in range(6):
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
        except Exception as e:
            time.sleep(4 * 2 ** k); err = e
    raise err


R = {}
for q in sys.argv[2:]:
    nom, Q = q.split("=")
    try:
        c = json.loads(lis(f"https://www.wikidata.org/wiki/Special:EntityData/{Q}.json"))["entities"]
        c = next(iter(c.values()))["claims"]
        L = [s for p in ("P154", "P8972") for s in c.get(p, []) if s["mainsnak"].get("datavalue")]
        L.sort(key=lambda s: ("P582" in s.get("qualifiers", {}), s["rank"] != "preferred", -int((s.get("qualifiers", {}).get("P580") or [{}])[0].get("datavalue", {}).get("value", {}).get("time", "+0000")[1:5] or 0)))
        f = next((s["mainsnak"]["datavalue"]["value"] for s in L if s["mainsnak"]["datavalue"]["value"].lower().endswith(".svg")), None)
        if not f:
            R[nom] = dict(q=Q, fichier=[s["mainsnak"]["datavalue"]["value"] for s in L][:2]); print(nom, "pas de SVG", R[nom]); continue
        t = lis("https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(f.replace(" ", "_"))).decode("utf-8", "replace")
        t = re.sub(r"<(metadata|sodipodi:namedview)[\s\S]*?</\1>|<sodipodi:namedview[^>]*/>", "", t)
        t = re.sub(r"\b(fill|stop-color|stroke)\s*[:=]\s*[\"']?\s*(white|black|red|yellow|blue|green|orange)\b", lambda m: f"{m[1]}:{NOMS[m[2]]}", t)
        t = re.sub(r"rgb\((\d+),\s*(\d+),\s*(\d+)\)", lambda m: "#%02x%02x%02x" % tuple(map(int, m.groups())), t)
        n = collections.Counter()
        for h in re.findall(r"(?:fill|stop-color|stroke|color)\s*[:=]\s*[\"']?\s*(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})\b", t):
            h = h.lower(); n["#" + "".join(a * 2 for a in h[1:]) if len(h) == 4 else h] += 1
        R[nom] = dict(q=Q, fichier=f, page="https://commons.wikimedia.org/wiki/File:" + urllib.parse.quote(f.replace(" ", "_")), couleurs=[k for k, _ in n.most_common(6)])
        print(nom, f, n.most_common(6), flush=True)
    except Exception as e:
        print(nom, "ECHEC", e); R[nom] = dict(q=Q, erreur=str(e))
    time.sleep(3)
json.dump(R, open(sys.argv[1], "w"), ensure_ascii=False, indent=1)
