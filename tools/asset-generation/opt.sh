#!/bin/bash
# usage: opt.sh "name targetTris texSize"
H="$(cd "$(dirname "$0")" && pwd)"; S="${ASSET_WORK:-$H/work}"; mkdir -p "$S/dl/packs" "$S/tools" "$S/out/props"; set -- $1
python3 -I - "$S/dl/polyhaven/$1/$1.gltf" "$2" > "$S/tools/$1.ratio" <<'P'
import json,sys
d=json.load(open(sys.argv[1])); t=0
for m in d['meshes']:
    for p in m['primitives']:
        a=p.get('indices',p['attributes']['POSITION']); t+=d['accessors'][a]['count']/3
print(min(1,round(int(sys.argv[2])/t,4)))
P
r=$(cat "$S/tools/$1.ratio")
"$S/tools/node_modules/.bin/gltf-transform" optimize "$S/dl/polyhaven/$1/$1.gltf" "$S/out/props/$1.glb" --compress meshopt --texture-compress webp --texture-size $3 --simplify-ratio $r --simplify-error 0.01 >"$S/tools/$1.log" 2>&1 && echo "OK $1 ratio=$r $(( $(stat -f %z "$S/out/props/$1.glb")/1024 ))KB" || { echo "FAILED $1"; tail -3 "$S/tools/$1.log"; }
