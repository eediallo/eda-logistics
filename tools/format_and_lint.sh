#!/usr/bin/env bash
set -euo pipefail

if [[ $# -gt 0 ]]; then
  echo "usage: ${0}" >&2
  echo "Runs configured format and lint scripts, then type-checks and builds the project." >&2
  exit 2
fi

repo_root=$(git rev-parse --show-toplevel)
cd "${repo_root}"

has_npm_script() {
  npm run | grep -Eq "^[[:space:]]+$1[[:space:]]*$"
}

if has_npm_script format; then
  echo "Running formatter..."
  npm run format
else
  echo "Skipping formatting: no npm format script is configured."
fi

if has_npm_script lint; then
  echo "Running linter..."
  npm run lint
else
  echo "Skipping lint: no npm lint script is configured."
fi

echo "Type-checking and building the project..."
npm run build
