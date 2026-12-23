#!/bin/bash
H="$(cd "$(dirname "$0")" && pwd)"; S="${ASSET_WORK:-$H/work}"; mkdir -p "$S/chars" "$S/out/chars"; cd "$S" || exit 1; w=$1
blender -b -noaudio chars/${w}_raw.blend -P "$H/finish_new.py" -- $w > chars/$w.fin.log 2>&1; grep -E "Error|error|line [0-9]+" chars/$w.fin.log | head -5
blender -b -noaudio chars/$w.blend -P "$H/render.py" -- "$S/chars/$w" front face back > /dev/null 2>&1
