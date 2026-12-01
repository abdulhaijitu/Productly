#!/usr/bin/env bash
# HestiaCP VPS-এ Productly বসায় বা আপডেট করে। root হিসেবে চালাতে হয়: bash install.sh
# বারবার চালানো নিরাপদ: ডাটাবেস আর /etc/productly.env থাকলে সেগুলোতে হাত দেয় না।
set -euo pipefail

DOMAIN="${DOMAIN:-productlybd.com}"
PORT="${PORT:-3020}"
SRC="$(cd "$(dirname "$0")/.." && pwd)"
BASE=/opt/productly
DATA=/var/lib/productly
ENVFILE=/etc/productly.env
HESTIA=/usr/local/hestia

[ "$(id -u)" = 0 ] || { echo "root হিসেবে চালান"; exit 1; }
[ -x "$HESTIA/bin/v-list-users" ] || { echo "HestiaCP পাওয়া যায়নি"; exit 1; }
HUSER="$("$HESTIA/bin/v-search-domain-owner" "$DOMAIN" web)"
[ -n "$HUSER" ] || { echo "$DOMAIN Hestia-তে নেই"; exit 1; }
if ! systemctl is-active --quiet productly && ss -ltnH "sport = :$PORT" | grep -q .; then
  echo "port $PORT অন্য কেউ ব্যবহার করছে"; exit 1
fi

# ---------- Node.js (শুধু এই অ্যাপের জন্য, সিস্টেমের কিছু বদলায় না) ----------
if [ ! -x "$BASE/node/bin/node" ]; then
  case "$(uname -m)" in x86_64) ARCH=x64 ;; aarch64) ARCH=arm64 ;; *) echo "অজানা CPU"; exit 1 ;; esac
  URL=https://nodejs.org/dist/latest-v24.x
  TMP="$(mktemp -d)"
  curl -fsSL "$URL/SHASUMS256.txt" -o "$TMP/SHASUMS256.txt"
  FILE="$(grep -o "node-v[0-9.]*-linux-$ARCH.tar.gz" "$TMP/SHASUMS256.txt" | head -1)"
  curl -fsSL "$URL/$FILE" -o "$TMP/$FILE"
  (cd "$TMP" && grep " $FILE\$" SHASUMS256.txt | sha256sum -c -)
  mkdir -p "$BASE/node"
  tar -xzf "$TMP/$FILE" -C "$BASE/node" --strip-components=1
  rm -rf "$TMP"
fi

# ---------- অ্যাপ ----------
id productly >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin productly
mkdir -p "$BASE" "$DATA"
rm -rf "$BASE/app.new"
mkdir -p "$BASE/app.new"
cp -r "$SRC/build" "$SRC/dist" "$SRC/migrations" "$BASE/app.new/"
chmod -R a+rX "$BASE/app.new" "$BASE/node"
chmod 755 "$BASE"
rm -rf "$BASE/app.old"
[ -d "$BASE/app" ] && mv "$BASE/app" "$BASE/app.old"
mv "$BASE/app.new" "$BASE/app"

if [ -f "$SRC/d1.sql" ]; then
  "$BASE/node/bin/node" "$SRC/deploy/import.mjs" "$SRC/d1.sql" "$DATA/productly.sqlite"
fi
chown -R productly:productly "$DATA"
chmod 700 "$DATA"

if [ ! -f "$ENVFILE" ]; then
  (umask 077; cat > "$ENVFILE" <<EOF
SITE_URL=https://$DOMAIN
BDPAY_BASE_URL=https://payment.bdpayment.online
BDPAY_API_KEY=
RESEND_API_KEY=
EMAIL_FROM=
EOF
  )
fi

cat > /etc/systemd/system/productly.service <<EOF
[Unit]
Description=Productly shop
After=network-online.target
Wants=network-online.target

[Service]
User=productly
Group=productly
EnvironmentFile=$ENVFILE
Environment=APP_ROOT=$BASE/app DATA_DIR=$DATA HOST=127.0.0.1 PORT=$PORT NODE_ENV=production
ExecStart=$BASE/node/bin/node $BASE/app/build/server.mjs
WorkingDirectory=$BASE/app
Restart=always
RestartSec=3
UMask=0077
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$DATA

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --quiet productly
systemctl restart productly

# ---------- nginx (Hestia template) ----------
. "$HESTIA/conf/hestia.conf"
if [ "${PROXY_SYSTEM:-}" = nginx ]; then
  DIR="$HESTIA/data/templates/web/nginx"; P='%proxy_port%'; S='%proxy_ssl_port%'; CMD=v-change-web-domain-proxy-tpl
elif [ "${WEB_SYSTEM:-}" = nginx ]; then
  DIR="$HESTIA/data/templates/web/nginx/php-fpm"; P='%web_port%'; S='%web_ssl_port%'; CMD=v-change-web-domain-tpl
else
  echo "nginx পাওয়া যায়নি"; exit 1
fi

template() { # $1 = ফাইল, $2 = listen লাইন, $3 = বাড়তি লাইন
  cat > "$1" <<EOF
server {
	listen      $2;
	server_name %domain_idn% %alias_idn%;
	error_log   /var/log/%web_system%/domains/%domain%.error.log error;
$3
	location ~ /\.(?!well-known\/) {
		deny all;
		return 404;
	}

	location / {
		proxy_pass         http://127.0.0.1:$PORT;
		proxy_http_version 1.1;
		proxy_set_header   Host              \$host;
		proxy_set_header   X-Real-IP         \$remote_addr;
		proxy_set_header   X-Forwarded-For   \$proxy_add_x_forwarded_for;
		proxy_set_header   X-Forwarded-Proto \$scheme;
		client_max_body_size 2m;
	}

	include %home%/%user%/conf/web/%domain%/$4;
}
EOF
}
template "$DIR/productly.tpl" "%ip%:$P" \
  '	include %home%/%user%/conf/web/%domain%/nginx.forcessl.conf*;' 'nginx.conf_*'
template "$DIR/productly.stpl" "%ip%:$S ssl" \
  '	ssl_certificate     %ssl_pem%;
	ssl_certificate_key %ssl_key%;
	include %home%/%user%/conf/web/%domain%/nginx.hsts.conf*;' 'nginx.ssl.conf_*'

"$HESTIA/bin/$CMD" "$HUSER" "$DOMAIN" productly
nginx -t

for _ in $(seq 1 30); do curl -fs -o /dev/null "http://127.0.0.1:$PORT/api/site" && break; sleep 0.5; done
curl -fs "http://127.0.0.1:$PORT/api/products" >/dev/null || { journalctl -u productly -n 30 --no-pager; exit 1; }
echo
echo "OK: Productly চলছে (port $PORT, Hestia user $HUSER)"
