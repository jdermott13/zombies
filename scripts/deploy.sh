#!/usr/bin/env bash
# Builds the game and publishes it to the gh-pages branch, which GitHub Pages serves.
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
rev=$(git rev-parse --short HEAD)
touch dist/.nojekyll
index=$(mktemp -u)
export GIT_INDEX_FILE=$index
git --work-tree=dist add -A -f .
tree=$(git write-tree)
rm -f "$index"
unset GIT_INDEX_FILE
parent=()
if git fetch -q origin gh-pages 2>/dev/null; then parent=(-p FETCH_HEAD); fi
commit=$(git commit-tree "$tree" "${parent[@]}" -m "Publish $rev" -m "${COMMIT_TRAILER:-}")
git push origin "$commit:refs/heads/gh-pages"
