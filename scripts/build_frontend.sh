#!/usr/bin/env bash
# Build the React app into tethysapp/fimbox_gui/public/frontend/.
# Run by install.yml's `post:` step during `tethys install`, which starts it
# with no particular working directory, so find the repo from this file.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/../reactapp"

npm ci
npm run build
