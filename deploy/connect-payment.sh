#!/usr/bin/env bash
# Registers Sticker Paradise as an app on the payment system running on the
# same host (payment.service), and writes the resulting API key and webhook
# secret into /home/ubuntu/.sticker-paradise.env. Run it on the host, after
# deploy/bootstrap.sh:
#
#   ssh ubuntu@148.113.46.233 PUBLIC_URL=http://148.113.46.233:8130 bash -s < deploy/connect-payment.sh
#
# The secrets are shown once by the payment system and never printed here.
# It refuses to run if the env file already has a real key; rotate it from
# the admin console instead.
set -euo pipefail

: "${PUBLIC_URL:?set PUBLIC_URL, e.g. PUBLIC_URL=http://148.113.46.233:8130}"
ENV_FILE=/home/ubuntu/.sticker-paradise.env
PAYMENT_ENV=/home/ubuntu/.payment.env

[ -f "$ENV_FILE" ] || { echo "Missing $ENV_FILE: run deploy/bootstrap.sh first." >&2; exit 1; }
if ! grep -q '^PAYMENT_API_KEY=psk_replace_me$' "$ENV_FILE"; then
    echo "PAYMENT_API_KEY is already set in $ENV_FILE; nothing to do."
    exit 0
fi

set -a
# shellcheck source=/dev/null
. "$PAYMENT_ENV"
set +a
base="http://127.0.0.1:${PORT:?PORT missing from $PAYMENT_ENV}/api"

login="$(jq -n --arg u "${ADMIN_USERNAME:?}" --arg p "${ADMIN_PASSWORD:?}" '{username: $u, password: $p}')"
token="$(curl -fsS -H 'Content-Type: application/json' -d "$login" "$base/admin/login" | jq -r .token)"

body="$(jq -n --arg url "${PUBLIC_URL%/}/api/webhooks/payment" '{name: "Sticker Paradise", webhook_url: $url}')"
created="$(curl -fsS -H "Authorization: Bearer $token" -H 'Content-Type: application/json' -d "$body" "$base/admin/apps")"

api_key="$(jq -r .api_key <<<"$created")"
webhook_secret="$(jq -r .webhook_secret <<<"$created")"
case "$api_key:$webhook_secret" in
    psk_*:whsec_*) ;;
    *) echo "Unexpected response from the payment system; the env file was not changed." >&2; exit 1 ;;
esac

sed -i -e "s|^PAYMENT_API_KEY=.*|PAYMENT_API_KEY=$api_key|" \
       -e "s|^PAYMENT_WEBHOOK_SECRET=.*|PAYMENT_WEBHOOK_SECRET=$webhook_secret|" "$ENV_FILE"
echo "Created payment app $(jq -r .id <<<"$created") and saved its secrets to $ENV_FILE."
if systemctl is-active --quiet sticker-paradise-api; then
    sudo systemctl restart sticker-paradise-api
    echo "Restarted sticker-paradise-api."
fi
