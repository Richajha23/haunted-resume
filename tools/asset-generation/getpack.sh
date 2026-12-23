#!/bin/bash
H="$(cd "$(dirname "$0")" && pwd)"; S="${ASSET_WORK:-$H/work}"; mkdir -p "$S/dl/packs" "$S/tools" "$S/out/props"; n=$(basename "$1")
curl -sfL --retry 3 -C - -o "$S/dl/packs/$n.zip" "https://files.makehumancommunity.org/asset_packs/$1.zip" && unzip -tq "$S/dl/packs/$n.zip" >/dev/null && echo "OK $n" || { echo "FAILED $n"; exit 1; }
