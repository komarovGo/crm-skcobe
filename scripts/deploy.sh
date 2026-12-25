#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ -z "${DEPLOY_HOST:-}" ]]; then
  echo "Укажите сервер: DEPLOY_HOST=root@IP ./scripts/deploy.sh"
  exit 1
fi

npm install
npm run build

rsync -az --delete \
  --exclude '.git/' \
  --exclude 'node_modules/' \
  --exclude 'data/secret.key' \
  --exclude 'data/clients/' \
  --exclude 'data/proposals/' \
  --exclude 'data/favorites/' \
  --exclude 'data/history/' \
  --exclude 'data/throttle.json' \
  --exclude 'data/migrated.json' \
  --exclude 'Архив.zip' \
  --exclude '.DS_Store' \
  --exclude 'deploy.env' \
  "$ROOT/" "$DEPLOY_HOST:/var/www/crm-skcobe/"

ssh "$DEPLOY_HOST" 'mkdir -p /var/www/crm-skcobe/data/clients /var/www/crm-skcobe/data/proposals /var/www/crm-skcobe/data/favorites /var/www/crm-skcobe/data/history && chown -R www-data:www-data /var/www/crm-skcobe/data && chmod -R ug+rwX /var/www/crm-skcobe/data'

echo "Готово. Откройте http://IP_СЕРВЕРА"
