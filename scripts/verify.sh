#!/usr/bin/env bash
set -euo pipefail

# Run full verification suite across the monorepo
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "1/4 Type checking..."
pnpm typecheck

echo "2/4 Linting..."
pnpm lint

echo "3/4 Running tests..."
pnpm test

echo "4/4 Building all packages and apps..."
pnpm build

echo "All verification checks passed."
