#!/usr/bin/env bash
set -euo pipefail

# One-click deploy script for China 70-City Housing Price & Macro Map (GitHub Pages)
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> 1/4 Verifying JS syntax and static bundle..."
node --check public/app.js
node --check server.js
for f in public/index.html public/styles.css public/vendor/echarts.min.js public/data/china-provinces.json public/data/cities-70.json; do
  if [ ! -f "$f" ]; then
    echo "ERROR: Missing required file $f" >&2
    exit 1
  fi
done

echo "==> 2/4 Checking git changes..."
if ! git diff --quiet || ! git diff --cached --quiet || [ -n "$(git ls-files --others --exclude-standard)" ]; then
  MSG="${1:-chore: update data and deploy to GitHub Pages ($(date +%Y-%m-%d))}"
  git add -A
  git commit -m "$MSG"
else
  echo "    Working tree clean."
fi

echo "==> 3/4 Pushing main branch to GitHub..."
git push -u origin main

echo "==> 4/4 Triggering / checking GitHub Pages deployment..."
if command -v gh >/dev/null 2>&1; then
  REPO="$(gh repo view --json nameWithOwner --jq .nameWithOwner 2>/dev/null || true)"
  if [ -n "$REPO" ]; then
    OWNER="${REPO%%/*}"
    NAME="${REPO##*/}"
    echo "    Deployment triggered via GitHub Actions: https://github.com/${REPO}/actions"
    echo "    Live GitHub Pages URL: https://${OWNER}.github.io/${NAME}/"
    exit 0
  fi
fi

echo "Done! Check your repository's Actions tab for the GitHub Pages URL."
