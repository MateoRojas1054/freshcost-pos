#!/usr/bin/env bash
set -euo pipefail

PORT="${PORT:-10000}"
sed -ri "s/Listen 80/Listen ${PORT}/" /etc/apache2/ports.conf
sed -ri "s/:80/:${PORT}/" /etc/apache2/sites-available/000-default.conf

php artisan config:cache
php artisan route:cache
php artisan migrate --database=pgsql_migrate --force

if [[ "${SEED_ON_BOOT:-false}" == "true" ]]; then
  php artisan db:seed --force
fi

exec apache2-foreground
