#!/usr/bin/env bash
# Sets the version everywhere it appears: package.json, package-lock.json, the About box and the README download links.
# Usage: scripts/set-version.sh 1.3.0
set -euo pipefail
cd "$(dirname "$0")/.."
v="${1:?usage: scripts/set-version.sh X.Y.Z}"
[[ "$v" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "not a version: $v"; exit 1; }
old=$(node -p "require('./package.json').version")
node -e "
const fs=require('fs');
for (const f of ['package.json','package-lock.json']) {
  const d=JSON.parse(fs.readFileSync(f,'utf8')); d.version='$v';
  if (d.packages && d.packages['']) d.packages[''].version='$v';
  fs.writeFileSync(f, JSON.stringify(d,null,2)+'\n');
}"
sed -i "s/const VERSION = '[0-9.]*'/const VERSION = '$v'/" js/help.js
sed -i "s/\(Riff-Lab-\|riff-lab-\|riff-lab_\)${old//./\\.}\([-_.]\)/\1$v\2/g; s/Download version ${old//./\\.}/Download version $v/" README.md
echo "$old -> $v"
grep -c "$v" README.md js/help.js package.json
