#!/bin/bash
H="$(cd "$(dirname "$0")" && pwd)"; S="${ASSET_WORK:-$H/work}"; mkdir -p "$S/chars" "$S/out/chars"; cd "$S" || exit 1; w=$1; n=$1; [ $w = richa ] && n=richa_base
blender -b -noaudio chars/$w.blend -P "$H/export_face.py" -- $w > chars/$w.exp.log 2>&1; grep -E "Error|line [0-9]+" chars/$w.exp.log | head
tools/node_modules/.bin/gltf-transform optimize chars/${w}_raw.glb out/chars/$n.glb --compress meshopt --texture-compress webp --texture-size 1024 --simplify false --join false --flatten false --palette false > chars/$w.opt.log 2>&1 || tail -3 chars/$w.opt.log
ls -la out/chars/$n.glb | awk '{print $5,$9}'
blender -b -noaudio chars/${w}_rigged.blend -P "$H/face2.py" -- $w > chars/$w.f.log 2>&1; grep -E "Error|line" chars/$w.f.log | head -3
