"""Bilan des relevés de facades.py : python v2/essais/mesures/bilan_facades.py murs_a.csv murs_b.csv ... (sans bibliothèque).
Une fenêtre est « impossible » si son mur est à moins de 1,90 m d'une parcelle voisine privée (Code civil, art. 678) ou donne sur le toit d'un voisin accolé.
Ce compte prend pour un voisin toute parcelle qui n'est pas une rue de la BD TOPO ; « sans terrain public » retire les parcelles des collectivités et des bailleurs (parkings, places, pieds d'immeubles)."""
import collections, csv, json, os, sys
F = lambda r, k: float(r[k] or 0)
FEN = lambda r: F(r, "vraies")
ouv = ("pfv_etage", "loggia", "balcon")


def etat(r):
    """Mur où une vraie fenêtre est interdite, ou presque toujours absente."""
    if F(r, "limite") >= 0.6:
        return "au-dessus du toit voisin" if r["dessus"] == "1" else "limite, voisin bâti" if r["voisin_bati"] == "1" else "limite, terrain voisin nu"
    if r["dessus"] == "1":                                       # même parcelle : sa propre annexe, une fenêtre est possible
        return "libre"
    if F(r, "bouche") >= 0.6:
        return "mur à moins de 1,90 m"
    return "libre"


def matiere(R):
    c = collections.Counter()
    for r in R:
        c[r["mur"]] += F(r, "long")
    return c


