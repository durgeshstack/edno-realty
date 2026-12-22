#!/usr/bin/env bash
set -Eeuo pipefail

export NVM_DIR="$HOME/.nvm"
set +u
source "$NVM_DIR/nvm.sh"
nvm use 26.15.1
set -u

export PATH="$HOME/.local/share/pnpm:$(dirname "$(command -v node)"):$PATH"
if ! command -v pnpm >/dev/null 2>&1; then
  corepack enable
  corepack prepare pnpm@10.26.0 --activate
fi

node -v
pnpm -v

APP_DIR="/var/www/edno-realty"
BRANCH="main"

echo "Starting Edno Realty deployment..."

cd "$APP_DIR"

echo "Fetching latest code..."
git fetch origin "$BRANCH"
git reset --hard "origin/$BRANCH"

echo "Installing dependencies..."
pnpm install --frozen-lockfile

echo "Building API..."
pnpm --filter '@real-estate/api...' run build

echo "Building frontend..."
export NEXT_PUBLIC_API_URL="https://api.ednorealty.com/api/v1"

echo "Using API URL: $NEXT_PUBLIC_API_URL"

rm -rf apps/web/.next
pnpm --filter '@real-estate/web...' run build

echo "Running production database migrations..."
NODE_ENV=production pnpm db:migrate

echo "Restarting PM2 applications..."
pm2 restart edno-api --update-env
pm2 restart edno-web --update-env
pm2 restart edno-worker --update-env

pm2 save

echo "Deployment completed successfully."
