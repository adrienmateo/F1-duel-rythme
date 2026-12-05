#!/bin/bash
# Mise en route des sessions Claude Code dans le cloud (téléphone, web) :
# installe ce qu'il faut pour `python3 build.py` et `python3 test/browser_test.py`.
# Ne fait rien sur un ordinateur personnel. Rapide quand tout est déjà là.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}"

# Playwright pour Python, à la même version que le Chromium déjà installé dans le cloud
pwv="$(node -e "console.log(require('playwright/package.json').version)" 2>/dev/null || echo 1.63.0)"
if [ "$(python3 -I -c 'import importlib.metadata as m; print(m.version("playwright"))' 2>/dev/null || true)" != "$pwv" ]; then
  python3 -m pip install --quiet --disable-pip-version-check --root-user-action=ignore "playwright==$pwv"
fi
# Sans Chromium préinstallé, on le télécharge (cas rare)
if [ ! -d "${PLAYWRIGHT_BROWSERS_PATH:-/opt/pw-browsers}" ]; then
  python3 -m playwright install chromium
fi

# ECharts (graphiques du test), sans toucher à package.json
hashes=node_modules/.session-start.sha256
if ! sha256sum --check --status "$hashes" 2>/dev/null; then
  rm -f "$hashes"
  npm i echarts@5 --no-save --no-audit --no-fund --loglevel=error
  sha256sum .claude/hooks/session-start.sh package.json package-lock.json > "$hashes" || rm -f "$hashes"
fi
