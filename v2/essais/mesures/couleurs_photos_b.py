"""Relevé des teintes de façade, deuxième étape : où était l'appareil, puis quelle teinte a chaque mur. À lancer sur GitHub par couleurs_lot.sh, après couleurs_photos_a.py.
Usage : python couleurs_photos_b.py <sortie> <calcul de l'étape a, ou dossier déjà rempli> <part/parts> [calcul de couleurs_photos_ign.py : place des photos de l'IGN]
Position. La note d'une photo seule (recouvrement des volumes et de l'image) est plate le long d'une rue de façades accolées : elle choisit au hasard à 3 ou 5 m près, donc une maison à côté. L'erreur du GPS, elle, change
lentement d'une photo à la suivante, l'appareil était sur la rue, et chaque appareil a un retard constant le long de sa marche. suite() réunit tout cela (chaîne de Markov cachée sur une grille de 1 m) et rend aussi
l'incertitude qui reste (« flou », en mètres).
Teinte. Façade redressée à 30 pixels par mètre, lue à bonne distance des maisons mitoyennes ; teintes dominantes du mur, du pied de mur, de la chaussée, et deux blancs de référence : la peinture de la chaussée et le capot de la voiture de l'IGN.
La teinte lue est brute : la correction de l'appareil et de la lumière est faite ensuite par v2/departement/couleurs_murs.py. facades_<part>.jsonl : une ligne par photo et ses façades ; vues/<photo>_<n>.jpg : façade redressée."""
import glob, io, json, math, multiprocessing as mp, os, subprocess, sys, time
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
PPM = 30
REGLAGE = dict(kappa=60.0, gps=2.6, rue=0.8, bruit=0.5, derive=0.05, tau=45.0)      # réglé sur les maisons vues deux jours différents (couleurs_murs.py verifie)
RETARD = {}                                                    # recul de l'appareil sur son GPS le long de la marche, en mètres : mesuré par retards()


def appareil(q):
    return f"{q['appareil']}|{(q['auteur'] or '').split('@')[0]}"


def fin(M, ordre=3):
    """Carte 9 x 9 au pas de 2 m ramenée au pas de 1 m (17 x 17)."""
    from scipy.ndimage import map_coordinates
    k = np.arange(17) / 2; return map_coordinates(np.asarray(M, float), np.meshgrid(k, k, indexing="ij"), order=ordre, mode="nearest")


G1 = np.arange(-8, 9.0); GX, GY = np.meshgrid(G1, G1)


def marches(L):
    """Direction de la marche (est, nord) à chaque photo d'une suite, ou None."""
    D = []
    for i, q in enumerate(L):
        a, b = L[max(0, i - 1)], L[min(len(L) - 1, i + 1)]; u = np.array([b["x"] - a["x"], b["y"] - a["y"]]); n = np.hypot(*u); D.append(u / n if n > 3 and b["t"] - a["t"] < 60 else None)
    return D


def suite(L, r, retard=RETARD):
    """Pour une suite de photos (note, rue, t) : [(dx, dy, flou)]."""
    from scipy.ndimage import gaussian_filter
    n = len(L); lp, A, D = [], [], marches(L)
    for q, u in zip(L, D):
        rec = retard.get(appareil(q), 0.0); m = u * rec if u is not None else np.zeros(2); a = np.exp(-((GX - m[0]) ** 2 + (GY - m[1]) ** 2) / (2 * r["gps"] ** 2)); d = fin(q["rue"], 1)
        N = fin(q["note"]); A.append((a + 1e-9) / (a + 1e-9).sum()); lp.append(np.exp(r["kappa"] * (N - N.max()) - np.clip(d - 0.5, 0, 6) ** 2 / (2 * r["rue"] ** 2)) + 1e-12)

    def passe(sens):
        F = [None] * n; f = None
        for i in range(n)[::sens]:
            if f is None:
                p = A[i]
            else:
                dt = abs(L[i]["t"] - L[i - sens]["t"]); w = math.exp(-dt / r["tau"]); g = gaussian_filter(f, math.sqrt(r["bruit"] ** 2 + r["derive"] * dt), mode="constant"); p = w * g / max(g.sum(), 1e-12) + (1 - w) * A[i]
            F[i] = p; f = p * lp[i]; f = f / max(f.sum(), 1e-300)
        return F
    av, ar = passe(1), passe(-1); R = []
    for i in range(n):
        p = av[i] * ar[i] / np.maximum(A[i], 1e-9) * lp[i]; p /= max(p.sum(), 1e-300); s = gaussian_filter(p, 1.0); j = np.unravel_index(int(s.argmax()), s.shape); w = p * ((GX - G1[j[1]]) ** 2 + (GY - G1[j[0]]) ** 2 < 6.3); w /= max(w.sum(), 1e-300); x, y = (w * GX).sum(), (w * GY).sum(); R.append((float(x), float(y), float(math.sqrt((p * ((GX - x) ** 2 + (GY - y) ** 2)).sum() / 2))))
    return R


