#!/usr/bin/env bash
set -euo pipefail

# Bootstrap local development environment for Real Estate Management Platform
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [ ! -f ".env" ]; then
  cp .env.example .env
  echo "Created .env from .env.example"
else
  echo ".env already exists, skipping copy."
fi

echo "Installing workspace dependencies..."
pnpm install

echo "Starting Docker services (PostgreSQL & Redis)..."
docker compose up -d

echo "Waiting for PostgreSQL to become healthy..."
until docker compose exec -T postgres pg_isready -U "${DB_USER:-postgres}" -d "${DB_NAME:-real_estate_dev}" >/dev/null 2>&1; do
  sleep 1
done

echo "Building shared packages..."
pnpm build:packages

echo "Running database migrations..."
pnpm db:migrate

echo "Bootstrap complete! Run 'pnpm dev' to start web and api."
