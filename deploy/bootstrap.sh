#!/usr/bin/env bash
# One-time setup of the deploy host (148.113.46.233) for Sticker Paradise.
# Every step is idempotent, so it is safe to run again.
#
# From your machine, at the repository root:
#
#   scp -r deploy infra/minio/catalog ubuntu@148.113.46.233:/tmp/sp-bootstrap/
#   ssh -t ubuntu@148.113.46.233 DOMAIN=stickers.example.com bash /tmp/sp-bootstrap/deploy/bootstrap.sh
#
# DOMAIN must already resolve to the host, or certbot fails (run the script
# again once DNS is in place).
#
# It sets up:
#   - Postgres role + database `sticker_paradise` on the host's cluster
#   - /home/ubuntu/.sticker-paradise.env (only if missing; payment keys are
#     left as placeholders, see the file)
#   - bucket `stickers` on the shared MinIO: public read, starter catalog
#   - the nginx site for $DOMAIN, with a Let's Encrypt certificate
#   - the release directories used by the GitHub deploy workflow
#
# MinIO credentials default to the root user from ~/.minio.env; set
# MINIO_ACCESS_KEY / MINIO_SECRET_KEY to use a dedicated user instead.
set -euo pipefail

: "${DOMAIN:?set DOMAIN, e.g. DOMAIN=stickers.example.com}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CATALOG="${CATALOG:-$HERE/../catalog}"
APP_DIR=/home/ubuntu/sticker-paradise
ENV_FILE=/home/ubuntu/.sticker-paradise.env
WEB_DIR=/var/www/sticker-paradise
MINIO_URL=http://127.0.0.1:9000

step() { echo ">>> $*"; }

step "Directories"
mkdir -p "$APP_DIR/releases"
sudo mkdir -p "$WEB_DIR"
sudo chown ubuntu:ubuntu "$WEB_DIR"

step "Postgres role and database"
if [ -f "$ENV_FILE" ]; then
    # Keep the password the env file already uses.
    DB_PASSWORD="$(sed -n 's|^DATABASE_URL=postgres://sticker_paradise:\([^@]*\)@.*|\1|p' "$ENV_FILE")"
else
    DB_PASSWORD="$(openssl rand -hex 24)"
fi
if sudo -u postgres psql -Atc "select 1 from pg_roles where rolname = 'sticker_paradise'" | grep -q 1; then
    sudo -u postgres psql -qc "alter role sticker_paradise with login password '$DB_PASSWORD'"
else
    sudo -u postgres psql -qc "create role sticker_paradise with login password '$DB_PASSWORD'"
fi
if ! sudo -u postgres psql -Atc "select 1 from pg_database where datname = 'sticker_paradise'" | grep -q 1; then
    sudo -u postgres createdb -O sticker_paradise sticker_paradise
fi

step "MinIO credentials"
if [ -z "${MINIO_ACCESS_KEY:-}" ] || [ -z "${MINIO_SECRET_KEY:-}" ]; then
    # shellcheck disable=SC1091
    set -a; . /home/ubuntu/.minio.env; set +a
    MINIO_ACCESS_KEY="${MINIO_ROOT_USER:?MINIO_ROOT_USER missing from ~/.minio.env}"
    MINIO_SECRET_KEY="${MINIO_ROOT_PASSWORD:?MINIO_ROOT_PASSWORD missing from ~/.minio.env}"
fi

step "Environment file ($ENV_FILE)"
if [ -f "$ENV_FILE" ]; then
    echo "    exists, left untouched"
else
    sed -e "s|__DB_PASSWORD__|$DB_PASSWORD|g" \
        -e "s|__DOMAIN__|$DOMAIN|g" \
        -e "s|__MINIO_ACCESS_KEY__|$MINIO_ACCESS_KEY|g" \
        -e "s|__MINIO_SECRET_KEY__|$MINIO_SECRET_KEY|g" \
        -e "s|__JWT_SECRET__|$(openssl rand -hex 32)|g" \
        "$HERE/sticker-paradise.env.example" > "$ENV_FILE"
    chmod 600 "$ENV_FILE"
fi

step "MinIO bucket 's3://stickers'"
s3() { curl -sS --aws-sigv4 "aws:amz:us-east-1:s3" --user "$MINIO_ACCESS_KEY:$MINIO_SECRET_KEY" "$@"; }
code="$(s3 -o /dev/null -w '%{http_code}' -X PUT "$MINIO_URL/stickers")"
case "$code" in
    200) echo "    created" ;;
    409) echo "    already exists" ;;
    *) echo "    bucket creation failed (HTTP $code)"; exit 1 ;;
esac
s3 -f -X PUT "$MINIO_URL/stickers?policy" -H 'Content-Type: application/json' --data-binary @- <<'EOF'
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"AWS":["*"]},"Action":["s3:GetObject"],"Resource":["arn:aws:s3:::stickers/*"]}]}
EOF
for f in "$CATALOG"/*; do
    [ -f "$f" ] || continue
    name="$(basename "$f")"
    case "$name" in
        *.svg) type=image/svg+xml ;; *.png) type=image/png ;;
        *.jpg|*.jpeg) type=image/jpeg ;; *.webp) type=image/webp ;;
        *) type=application/octet-stream ;;
    esac
    s3 -f -o /dev/null -X PUT -H "Content-Type: $type" -T "$f" "$MINIO_URL/stickers/catalog/$name"
    echo "    uploaded catalog/$name"
done

step "nginx site for $DOMAIN"
SITE=/etc/nginx/sites-available/$DOMAIN
if [ -f "$SITE" ]; then
    echo "    exists, left untouched (certbot edits it)"
else
    sed "s|__DOMAIN__|$DOMAIN|g" "$HERE/nginx.conf" | sudo tee "$SITE" >/dev/null
    sudo ln -sf "$SITE" "/etc/nginx/sites-enabled/$DOMAIN"
fi
sudo nginx -t
sudo systemctl reload nginx
if sudo test -d "/etc/letsencrypt/live/$DOMAIN"; then
    echo "    certificate already issued"
else
    sudo certbot --nginx -d "$DOMAIN"
fi

cat <<EOF

Done. Remaining manual steps:
  1. Create the app in the payment admin console with webhook URL
     https://$DOMAIN/api/webhooks/payment, then put PAYMENT_API_KEY and
     PAYMENT_WEBHOOK_SECRET in $ENV_FILE.
  2. Run the "Deploy" GitHub workflow (or push to main). It installs the
     systemd units and starts the services.
EOF
