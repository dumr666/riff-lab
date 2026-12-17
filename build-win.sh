#!/usr/bin/env bash
# Builds the portable Windows exe into dist/. Runs on Linux, no Wine needed.
# It carries yt-dlp.exe and ffmpeg.exe, so nothing has to be installed on Windows.
# (A setup installer, NSIS, would additionally need Wine: add "nsis" to build.win.target.)
set -euo pipefail
cd "$(dirname "$0")"
./scripts/fetch-win-tools.sh
npm ci
npm run win
ls -lh dist/*.exe
