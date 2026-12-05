#!/usr/bin/env bash
set -euo pipefail
host=api.faleyna.com
webroot=/var/www/faleyna-api-acme
site=/etc/nginx/sites-available/faleyna-api
link=/etc/nginx/sites-enabled/faleyna-api
if [[ -e "$site" ]] && ! grep -Fxq '# Managed by Faleyna API deployment' "$site"; then
  echo "A different configuration already owns $site"; exit 1
fi
if [[ -e "$link" && "$(readlink -f "$link")" != "$site" ]]; then exit 1; fi
addresses=$(getent ahostsv4 "$host" | awk '{print $1}' | sort -u)
[[ "$addresses" == "${EXPECTED_IPV4:?set expected public IPv4}" ]] || { echo 'DNS is not pointing to the UAT host'; exit 2; }
install -d -m 0755 "$webroot"
if [[ ! -f "$site" ]]; then
  cat >"$site" <<'NGINX'
# Managed by Faleyna API deployment
server {
    listen 80;
    server_name api.faleyna.com;
    location /.well-known/acme-challenge/ { root /var/www/faleyna-api-acme; }
    location / { return 308 https://api.faleyna.com$request_uri; }
}
NGINX
fi
[[ -L "$link" ]] || ln -s "$site" "$link"
nginx -t && systemctl reload nginx
certbot certonly --webroot -w "$webroot" --non-interactive --keep-until-expiring --cert-name "$host" -d "$host"
if ! grep -Fq 'listen 443 ssl' "$site"; then
  cp "$site" "$site.pre-tls"
  cat >>"$site" <<'NGINX'
server {
    listen 443 ssl;
    server_name api.faleyna.com;
    ssl_certificate /etc/letsencrypt/live/api.faleyna.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.faleyna.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    access_log off;
    location / {
        proxy_pass http://127.0.0.1:15080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $faleyna_connection;
        proxy_read_timeout 120s;
    }
}
map $http_upgrade $faleyna_connection {
    default upgrade;
    '' close;
}
NGINX
  if ! nginx -t; then cp "$site.pre-tls" "$site"; exit 1; fi
  systemctl reload nginx
fi
curl -fsS "https://$host/health/ready"