def morceaux(F):
    """Suites de photos, coupées aux pauses de plus de deux minutes."""
    S = {}
    for q in F:
        if "note" in q:
            S.setdefault(q["suite"], []).append(q)
    M = []
    for L in S.values():
        L.sort(key=lambda q: q["t"]); d = [0] + [k for k in range(1, len(L)) if L[k]["t"] - L[k - 1]["t"] > 120] + [len(L)]; M += [L[a:b] for a, b in zip(d, d[1:])]
    return M


def retards(F, mini=40):
    """Recul moyen de chaque appareil le long de sa marche : sommet de la note moyenne, tournée dans le sens de la marche."""
    from scipy.ndimage import map_coordinates
    S = {}; s = np.arange(-7, 7.1, 0.5)
    for L in morceaux(F):
        for q, u in zip(L, marches(L)):
            if u is not None:
                N = np.asarray(q["note"]); N = N - N.mean(); S.setdefault(appareil(q), []).append(map_coordinates(N, [(u[1] * s + 8) / 2, (u[0] * s + 8) / 2], order=1))
    return {a: round(float(s[np.argmax(np.mean(v, 0))]), 1) for a, v in S.items() if len(v) >= mini}, {a: np.round(np.mean(v, 0), 4).tolist() for a, v in S.items() if len(v) >= mini}


