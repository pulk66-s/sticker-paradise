#!/usr/bin/env bash
# Runs one part of Sticker Paradise locally (run each in its own terminal):
#
#   scripts/dev.sh infra   # Postgres + MinIO (docker compose)
#   scripts/dev.sh auth    # register/login service      → :3080
#   scripts/dev.sh api     # generated Trust API         → :8080
#   scripts/dev.sh web     # React frontend (Vite)       → :5173
#
# The API and auth service read ./.env (copy .env.example first).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
export CARGO_NET_GIT_FETCH_WITH_CLI=true

case "${1:-}" in
    infra)
        docker compose up -d postgres minio minio-init
        ;;
    auth)
        cargo run --manifest-path services/auth/Cargo.toml
        ;;
    api)
        [ -f backend/out/Cargo.toml ] || scripts/generate.sh
        cargo run --manifest-path backend/out/Cargo.toml --bin api
        ;;
    web)
        cd frontend
        [ -d node_modules ] || npm install
        npm run dev
        ;;
    *)
        sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'
        exit 1
        ;;
esac
