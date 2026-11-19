#!/usr/bin/env bash
# Render the mockup HTML files in this folder to PNGs in docs/images/.
# Needs a headless Chrome/Chromium; set CHROME to its path if it isn't on PATH.
# Linux headless Chrome also needs libnss3, libnspr4 and libasound2 (apt). Edit
# build_mockups.py, run it, then this script.
# Usage: docs/mockups/render.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="$here/../images"
chrome="${CHROME:-$(command -v chromium || command -v chromium-browser || command -v google-chrome || true)}"
if [[ -z "$chrome" ]]; then
  echo "No Chrome/Chromium found. Set CHROME=/path/to/chrome and rerun." >&2
  exit 1
fi
mkdir -p "$out"
for f in "$here"/*.html; do
  name="$(basename "$f" .html)"
  "$chrome" --headless --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --window-size=1440,900 --virtual-time-budget=6000 \
    --screenshot="$out/mockup-$name.png" "file://$f" 2>/dev/null
  echo "rendered $out/mockup-$name.png"
done
