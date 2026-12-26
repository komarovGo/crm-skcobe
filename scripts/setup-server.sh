#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${DEPLOY_HOST:-}" ]]; then
  echo "Укажите сервер: DEPLOY_HOST=root@IP ./scripts/setup-server.sh"
  exit 1
fi

DOMAIN="${DEPLOY_DOMAIN:-crm.sk-cobe.ru}"

ssh -o StrictHostKeyChecking=accept-new "$DEPLOY_HOST" "DOMAIN='$DOMAIN' bash -s" <<'EOF'
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y nginx php-fpm php-cli php-mbstring php-xml php-gd unzip certbot python3-certbot-nginx
PHP_SOCK=$(ls /run/php/php*-fpm.sock | head -n 1)
mkdir -p /var/www/crm-skcobe
cat >/etc/nginx/sites-available/crm-skcobe <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN};
    root /var/www/crm-skcobe;
    index index.php;
    client_max_body_size 64m;

    location /data/ { deny all; }
    location /private/ { deny all; }
    location ~ ^/api/(config|bootstrap|store|crm)\\.php$ { deny all; }

    location /assets/ {
        try_files /dist\$uri \$uri =404;
    }

    location / {
        try_files \$uri \$uri/ /index.php?\$query_string;
    }

    location ~ \\.php$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:${PHP_SOCK};
    }
}
NGINX
ln -sfn /etc/nginx/sites-available/crm-skcobe /etc/nginx/sites-enabled/crm-skcobe
nginx -t
systemctl enable --now nginx
systemctl enable --now php*-fpm || true
systemctl reload nginx
echo "Сервер готов для ${DOMAIN}. Дальше: DEPLOY_HOST=${DEPLOY_HOST:-root@IP} ./scripts/deploy.sh"
EOF
