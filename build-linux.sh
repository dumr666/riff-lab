#!/usr/bin/env bash
# Builds the Linux packages into dist/: .rpm (Fedora), .deb (Debian/Ubuntu) and .AppImage (any distribution).
# The .rpm needs rpm-build (Fedora: sudo dnf install rpm-build libxcrypt-compat).
set -euo pipefail
cd "$(dirname "$0")"
npm ci
npm run linux
ls -lh dist/*.rpm dist/*.deb dist/*.AppImage
