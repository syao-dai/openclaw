#!/usr/bin/env bash
# Build the Open WebUI image with the local build-robustness patch applied.
#
# Source acquisition shallow-clones the openwebui submodule checkout (at its
# pinned HEAD) into a temp dir, applies
# patches/openwebui-build-robustness.patch, and docker-builds the result.
# The submodule working tree stays clean and the superproject gitlink never
# drifts (the openwebui submodule points at upstream open-webui/open-webui,
# read-only; a local-only submodule commit would break `git submodule update`
# on a fresh clone).
#
# Designed to run inside WSL, where the docker daemon lives: the superproject
# worktree's .git file carries a Windows absolute path that Linux git cannot
# resolve, so root falls back to the current directory (run from the repo
# root, or set OPENCLAW_ROOT). The submodule's own .git file is a relative
# path and resolves fine from WSL.
#
# The clone uses a file:// URI with --depth 1: a plain path clone ignores
# --depth and pulls the full ~600MB history, the shallow clone is ~80MB.
#
# If the openwebui submodule is bumped and the patch no longer applies, this
# fails loudly. Regenerate it with:
#   git -C submodules/openwebui diff > patches/openwebui-build-robustness.patch
#
# Usage: scripts/build-openwebui.sh [image_tag] [extra docker build flags]
#        (default image tag: openwebui:main-<pinned-sha>; USE_CUDA=false,
#        BUILD_HASH=<pinned-sha> and BUILD_CHANNEL=main are passed
#        explicitly)
set -euo pipefail

root=${OPENCLAW_ROOT:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}
patch_file="$root/patches/openwebui-build-robustness.patch"
submodule="$root/submodules/openwebui"
pinned=$(git -C "$submodule" rev-parse --short HEAD)
tag=${1:-"openwebui:main-$pinned"}
shift || true

[ -f "$patch_file" ] || { echo "missing patch: $patch_file" >&2; exit 1; }
[ -d "$submodule" ] || { echo "missing submodule checkout: $submodule (git submodule update)" >&2; exit 1; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# file:// URI so --depth 1 is honored (local path clones ignore --depth).
if [[ "$submodule" == /* ]]; then
    src_uri="file://$submodule"
else
    src_uri="file:///$submodule"
fi
git clone --depth 1 --quiet "$src_uri" "$tmp/src"

if ! (cd "$tmp/src" && git apply --check "$patch_file"); then
    echo "patch does not apply to openwebui $pinned; fix or regenerate $patch_file" >&2
    exit 1
fi
(cd "$tmp/src" && git apply "$patch_file")

echo "building $tag from openwebui $pinned + $(basename "$patch_file") (USE_CUDA=false)"
docker build -t "$tag" \
    --build-arg USE_CUDA=false \
    --build-arg BUILD_HASH="$pinned" \
    --build-arg BUILD_CHANNEL=main \
    "$@" "$tmp/src"
