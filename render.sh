#!/bin/bash
# render.sh <frames-dir> <out-prefix> [scale=1.3333333] [spp=24]    PYTHON needs numpy, scipy, pillow; OIDN_LIB -> libOpenImageDenoise.so.2
set -e; cd "$(dirname "$0")"; F=$1; O=$2; S=${3:-1.3333333}; P=${4:-24}; PY=${PYTHON:-python3}; mkdir -p "$F" "$F/pre"
[ -f assets/meta.txt ] || $PY src/gen_assets.py assets
[ -x build/film ] || ./build.sh
cp build/film "$F/film"
"$F/film" assets "$F" $S $P 0 675 1                    # bars 1-6
"$F/film" assets "$F/pre" .3333333 8 675 900 1 "$F"    # quick pass of bars 7-8, so the barcode knows its own colours
cp "$F"/pre/*.ppm "$F/"
"$F/film" assets "$F" $S $P 675 900 1                  # bars 7-8: the wall is made of the frames above
$PY src/score.py "$F/score.wav"
x264() { ffmpeg -y -v error -framerate 60 -i "$F/%04d.ppm" -i "$F/score.wav" -af volume=-1.2dB -vf "$1,format=yuv420p" -c:v libx264 -preset slow -profile:v high -tune animation -x264-params aq-mode=3 \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv -c:a aac -b:a 320k -movflags +faststart -t 15 "${@:3}" "$2"; }
C=":out_color_matrix=bt709:out_range=tv"
x264 "scale=iw:ih$C" "$O-1440p60.mp4" -crf 14
x264 "scale=1920:1080:flags=lanczos$C" "$O-1080p60.mp4" -crf 15 -maxrate 24M -bufsize 36M
