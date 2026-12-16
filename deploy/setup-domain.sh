#!/usr/bin/env bash
# Run on the AyNova server as root after DNS points www.novalearnai.ir to this server.
# Installs nginx site config, issues a Let's Encrypt certificate and redirects apex to www.
set -euo pipefail

DOMAIN="www.novalearnai.ir"
APEX="novalearnai.ir"
APP_DIR="/opt/nova"

cd "$APP_DIR"
cp deploy/nginx-novalearnai.conf /etc/nginx/sites-available/novalearnai.conf
ln -sf /etc/nginx/sites-available/novalearnai.conf /etc/nginx/sites-enabled/novalearnai.conf
nginx -t
systemctl reload nginx

certbot --nginx -d "$DOMAIN" -d "$APEX" --redirect --non-interactive --agree-tos --register-unsafely-without-email

# Make sure the app allows the new origin and still points at the right port/data.
if [ -f /etc/systemd/system/nova.service ]; then
  if ! grep -q "novalearnai.ir" /etc/systemd/system/nova.service; then
    sed -i "s#ALLOWED_ORIGINS=\([^\"]*\)#ALLOWED_ORIGINS=\1,https://www.novalearnai.ir,https://novalearnai.ir#" /etc/systemd/system/nova.service || true
    systemctl daemon-reload
  fi
fi
systemctl restart nova

nginx -t && systemctl reload nginx
curl -fsS -m 10 https://www.novalearnai.ir/health
