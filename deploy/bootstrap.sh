#!/usr/bin/env bash
# One-time setup of the deploy host (148.113.46.233) for Sticker Paradise.
# Every step is idempotent, so it is safe to run again.
#
# From your machine, at the repository root:
#
#   scp -r deploy infra/minio/catalog ubuntu@148.113.46.233:/tmp/sp-bootstrap/
#   ssh -t ubuntu@148.113.46.233 PUBLIC_URL=http://148.113.46.233:8130 bash /tmp/sp-bootstrap/deploy/bootstrap.sh
#
# PUBLIC_URL is the one address the app is served on; upload links, payment
# redirects and the payment webhook are all built from it.
#   - http://<ip or host>:<port>  nginx listens on that port, opened in ufw
#   - https://<domain>            nginx listens on 80 and certbot adds TLS;
#                                 the domain must already resolve to the host
#
# It sets up:
#   - Postgres role + database `sticker_paradise` on the host's cluster
#   - /home/ubuntu/.sticker-paradise.env (only if missing; payment keys are
#     left as placeholders, see the file)
#   - bucket `stickers` on the shared MinIO: public read, starter catalog
#   - the nginx site `sticker-paradise` for $PUBLIC_URL
#   - the release directories used by the GitHub deploy workflow
#
# MinIO credentials default to the root user from ~/.minio.env; set
# MINIO_ACCESS_KEY / MINIO_SECRET_KEY to use a dedicated user instead.
set -euo pipefail

: "${PUBLIC_URL:?set PUBLIC_URL, e.g. PUBLIC_URL=http://148.113.46.233:8130}"
PUBLIC_URL="${PUBLIC_URL%/}"
SCHEME="${PUBLIC_URL%%://*}"
HOSTPORT="${PUBLIC_URL#*://}"
HOST="${HOSTPORT%%:*}"
case "$HOSTPORT" in
    *:*) PORT="${HOSTPORT##*:}" ;;
    *) PORT=80 ;;
esac
case "$SCHEME:$PORT" in
    http:*|https:80) ;;
    *) echo "An https:// PUBLIC_URL cannot carry a port (certbot serves it on 443)." >&2; exit 1 ;;
esac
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
    set -a
    # shellcheck source=/dev/null
    . /home/ubuntu/.minio.env
    set +a
    MINIO_ACCESS_KEY="${MINIO_ROOT_USER:?MINIO_ROOT_USER missing from ~/.minio.env}"
    MINIO_SECRET_KEY="${MINIO_ROOT_PASSWORD:?MINIO_ROOT_PASSWORD missing from ~/.minio.env}"
fi

step "Environment file ($ENV_FILE)"
if [ -f "$ENV_FILE" ]; then
    echo "    exists, left untouched"
else
    sed -e "s|__DB_PASSWORD__|$DB_PASSWORD|g" \
        -e "s|__PUBLIC_URL__|$PUBLIC_URL|g" \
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

step "nginx site for $PUBLIC_URL"
SITE=/etc/nginx/sites-available/sticker-paradise
if [ -f "$SITE" ]; then
    echo "    exists, left untouched (certbot edits it)"
else
    sed -e "s|__SERVER_NAME__|$HOST|g" -e "s|__PORT__|$PORT|g" "$HERE/nginx.conf" | sudo tee "$SITE" >/dev/null
    sudo ln -sf "$SITE" /etc/nginx/sites-enabled/sticker-paradise
fi
sudo nginx -t
sudo systemctl reload nginx
if [ "$SCHEME" = https ]; then
    if sudo test -d "/etc/letsencrypt/live/$HOST"; then
        echo "    certificate already issued"
    else
        sudo certbot --nginx --non-interactive --redirect -d "$HOST"
    fi
elif [ "$PORT" != 80 ]; then
    sudo ufw allow "$PORT/tcp" comment "sticker-paradise"
fi

cat <<EOF

Done. Remaining manual steps:
  1. Register the app with the payment system (writes the keys into
     $ENV_FILE): deploy/connect-payment.sh, see its header.
  2. Run the "Deploy" GitHub workflow (or push to main). It installs the
     systemd units and starts the services.
EOF
