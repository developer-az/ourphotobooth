#!/bin/zsh
# web.sh ROOM PANORAMA.png BACKGROUND.png DEPTH.png ROOM.json [YAW PITCH]
# BACKGROUND is the empty room: the site adds the visitor's shadow, so it can follow them.
# Makes the files the site serves. YAW and PITCH, in degrees, are where the 360
# degree view starts; keep them the same as FIRST_LOOK in src/lib/rooms.ts.
set -e
root=${0:A:h}/../..
out=$root/public/rooms/$1
mkdir -p $out $root/src/lib/rooms
web() { cwebp -quiet -m 6 -sharp_yuv "$@" }
web -q 90 $2 -o $out/sphere.webp
web -q 90 -resize 4096 2048 $2 -o $out/sphere-small.webp
web -q 94 -resize 1920 1200 $3 -o $out/backdrop.webp
web -q 86 -resize 960 600 $3 -o $out/wall.webp
cwebp -quiet -lossless -m 6 $4 -o $out/depth.webp
still=$(mktemp -d)/still.png
ffmpeg -v error -i $2 -vf "v360=e:flat:h_fov=78:v_fov=78:yaw=${6:-0}:pitch=${7:-0}:w=1400:h=1400:interp=lanczos" -frames:v 1 -update 1 $still
web -q 82 $still -o $out/still.webp
rm -r ${still:h}
python3 -I -c 'import json,sys; print(json.dumps(json.load(open(sys.argv[1]))))' $5 > $root/src/lib/rooms/$1.json
