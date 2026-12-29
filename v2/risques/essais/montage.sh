#!/bin/bash
# Assemble les images de film.mjs : les quatre angles ensemble, puis chacun en entier. Usage : montage.sh <dossier> <risque> [images par seconde]
set -e; d=$1; r=$2; f=${3:-20}; x="-c:v libx264 -crf 21 -pix_fmt yuv420p -r $f -loglevel error -y"
ffmpeg -framerate $f -i $d/${r}_0/%04d.jpg -framerate $f -i $d/${r}_1/%04d.jpg -framerate $f -i $d/${r}_2/%04d.jpg -framerate $f -i $d/${r}_3/%04d.jpg \
  -filter_complex "[0]scale=640:360[a];[1]scale=640:360[b];[2]scale=640:360[c];[3]scale=640:360[e];[a][b][c][e]xstack=inputs=4:layout=0_0|w0_0|0_h0|w0_h0,tpad=stop_mode=clone:stop_duration=1.5[v]" -map "[v]" $x $d/${r}_q.mp4
for i in 0 1 2 3; do ffmpeg -framerate $f -i $d/${r}_$i/%04d.jpg -vf tpad=stop_mode=clone:stop_duration=1 $x $d/${r}_p$i.mp4; done
(cd $d; printf "file '%s'\n" ${r}_q.mp4 ${r}_p{0,1,2,3}.mp4 > ${r}.txt; ffmpeg -f concat -i ${r}.txt -c copy -movflags +faststart -loglevel error -y film_${r}.mp4; rm -rf ${r}_[0-3] ${r}_q.mp4 ${r}_p?.mp4 ${r}.txt)
