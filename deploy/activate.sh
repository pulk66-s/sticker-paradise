#!/usr/bin/env bash
# Runs on the deploy host, called by .github/workflows/deploy.yml once a
# release has been uploaded to ~/sticker-paradise/releases/<sha>/:
#
#   bash ~/sticker-paradise/releases/<sha>/deploy/activate.sh <sha>
#
# Points `current` at the release, installs the systemd units, publishes the
# frontend and restarts both services. If the API or auth service does not
# come back healthy, it rolls back to the previous release and fails.
set -euo pipefail

SHA="${1:?usage: activate.sh <release sha>}"
APP_DIR=/home/ubuntu/sticker-paradise
RELEASE="$APP_DIR/releases/$SHA"
WEB_DIR=/var/www/sticker-paradise
KEEP=3
SERVICES=(sticker-paradise-auth sticker-paradise-api)

[ -f /home/ubuntu/.sticker-paradise.env ] || {
    echo "Missing /home/ubuntu/.sticker-paradise.env: run deploy/bootstrap.sh first." >&2
    exit 1
}

previous="$(readlink -f "$APP_DIR/current" 2>/dev/null || true)"

switch_to() {
    ln -sfn "$1" "$APP_DIR/current.tmp"
    mv -T "$APP_DIR/current.tmp" "$APP_DIR/current"
    rsync -a --delete "$1/web/" "$WEB_DIR/"
    sudo systemctl restart "${SERVICES[@]}"
}

healthy() {
    for _ in $(seq 1 30); do
        if curl -fsS -o /dev/null 'http://127.0.0.1:8120/sizes?limit=1&offset=0' &&
           curl -sS -o /dev/null -X POST -H 'Content-Type: application/json' -d '{}' http://127.0.0.1:8121/auth/login; then
            return 0
        fi
        sleep 1
    done
    return 1
}

echo ">>> Installing systemd units"
for svc in "${SERVICES[@]}"; do
    sudo install -m 644 "$RELEASE/deploy/$svc.service" "/etc/systemd/system/$svc.service"
done
sudo systemctl daemon-reload
sudo systemctl enable --quiet "${SERVICES[@]}"

echo ">>> Activating $SHA"
switch_to "$RELEASE"

if ! healthy; then
    echo "!!! $SHA is not healthy. Recent logs:" >&2
    sudo journalctl -u sticker-paradise-api -u sticker-paradise-auth -n 40 --no-pager >&2 || true
    if [ -n "$previous" ] && [ -d "$previous" ] && [ "$previous" != "$RELEASE" ]; then
        echo "!!! Rolling back to $(basename "$previous")" >&2
        switch_to "$previous"
    fi
    exit 1
fi

echo ">>> Pruning old releases (keeping $KEEP)"
current="$(readlink -f "$APP_DIR/current")"
ls -1dt "$APP_DIR"/releases/*/ | sed 's|/$||' | tail -n +$((KEEP + 1)) | while read -r old; do
    [ "$old" = "$current" ] || rm -rf "$old"
done

echo ">>> $SHA is live"
