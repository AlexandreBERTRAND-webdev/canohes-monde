#!/bin/bash
# Sur une machine GitHub : relevé des façades avant (commit AVANT), après, et après sans les diagnostics, puis planches à plat.
# gh workflow run blocs.yml ... -f commande='AVANT=9c4ccd1 bash v2/essais/mesures/facades_tout.sh'
T=${RUNNER_TEMP:-v2/essais/tmp}; S=${S:-$PWD/sortie}; C=$PWD/communs
case " $PAQUET " in *" 343_3086 "*) mkdir -p $S/bati $T/tex; python v2/jeu/outils/textures_batiments.py $T/tex matieres && cp v2/jeu/public/bati/matieres*.webp $S/bati/; cp communs/batiments_reels.npz communs/parcelles_publiques.npz $S/;; esac
PLANCHE=1 bash v2/essais/mesures/facades.sh $C $S/apres $PAQUET
SANS_DPE=1 bash v2/essais/mesures/facades.sh $C $S/sans_dpe $PAQUET
if [ -n "$AVANT" ]; then git worktree add -f $T/avant $AVANT > /dev/null 2>&1; ls $T/avant | head -3
  un() { b=$1; ix=${b%_*}; iy=${b#*_}; (cd $T/avant && python v2/essais/mesures/facades.py $C $T/d_$b $S/avant $ix $iy > $T/a_$b.txt 2>&1 || { echo "$b avant ECHEC"; tail -20 $T/a_$b.txt; }); }
  for b in $PAQUET; do un $b & while [ "$(jobs -rp | wc -l)" -ge 3 ]; do sleep 2; done; done; wait; fi
for d in avant apres sans_dpe; do ls $S/$d/murs_*.csv > /dev/null 2>&1 && python v2/essais/mesures/bilan_facades.py $S/$d/murs_*.csv > $S/$d/bilan_$(echo $PAQUET | cut -d' ' -f1).json; done; ls -R $S | head -60