# ---------- lecture d'une teinte ----------
def dominante(px, n=3):
    """Teintes dominantes d'un nuage de pixels sRGB (n, 3) : [[L, a, b, part, écart-type de L], ...]. Le mur est un paquet serré, les fenêtres, volets et ombres en font d'autres."""
    from scipy.ndimage import gaussian_filter
    from skimage.color import rgb2lab
    if len(px) < 250:
        return []
    px = px[:: max(1, len(px) // 12000)]; brule = (px.max(1) >= 252); L = rgb2lab(px[None].astype(np.uint8))[0].astype(np.float32)[~brule]; N = len(px)
    if len(L) < 200:
        return []
    q = np.stack([(L[:, 0] / 3).clip(0, 33), ((L[:, 1] + 40) / 2).clip(0, 39), ((L[:, 2] + 40) / 2).clip(0, 47)], 1).astype(int); R, reste = [], np.ones(len(L), bool)
    for _ in range(n):
        if reste.sum() < 0.06 * N or reste.sum() < 120:
            break
        H = gaussian_filter(np.bincount(np.ravel_multi_index(q[reste].T, (34, 40, 48)), minlength=34 * 40 * 48).reshape(34, 40, 48).astype(np.float32), (1.6, 1.0, 1.0)); c = np.array(np.unravel_index(H.argmax(), H.shape)) * [3, 2, 2] + [1.5, -39, -39.0]; L_ = L[reste]
        for _ in range(4):
            d = ((L_ - c) / [9, 5, 5.5]) ** 2; k = d.sum(1) < 1
            if k.sum() < 30:
                break
            c = L_[k].mean(0)
        if k.sum() < 30:
            break
        R.append([*(round(float(v), 1) for v in c), round(float(k.sum() / N), 3), round(float(L_[k][:, 0].std()), 1)]); i = np.nonzero(reste)[0]; reste[i[((L_ - c) / [12, 6.5, 7]) .__pow__(2).sum(1) < 1]] = False
    return R


def grain(I, m):
    """Rugosité vue : écart de clarté entre le pixel et sa moyenne à 20 cm (galets, moellons et brique ressortent, l'enduit non)."""
    import cv2
    g = cv2.cvtColor(I, cv2.COLOR_RGB2LAB)[..., 0].astype(np.float32) * 100 / 255; d = np.abs(cv2.GaussianBlur(g, (0, 0), 0.8) - cv2.GaussianBlur(g, (0, 0), 0.10 * PPM + 1.5))[m]
    return round(float(np.median(d)), 2) if len(d) > 400 else None


def blancs(pt, route, ign):
    """Deux blancs de référence : la peinture de la chaussée [L, a, b, pixels] et le capot de la voiture de l'IGN [L, a, b, écart-type de L]."""
    import cv2
    from skimage.color import rgb2lab
    m = cv2.erode(route.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0; R = {}
    if m.sum() > 2000:
        L = rgb2lab(pt[m][None])[0]; s = np.median(L[:, 0]); k = (L[:, 0] > max(s + 20, 45)) & (np.hypot(L[:, 1], L[:, 2]) < 16)
        if 60 < k.sum() < 0.35 * len(L):
            b = L[k]; b = b[b[:, 0] > np.quantile(b[:, 0], 0.5)]; R["peinture"] = [*(round(float(v), 1) for v in np.median(b, 0)), int(k.sum())]
    if ign:
        h, l = pt.shape[:2]; L = rgb2lab(pt[int(h * 0.72):int(h * 0.79), int(l * 0.02):int(l * 0.13)].reshape(1, -1, 3))[0]; R["capot"] = [*(round(float(v), 1) for v in np.median(L, 0)), round(float(L[:, 0].std()), 1)]
    return R


# ---------- un ouvrier ----------
def ouvrier(entree, sortie, A, gpkg, S):
    import cv2, shapely
    from PIL import Image
    from photo_geometrie import Photo
    from photo_recalage import murs, rendu
    cv2.setNumThreads(1)
    while (q := entree.get()) is not None:
        t = time.time(); R = {k: q[k] for k in ("photo", "x", "y", "territoire", "appareil", "auteur", "date", "accord", "suite", "zc", "cap0", "genre")}; R["facades"] = []; pid, g, champ, x, y = q["photo"], q["genre"], q["champ"], q["x"], q["y"]
        try:
            im = Image.open(f"{A}/ph/{pid}.jpg").convert("RGB"); I0 = np.asarray(im); cl = np.asarray(Image.open(f"{A}/cl/{pid}.png")); h, l = (2 * v for v in cl.shape); vu = lambda *c: np.isin(cl, c); B, W = murs(gpkg, x, y); p0 = q["pose"]; dx, dy, flou = q["ou"]
            pt = np.asarray(im.resize((l // 2, h // 2), Image.BOX)); bas = np.zeros(cl.shape, bool); bas[int(cl.shape[0] * 0.52):] = True
            if g == "tour":
                bas[int(cl.shape[0] * 0.80):] = False         # toit de la voiture
            route = vu(5) & bas; R["route"], R["trottoir"] = dominante(pt[route]), dominante(pt[vu(6) & bas], 2); R.update(blancs(pt, route, str(q["auteur"]).startswith("ign_maj")))
            # la position est connue : reste à remettre le cap, le tangage et la hauteur
            w_, h_ = 256, 256 * im.height // im.width; plein, vide = (cv2.resize(m.astype(np.uint8), (w_, h_), interpolation=cv2.INTER_NEAREST) > 0 for m in (vu(1, 2), vu(3, 5, 6, 7))); petit = np.zeros((im.height, im.width, 3), np.uint8); u0 = plein | vide

            def note(p):
                m = rendu(Photo(petit, x + dx, y + dy, q["zc"] + p[2], q["cap0"] + p[0], g, champ, p[1], p0[5]), B, W, w_, h_) > 0; return (m & plein).sum() / max(1, ((m & u0) | plein).sum()) - 0.002 * abs(p[0]) - 0.01 * abs(p[2])
            i, j = int(np.clip(round((dy + 8) / 2), 0, 8)), int(np.clip(round((dx + 8) / 2), 0, 8)); p = np.array([q["dcap"][i][j], p0[3], p0[4]], float); s0 = note(p)
            for pas in ((2.0, 1.5, 0.3), (0.8, 0.6, 0.12)):
                for _ in range(3):
                    mieux = False
                    for k in range(3):
                        for sg in (-1, 1):
                            r = p.copy(); r[k] += sg * pas[k]
                            if abs(r[0]) <= 10 and abs(r[2]) <= 1 and (v := note(r)) > s0 + 1e-4:
                                s0, p, mieux = v, r, True
                    if not mieux:
                        break
            R.update(pose=[round(dx, 2), round(dy, 2), *(round(float(v), 2) for v in p), p0[5]], flou=round(flou, 2), recouvre=round(float(s0), 3))
            if s0 < 0.33:
                raise ValueError("recalage douteux")
            P = (x + dx, y + dy, q["zc"] + p[2], q["cap0"] + p[0], g, champ, p[1], p0[5]); ph = Photo(I0, *P); ps = Photo(np.stack([cv2.resize(vu(c).astype(np.uint8) * 255, (im.width, im.height), interpolation=cv2.INTER_LINEAR) for c in (1, 2, 4)], -1), *P)
            Z_ = rendu(ph, B, W, 512, 512 * im.height // im.width); nb = np.bincount(Z_.ravel(), minlength=len(W) + 1)[1:]; n = 0; bords = shapely.STRtree([b["g"] for b in B])
            for i in np.argsort(-nb)[:16]:
                kb, a, b = W[i]; f = B[kb]; Lg = float(np.hypot(*(b - a)))
                if nb[i] < 500 or Lg < 2.5 or f["leger"] or f["aire"] < 25 or n >= (10 if g == "tour" else 5):
                    continue
                mi = (a + b) / 2 - ph.p[:2]; nn = np.array([b[1] - a[1], a[0] - b[0]]) / Lg; dist = float(-(mi @ nn)); s = min(max(0, float((ph.p[:2] - a) @ (b - a)) / Lg), Lg); pr = a + (b - a) * s / Lg - ph.p[:2]; dm = float(np.hypot(*pr))
                if dist < 1.5 or dm > 24 or dist / max(dm, 0.1) < 0.35 and dist < 4:
                    continue
                inc = math.degrees(math.acos(min(1, dist / max(0.1, float(np.hypot(*mi))))))
                L0 = min(Lg, 14.0); s0_ = min(max(0, s - L0 / 2), Lg - L0); a2, b2 = a + (b - a) * s0_ / Lg, a + (b - a) * (s0_ + L0) / Lg; z0, z1 = f["z"] - 0.2, min(f["zt"] + 0.3, f["z"] + 12)
                I, ok = ph.facade(a2, b2, z0, z1, PPM); Z, _ = ps.facade(a2, b2, z0, z1, PPM); mb, mu, cv = (Z[..., c] > 127 for c in range(3)); ht = np.linspace(z1 - z0, 0, I.shape[0])[:, None] * np.ones((1, I.shape[1])) - 0.2
                # devant ce mur, un bâtiment plus proche ? on ne garde que la partie que le rendu donne à cette façade
                D = np.zeros((*I.shape[:2], 3)); u = (np.arange(I.shape[1]) + .5) / I.shape[1]; D[..., :2] = a2 + (b2 - a2) * u[None, :, None] - ph.p[:2]; D[..., 2] = z0 + ht + 0.2 - ph.p[2]; cx, cy, _ = ph.pixel(D[::8, ::8]); m0 = Z_[np.clip(cy * Z_.shape[0] / im.height, 0, Z_.shape[0] - 1).astype(int), np.clip(np.mod(cx, im.width) * 512 / im.width, 0, 511).astype(int)] == i + 1
                ok &= cv2.resize(m0.astype(np.uint8), (I.shape[1], I.shape[0]), interpolation=cv2.INTER_NEAREST) > 0
                # mitoyen d'un côté ou de l'autre : la lecture s'arrête avant (un mètre et demi au plus), c'est là que la maison d'à côté déborde quand la position est fausse d'un ou deux mètres
                m1 = min(1.5, 0.2 * L0) if s0_ < 0.5 and any(k != kb for k in bords.query(shapely.Point(a), predicate="dwithin", distance=0.6)) else 0.0; m2 = min(1.5, 0.2 * L0) if s0_ + L0 > Lg - 0.5 and any(k != kb for k in bords.query(shapely.Point(b), predicate="dwithin", distance=0.6)) else 0.0
                bord = np.zeros(I.shape[1], bool); bord[int(m1 * PPM):I.shape[1] - int(m2 * PPM)] = True; mm = ok & bord[None] & (mb | mu & (ht > 2.2)); part = float(mm.mean() / max(0.2, bord.mean()))
                if part < 0.22 or mm.sum() < 1500:
                    continue
                haut = mm & (ht > 0.9) & (ht < z1 - z0 - 0.8); pied = mm & mb & (ht > 0.05) & (ht < 0.7); T = dominante(I[haut])
                if not T:
                    continue
                h2 = mm & (ht > 2.0) & (ht < z1 - z0 - 0.6); T2 = dominante(I[h2]) if h2.sum() > 1500 else []      # au-dessus des clôtures, des portails et des portes de garage
                q_ = dict(n=n, cleabs=f["cleabs"], cx=round(f["x"], 1), cy=round(f["y"], 1), fx=round(float(a2[0] + b2[0]) / 2, 1), fy=round(float(a2[1] + b2[1]) / 2, 1), cap_mur=round(math.degrees(math.atan2(nn[0], nn[1])) % 360, 1), dist=round(dm, 1), incidence=round(inc), longueur=round(Lg, 1), hauteur=round(f["zt"] - f["z"], 1), part=round(part, 2), mitoyen=int(m1 > 0) + int(m2 > 0), pixels=int(nb[i]), teintes=T, hautes=T2, pied=dominante(I[pied], 2), grain=grain(I, haut),
                          brule=round(float((I[haut].max(1) >= 252).mean()), 2), clot=round(float(((cv | mu) & ok & (ht < 1.8)).sum() / max(1, (ok & (ht < 1.8)).sum())), 2), aire=round(f["aire"]), h=f["h"], etages=f["etages"], usage=f["usage"], nature=f["nature"], logements=f["logements"], murs=f["murs"], annee=f["annee"], z=round(f["z"]))
                R["facades"].append(q_); Image.fromarray(I).save(f"{S}/vues/{pid}_{n}.jpg", quality=82); n += 1
        except Exception as ex:
            R["echec"] = f"{type(ex).__name__} {ex}"[:120]
        R["s"] = round(time.time() - t, 1); sortie.put(R)
    sortie.put(None)


def telecharge(run, S):
    """Sorties de l'étape a : les fiches de toutes les machines (les retards se mesurent sur l'ensemble)."""
    if os.path.isdir(run):
        return run
    subprocess.run(["gh", "run", "download", run, "-R", os.environ["REPO"], "-p", "blocs-*", "-D", S], check=True); return S


if __name__ == "__main__":
    S, run = sys.argv[1:3]; k, n = map(int, sys.argv[3].split("/")); os.makedirs(f"{S}/vues", exist_ok=True); t0 = time.time(); A = telecharge(run, "travail/a"); gpkg = (glob.glob("travail/*.gpkg") + ["wfs"])[0]
    F, neuf = [], {q["photo"]: q for f in glob.glob(f"{telecharge(sys.argv[4], 'travail/ign')}/**/ign_*.jsonl", recursive=True) for q in map(json.loads, open(f))} if len(sys.argv) > 4 else {}
    for f in sorted(glob.glob(f"{A}/**/cartes_*.jsonl", recursive=True)):
        for l in open(f):
            q = json.loads(l); q = neuf.get(q["photo"], q); q["dos"] = os.path.dirname(f); F.append(q)
    rec, courbes = retards(F); print("retards", rec, flush=True); reg = dict(REGLAGE, **json.loads(os.environ.get("REGLAGE", "{}"))); M = morceaux(F); veut = set(open(os.environ["SEULES"]).read().split()) if os.environ.get("SEULES") else None
    for L in M:
        for q, o in zip(L, suite(L, reg, rec)):
            q["ou"] = o
    json.dump(dict(retards=rec, courbes=courbes, reglage=reg), open(f"{S}/positions_{k}.json", "w")); T = [q for q in F if "ou" in q and (veut is None or q["photo"] in veut)][k::n]; print(len(F), "photos,", len(M), "morceaux,", len(T), "pour cette machine ; flou médian", round(float(np.median([q["ou"][2] for q in F if "ou" in q])), 2), "m ; déplacement médian", round(float(np.median([math.hypot(*q["ou"][:2]) for q in F if "ou" in q])), 2), "m", flush=True)
    c = mp.get_context("spawn"); NW = int(os.environ.get("OUVRIERS", 4)); E, G = c.Queue(NW * 2), c.Queue(); par = {}
    for q in T:
        par.setdefault(q["dos"], []).append(q)
    fait = nf = 0
    with open(f"{S}/facades_{k}.jsonl", "w") as o:
        for dos, L in par.items():
            W = [c.Process(target=ouvrier, args=(E, G, dos, gpkg, S)) for _ in range(NW)]; [w.start() for w in W]; import threading; threading.Thread(target=lambda L=L: ([E.put(q) for q in L], [E.put(None) for _ in range(NW)]), daemon=True).start(); fin_ = 0
            while fin_ < NW:
                r = G.get()
                if r is None:
                    fin_ += 1; continue
                o.write(json.dumps(r, ensure_ascii=False) + "\n"); o.flush(); fait += 1; nf += len(r["facades"])
                if fait % 100 == 0:
                    print(f"{fait}/{len(T)} photos, {nf} façades, {time.time() - t0:.0f} s, dernière {r['s']} s {r.get('echec', '')}", flush=True)
            [w.join() for w in W]
    print("fini", fait, "photos,", nf, "façades,", round(time.time() - t0), "s")
