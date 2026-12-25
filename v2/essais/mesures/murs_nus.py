"""Part des façades sur rue à garde-corps, et des murs de 4 m et plus sans aucune ouverture. python v2/essais/mesures/murs_nus.py murs_a.csv,murs_b.csv [murs_a_regles.csv,...] (relevés de facades.py)"""
import csv,sys,collections
F=lambda r,k: float(r[k] or 0)
import glob
for nom,L in (("base",sys.argv[1].split(',')),("regles",sys.argv[2].split(',') if len(sys.argv)>2 else [])):
    for f in L:
        R=list(csv.DictReader(open(f)))
        def aff(t,S):
            S=[r for r in S if int(r['niv'])>1 and F(r,'long')>=3]
            if not S: return
            rue=[r for r in S if r['face']=='rue']
            print(nom,f[-18:],t,'murs rue',len(rue),'avec garde-corps',round(sum(F(r,'pfv_etage')>0 for r in rue)/len(rue),3),'garde-corps par mur rue',round(sum(F(r,'pfv_etage') for r in rue)/len(rue),2))
        aff('village',[r for r in R if r['type']=='ville_ancien'])
        aff('maisons',[r for r in R if r['type'] in('villa','pavillon','contemporain')])
        M=[r for r in R if r['type'] in('ville_ancien','villa','pavillon','contemporain') and F(r,'long')>=4 and F(r,'haut')>=2.3 and r['dessus']=='0']
        C=collections.defaultdict(list)
        for r in M: C[r['face']].append(F(r,'vraies')+F(r,'petites')+F(r,'porte')+F(r,'garage')==0)
        print('  murs de 4 m et plus sans aucune ouverture', {k:(len(v),round(sum(v)/len(v),3)) for k,v in C.items()}, 'tous', round(sum(sum(v) for v in C.values())/len(M),3))
