#!/bin/bash
B=https://files2.makehumancommunity.org/asset_packs
for f in makehuman_system_assets/makehuman_system_assets_cc0 skins01/skins01_cc0 dress01/dress01_cc0 hair01/hair01_cc0 hair02/hair02_ccby hair03/hair03_ccby shirts01/shirts01_cc0 pants01/pants01_cc0 shoes01/shoes01_cc0 shoes03/shoes03_ccby eyebrows01/eyebrows01_cc0 eyelashes01/eyelashes01_cc0; do
( s=$(curl -s -m 12 -r 0-0 -D - -o /dev/null "$B/$f.zip" | tr -d '\r' | awk -F/ 'tolower($0)~/content-range/{print $NF}'); echo "$f ${s:-no-answer}" ) &
done; wait
