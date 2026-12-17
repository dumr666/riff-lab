#!/usr/bin/env bash
# Downloads the tools that the Windows build carries (yt-dlp.exe and ffmpeg.exe) into vendor/win
# and checks them against the checksums their publishers provide. They are too large for git.
set -euo pipefail
cd "$(dirname "$0")/.."
dir=vendor/win
mkdir -p "$dir"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

if [ ! -f "$dir/yt-dlp.exe" ] || [ "${1:-}" = "--update" ]; then
  echo "yt-dlp.exe ..."
  base=https://github.com/yt-dlp/yt-dlp/releases/latest/download
  curl -fL --progress-bar -o "$tmp/yt-dlp.exe" "$base/yt-dlp.exe"
  curl -fsSL -o "$tmp/SUMS" "$base/SHA2-256SUMS"
  (cd "$tmp" && grep ' yt-dlp.exe$' SUMS | sha256sum -c -)
  mv "$tmp/yt-dlp.exe" "$dir/yt-dlp.exe"
fi

if [ ! -f "$dir/ffmpeg.exe" ] || [ "${1:-}" = "--update" ]; then
  echo "ffmpeg.exe (gyan.dev release essentials build, GPL v3) ..."
  base=https://www.gyan.dev/ffmpeg/builds
  curl -fL --progress-bar -o "$tmp/ffmpeg.zip" "$base/ffmpeg-release-essentials.zip"
  want=$(curl -fsSL "$base/ffmpeg-release-essentials.zip.sha256" | tr -d '[:space:]')
  echo "$want  $tmp/ffmpeg.zip" | sha256sum -c -
  unzip -q -j -o "$tmp/ffmpeg.zip" '*/bin/ffmpeg.exe' '*/LICENSE' -d "$tmp/x"
  mv "$tmp/x/ffmpeg.exe" "$dir/ffmpeg.exe"
  mv "$tmp/x/LICENSE" "$dir/ffmpeg-LICENSE.txt"
fi
ls -lh "$dir"
