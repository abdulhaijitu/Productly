#!/usr/bin/env bash
# BD Pay-এর key বসায়। key স্ক্রিনে দেখা যায় না, shell history-তেও থাকে না।
set -euo pipefail
read -rsp "BD Pay API key পেস্ট করে Enter চাপুন: " KEY
echo
[ -n "$KEY" ] || { echo "কিছু দেওয়া হয়নি"; exit 1; }
TMP="$(umask 077; mktemp)"
grep -v '^BDPAY_API_KEY=' /etc/productly.env > "$TMP" || true
printf 'BDPAY_API_KEY=%s\n' "$KEY" >> "$TMP"
cat "$TMP" > /etc/productly.env
rm -f "$TMP"
systemctl restart productly
echo "key বসানো হয়েছে"
