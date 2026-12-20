#!/usr/bin/env bash
# Copies the 3D workshop's web build into public/workshop/ for local runs.
#
#   scripts/workshop/sync-assets.sh [path/to/workshop/web/build]
#
# public/workshop/ is git-ignored on purpose. Some of the room's source
# assets carry licences that do not allow public redistribution (see the
# workshop's docs/ATTRIBUTIONS.md and licence decisions L1–L6). The room must
# not be deployed until those are settled; docs/architecture.md
# ("3D Workshop") has the details. The app shows an "assets not installed" state when this folder
# is missing.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="${1:-$ROOT/../KarimLinuxPortfolio-workshop/workshop/web/build}"
DST="$ROOT/public/workshop"
VARIANTS=(desktop-ktx2 desktop mobile-ktx2 mobile)

[ -d "$SRC" ] || { echo "workshop build not found: $SRC" >&2; exit 1; }
mkdir -p "$DST/build" "$DST/vendor/basis" "$DST/vendor/draco"

installed=()
for v in "${VARIANTS[@]}"; do
  if [ -f "$SRC/$v/workshop.glb" ] && [ -f "$SRC/$v/scene.json" ]; then
    rsync -a --delete "$SRC/$v/" "$DST/build/$v/"
    installed+=("$v")
  fi
done

T="$ROOT/node_modules/three/examples/jsm/libs"
cp "$T/basis/basis_transcoder.js" "$T/basis/basis_transcoder.wasm" "$DST/vendor/basis/"
cp "$T/draco/gltf/draco_decoder.js" "$T/draco/gltf/draco_decoder.wasm" "$T/draco/gltf/draco_wasm_wrapper.js" "$DST/vendor/draco/"

{
  printf '{\n  "generated": "%s",\n  "source": "%s",\n  "variants": [' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "workshop/web/build"
  for i in "${!installed[@]}"; do printf '%s"%s"' "$([ "$i" -gt 0 ] && echo ', ')" "${installed[$i]}"; done
  printf ']\n}\n'
} > "$DST/manifest.json"

echo "installed: ${installed[*]}"
du -sh "$DST"
