"""Propose les lieux du face à face : photos recalées sur la BD TOPO (couleurs_photos_b.py) où l'on voit une rue et plusieurs bâtiments à bonne distance.
Usage : python face_a_face_choix.py <facades_*.jsonl, séparés par des virgules> <dessein.json> <sortie> [nombre par territoire] [territoires, séparés par des virgules]
Écrit <sortie>/lieux_<territoire>.json et <sortie>/p_<territoire>.jpg : la vue redressée et, en rouge, le contour des bâtiments de la BD TOPO : le cadrage est bon quand il suit les murs. Le choix final se fait à l'oeil."""
import collections, glob, io, json, math, os, sys, time, urllib.request
import numpy as np
from PIL import Image, ImageDraw

ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
from face_a_face import H, L, UA  # noqa: E402
from photo_geometrie import Photo, cap_centre, optique  # noqa: E402
from photo_recalage import murs, rendu  # noqa: E402

F, des, S = [json.loads(l) for g in sys.argv[1].split(",") for f in sorted(glob.glob(g)) for l in open(f)], {q[0]: q for q in json.load(open(sys.argv[2]))}, sys.argv[3]; N = int(sys.argv[4]) if len(sys.argv) > 4 else 12
os.makedirs(S + "/sd", exist_ok=True); par = collections.defaultdict(list); veut = sys.argv[5].split(",") if len(sys.argv) > 5 else None
for r in F:
    if r.get("pose") and r["accord"][1] >= float(os.environ.get("ACCORD", 0.62)) and r["photo"] in des and (not veut or r["territoire"] in veut):
        par[r["territoire"]].append(r)
for t, P in par.items():
    P.sort(key=lambda r: -(r["accord"][1] + 0.05 * min(len(r["facades"]), 6) + 0.02 * np.mean([f["dist"] for f in r["facades"]] or [0]))); G = []; essais = 0
    for r in P:
        if len(G) >= N or essais > 5 * N:
            break
        q = des[r["photo"]]; p = r["pose"]; x, y = r["x"] + p[0], r["y"] + p[1]
        if any(math.hypot(x - e["x"], y - e["y"]) < 250 for e in G):
            continue
        essais += 1; g, ch = optique(q[5], q[4], q[6]); B, W = murs("wfs", x, y, 70); time.sleep(0.3)
        if not W:
            continue
        sol = min(B, key=lambda b: math.hypot(b["x"] - x, b["y"] - y))["z"]; med = float(np.median([b["z"] for b in B])); zc = min(B, key=lambda b: abs(b["z"] - med))["z"] + (2.4 if g == "tour" else 1.5) + p[4]; centre = cap_centre(q[3] or 0, q[6]) + p[2]; oeil = min(3.2, max(1.2, zc - sol)); M = None
        for cap in (range(0, 360, 20) if g == "tour" else [centre]):
            champ = 80 if g == "tour" else min(80, 0.78 * (ch or 80)); Z = rendu(Photo(np.zeros((H, L, 3), np.uint8), x, y, sol + oeil, cap, "droite", champ), B, W, L // 4, H // 4); n = np.bincount(Z.ravel(), minlength=len(W) + 1)[1:]; bat = collections.Counter()
            for i, k in enumerate(n):
                bat[W[i][0]] += int(k)
            grands = sum(v > 0.015 * Z.size for v in bat.values()); part = float((Z > 0).mean()); gros = max(bat.values()) / max(1, Z.size); no = min(grands, 5) - 6 * abs(part - 0.42) - 5 * max(0, gros - 0.25)
            if M is None or no > M[0]:
                M = (no, cap, champ, grands, part)
        if M[0] < 1.2:
            continue
        f = f"{S}/sd/{r['photo']}.jpg"
        if not os.path.exists(f):
            try:
                open(f, "wb").write(urllib.request.urlopen(urllib.request.Request(q[8], headers=UA), timeout=60).read()); time.sleep(0.5)
            except Exception:
                continue
        G.append(dict(nom=f"{t[:4]}_{len(G)}", titre="", panoramax=r["photo"], territoire=t, x=round(x, 1), y=round(y, 1), cap=round(M[1] % 360), cap_image=round(centre % 360, 1), cap_photo=q[3], tangage=p[3], roulis=p[5], oeil=round(oeil, 1), champ=round(M[2]), sd=q[8], appareil=q[5], angle=q[4], auteur=q[6], date=str(q[7])[:10], accord=r["accord"][1]))
        ph = Photo(np.asarray(Image.open(f).convert("RGB")), 0, 0, 0, centre, g, ch, p[3], p[5]); im = Image.fromarray(ph.droite(round(M[1] % 360), round(M[2]), L, H)[0]); im.save(f"{S}/{G[-1]['nom']}.jpg", quality=88)
        Z = rendu(Photo(np.zeros((H, L, 3), np.uint8), x, y, sol + oeil, round(M[1] % 360), "droite", round(M[2])), B, W, L, H); K = np.array([0] + [w[0] + 1 for w in W])[Z]; bord = (np.diff(K, axis=0, append=K[-1:]) != 0) | (np.diff(K, axis=1, append=K[:, -1:]) != 0); a = np.asarray(im).copy(); a[bord | np.roll(bord, 1, 0) | np.roll(bord, 1, 1)] = (255, 0, 0); Image.fromarray(a).save(f"{S}/{G[-1]['nom']}_c.jpg", quality=80)
        print(t, G[-1]["nom"], M, r["accord"], flush=True)
    json.dump(G, open(f"{S}/lieux_{t}.json", "w"), ensure_ascii=False, indent=1); W_ = Image.new("RGB", (4 * 484, -(-len(G) // 4) * 346 or 1)); d = ImageDraw.Draw(W_)
    for i, e in enumerate(G):
        W_.paste(Image.open(f"{S}/{e['nom']}_c.jpg").resize((480, 320)), (i % 4 * 484, i // 4 * 346 + 22)); d.text((i % 4 * 484 + 4, i // 4 * 346 + 4), f"{e['nom']} {e['appareil']} accord {e['accord']} {e['date']}", fill="white")
    W_.save(f"{S}/p_{t}.jpg", quality=82)
