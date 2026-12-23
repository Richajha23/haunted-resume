#!/bin/bash
f="$1"; r=$(curl -s -o /dev/null -w "%{http_code} %{size_download}" "https://haunted-resume.vercel.app/$f"); s=$(stat -f %z "$f"); if [ "$r" = "200 $s" ]; then echo OK; else echo "BAD $f $r want $s"; fi
