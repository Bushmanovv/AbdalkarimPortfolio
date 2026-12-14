#!/bin/zsh
# Photo-based personalisation of the avatar body (macOS, fully offline).
#
#   scripts/avatar-personalize/run.sh <refs-dir> <body.glb> <work-dir> [out.glb]
#
# <refs-dir>  the reference photos, kept OUTSIDE the repo. Files are expected as
#             "ChatGPT_Image_Dec_14__2026__10_<key>_AM.jpg" (keys 19_23, 19_39,
#             19_32, …); rename new photos to match or edit stage1_photo.py.
# <body.glb>  the full-body base model (the faceless suit body).
# <work-dir>  scratch folder for intermediates (landmarks, masks, textures).
#
# Needs: Xcode command-line tools (swiftc, Apple Vision), Blender ≥ 4.2,
# python3 with numpy, scipy and pillow. Nothing is downloaded.
set -euo pipefail
HERE=${0:A:h}
REFS=${1:A}; BODY=${2:A}; WORK=${3:A}; OUT=${4:-$WORK/personal.glb}
mkdir -p "$WORK"; cp "$HERE"/*.py "$HERE"/*.swift "$WORK"/
cd "$WORK"
swiftc -O landmarks.swift -o landmarks && swiftc -O seg.swift -o seg
./landmarks "$REFS"/ChatGPT_Image_*.jpg > lm.jsonl
for k in 23 26 29 32 39; do ./seg "$REFS/ChatGPT_Image_Dec_14__2026__10_19_${k}_AM.jpg" "mask_$k.png"; done
python3 -I stage1b_warp.py "$REFS"    # runs stage1_photo.py per photo, then the warp
AVATAR_PYTHON=$(command -v python3) blender -b --python personalize.py -- "$BODY" "${OUT:A}" --blend "$WORK/personal.blend"
blender -b --python render_check.py -- "${OUT:A}" "$WORK/check" head
echo "Review $WORK/check_head_*.png for likeness BEFORE copying to public/models/abdalkarim.glb"
