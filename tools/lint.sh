#!/usr/bin/env bash
set -euo pipefail

if [[ $# -gt 0 ]]; then
  echo "usage: ${0}" >&2
  echo "Checks formatting, ESLint rules, TypeScript types, and the production build." >&2
  exit 2
fi

repo_root=$(git rev-parse --show-toplevel)
cd "${repo_root}"

echo "Checking formatting..."
npm run format:check

echo "Checking lint rules..."
npm run lint -- --max-warnings 0

echo "Checking types and production build..."
npm run build

echo "Lint checks passed."
