#!/usr/bin/env bash
# Stellt WebKit für die im Projekt festgelegte Playwright-Version bereit (Cloud-Sitzung, Ubuntu).
# Aufruf aus dem Repo-Ordner nach `npm ci`. Braucht root (apt) – nur im Wegwerf-Container verwenden.
set -euo pipefail
apt-get update -qq
npx playwright install-deps webkit
npx playwright install webkit
node scripts/check-webkit.mjs
