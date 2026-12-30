#!/bin/zsh
# station.sh ROOM PACKED_DIR REMOTE_IDLE.png REMOTE_LIT.png REMOTE_PRESS.png CLOTH.png
# The files of the Shoot step's station, from what pack.py and develop.py wrote. Needs `cwebp` and `ffmpeg`.
set -e
root=${0:A:h}/../..
out=$root/public/rooms/$1/station
mkdir -p $out
web() { cwebp -quiet -m 6 "$@" }
for shape in desktop portrait landscape; do
  q=90
  if [[ $1 == elevator ]]; then
    q=91; [[ $shape == desktop ]] || q=88
    web -q 80 $2/$shape-light.png -o $out/$shape-light.webp
  else
    web -sharp_yuv -q 77 $2/$shape-light.png -o $out/$shape-light.webp
  fi
  web -sharp_yuv -q $q $2/$shape.png -o $out/$shape.webp
  web -sharp_yuv -q $q $2/$shape-parts.png -o $out/$shape-parts.webp
done
plan=station
[[ $1 != elevator ]] || plan=elevator-station
python3 -I -c 'import json,sys; print(json.dumps({s: json.load(open(f"{sys.argv[1]}/{s}.json")) for s in ("desktop","portrait","landscape")}))' $2 > $root/src/lib/rooms/$plan.json
[[ $1 == elevator ]] || exit 0
sheet=$(mktemp -d)/remote.png
ffmpeg -nostdin -y -v error -i $3 -i $4 -i $5 -filter_complex hstack=3 -frames:v 1 -update 1 $sheet
web -q 88 -alpha_q 90 $sheet -o $out/remote.webp
web -q 74 $6 -o $out/cloth.webp
rm -r ${sheet:h}
ls -la $out
