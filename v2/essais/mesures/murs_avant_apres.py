"""Avant et après, en sept compteurs : coupes (contacts) de murs_sur_route.mjs, sur les blocs communs. Usage : python murs_avant_apres.py <dossier de fiches avant> <dossier de fiches après> ..."""
import json,glob,collections,sys
Q=['clôture sur route','clôture sur chemin','ouvrage','portail','talus ou trottoir','bâtiment','bitume (m)','maison lointaine','case']
def tot(d,bs):
    C=collections.Counter(); T=collections.Counter()
    for b in bs:
        f=json.load(open(f'{d}/{b}.json'))
        for t in f['touches']:
            n=t['route'] and t['route']['n']; q=t['quoi']
            k='clôture sur chemin' if q=='clôture' and n==5 else 'clôture sur route' if q=='clôture' else 'maison lointaine' if q.startswith('maison') else 'talus ou trottoir' if q=='muret de bord' else q
            T[k]+=1; C[k]+=bool(t['coupe'])
        C['bitume (m)']+=round(f['stats']['bitume_m']); T['bitume (m)']+=round(f['stats'].get('bitume_brut_m',0))
    return C,T
bs=sorted(set.intersection(*[{f.split('/')[-1][:-5] for f in glob.glob(d+'/*_*.json')} for d in sys.argv[1:]]))
R=[tot(d,bs) for d in sys.argv[1:]]; print(len(bs),'blocs ; coupes (contacts)')
for q in Q: print(f'{q:24s}',*[f'{c[q]:7d} ({t[q]})' for c,t in R])