def bilan(R):
    B = {}
    for r in R:
        b = B.setdefault(r["cleabs"] + r["type"] + r["aire"], dict(r, murs=[]))
        b["murs"].append(r)
    L = list(B.values())
    for b in L:
        for k in ("vraies", "petites", "garage", "porte", "pfv_etage", "pfv_rez", "baie_etage", "baie_rez", "loggia", "balcon"):
            b[k] = sum(F(m, k) for m in b["murs"])
        b["a"] = int(b["a_topo"]) if b["a_topo"] else None
        b["gros"] = b["pfv_etage"] + b["loggia"] + b["balcon"] > 0
    part = lambda S, f: round(sum(map(f, S)) / len(S), 3) if S else None
    o = dict(batiments=len(L))
    vieux = [b for b in L if b["a"] and b["a"] < 1949 and int(b["niv"]) > 1]
    o["avant 1949 à étage"] = dict(n=len(vieux), garde_corps=part(vieux, lambda b: b["pfv_etage"] > 0), loggia_ou_balcon=part(vieux, lambda b: b["loggia"] + b["balcon"] > 0), un_des_trois=part(vieux, lambda b: b["gros"]), baie_vitree=part(vieux, lambda b: b["baie_etage"] + b["baie_rez"] > 0))
    mai = [b for b in L if b["usage"] == "Résidentiel" and 0 < int(b["logts"]) <= 2 and b["a"] and b["a"] >= 1949 and int(b["niv"]) > 1 and b["type"] not in ("immeuble", "hlm")]
    o["maisons depuis 1949 à étage"] = dict(n=len(mai), garde_corps=part(mai, lambda b: b["pfv_etage"] > 0), loggia_ou_balcon=part(mai, lambda b: b["loggia"] + b["balcon"] > 0), un_des_trois=part(mai, lambda b: b["gros"]))
    vil = [b for b in L if b["type"] == "ville_ancien" and int(b["niv"]) > 1]
    o["maisons de village à étage"] = dict(n=len(vil), garde_corps=part(vil, lambda b: b["pfv_etage"] > 0), nombre_moyen=round(sum(b["pfv_etage"] for b in vil) / max(1, len(vil)), 1))
    imm = [b for b in L if b["type"] in ("immeuble", "hlm")]
    mod = [b for b in imm if b["epoque"] != "ancien"]
    o["immeubles du jeu"] = dict(n=len(imm), dits_modernes=len(mod), modernes_avec_loggia_ou_balcon=part(mod, lambda b: b["loggia"] + b["balcon"] > 0), modernes_sans_aucun_logement=sum(int(b["logts"]) == 0 for b in mod), modernes_sans_date=sum(b["a"] is None for b in mod))
    grands = [b for b in L if F(b, "aire") > 40]
    if grands and "a_reel" in grands[0]:
        o["date connue des plus de 40 m2"] = dict(n=len(grands), bd_topo=part(grands, lambda b: b["a_topo"] != ""), avec_les_fichiers=part(grands, lambda b: b["a_reel"] != ""), renovations_corrigees=sum(b["douteuse"] == "1" for b in grands))
        pub = [b for b in L if b["public"]]
        o["bâtiments publics"] = dict(n=len(pub), genres=dict(collections.Counter(b["public"] for b in pub).most_common()), en_tole=sum(b["type"] in ("hangar", "commerce", "agricole") or b["mur"] == "bardage" for b in pub))
        o["matière des murs anciens (part du linéaire)"] = {f: {k: round(v / sum(c.values()), 2) for k, v in c.most_common(5)} for f, c in ((f, matiere([r for r in R if r["epoque"] == "ancien" and r["type"] in ("ville_ancien", "mas", "montagne_ancien") and (r["face"] == "rue") == (f == "rue")])) for f in ("rue", "pignons et arrières")) if c}
        o["volets roulants"] = {e: part([b for b in L if b["epoque"] == e and b["fenetre"] in ("FVB", "FVR") and int(b["logts"]) > 0], lambda b: b["fenetre"] == "FVR") for e in ("ancien", "moderne", "recent", "contemporain")}
    sans = [b for b in L if b["a"] is None and F(b, "aire") > 40]
    o["sans date de plus de 40 m2"] = dict(n=len(sans), types=dict(collections.Counter(b["type"] for b in sans).most_common(8)))
    ann = [b for b in L if b["type"] in ("annexe", "abri")]
    o["annexes"] = dict(n=len(ann), petites_fenetres=part(ann, lambda b: b["petites"] > 0), garage=part(ann, lambda b: b["garage"] > 0), porte=part(ann, lambda b: b["porte"] > 0))
    hab = [r for r in R if r["type"] not in ("annexe", "abri", "hangar", "agricole", "commerce", "serre", "fort", "eglise", "grange", "grange_plaine")]
    tot, lon = collections.Counter(), collections.Counter()
    avec = collections.Counter()
    for r in hab:
        e = etat(r)
        lg = F(r, "long")
        if lg < 1.7 or F(r, "haut") < 1.9:
            continue
        lon[e] += lg; tot[e] += FEN(r); avec[e] += lg * (FEN(r) > 0)
    T = sum(tot.values())
    o["fenêtres des maisons et immeubles"] = dict(total=int(T), impossibles=round(sum(v for k, v in tot.items() if k != "libre") / max(T, 1), 3), impossibles_sans_terrain_public=round(sum(FEN(r) for r in hab if etat(r) != "libre" and (F(r, "limite_jeu") >= 0.6 or r["dessus"] == "1" or F(r, "limite") < 0.6)) / max(T, 1), 3), part_des_fenetres={k: round(v / max(T, 1), 3) for k, v in tot.most_common()}, murs_perces={k: round(avec[k] / lon[k], 3) for k in lon}, part_du_lineaire={k: round(v / sum(lon.values()), 3) for k, v in lon.most_common()})
    rue = [r for r in R if r["type"] in ("ville_ancien", "villa", "pavillon", "contemporain", "montagne_ancien", "montagne_enduit", "chalet", "mas") and F(r, "long") >= 4 and F(r, "haut") >= 2.3 and r["dessus"] == "0" and r["face"] == "rue"]
    o["façades sur rue de 4 m et plus sans aucune ouverture"] = dict(n=len(rue), nues=part(rue, lambda r: F(r, "vraies") + F(r, "petites") + F(r, "porte") + F(r, "garage") == 0))
    m = [b for b in L if b["type"] in ("villa", "pavillon", "contemporain", "ville_ancien", "mas") and int(b["logts"]) > 0]
    o["maisons dont une fenêtre au moins est impossible"] = part(m, lambda b: any(FEN(r) > 0 and etat(r) != "libre" for r in b["murs"]))
    return o


if __name__ == "__main__":
    tous, res = [], {}
    for f in sys.argv[1:]:
        R = list(csv.DictReader(open(f)))
        res[os.path.basename(f)[5:-4]] = bilan(R)
        tous += [dict(r, cleabs=r["bloc"] + r["cleabs"]) for r in R]
    res["ensemble"] = bilan(tous)
    print(json.dumps(res, ensure_ascii=False, indent=1))
