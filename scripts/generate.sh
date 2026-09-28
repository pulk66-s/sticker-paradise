#!/usr/bin/env bash
# Regenerates the API from backend/sticker_paradise.tr and builds it.
#
#   TRUST_DIR   checkout of the Trust compiler (default: ../trust)
#
# Extra arguments go to the API's `cargo build` (e.g. --release). A
# CARGO_TARGET_DIR outside backend/out/ survives regeneration (CI uses one).
#
# backend/out/ is wiped and rewritten on every run — never edit it; edit
# the .tr file, backend/logic/*.rs or backend/seed/*.sql instead.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TRUST_DIR="${TRUST_DIR:-$ROOT/../trust}"

echo ">>> Building the Trust compiler ($TRUST_DIR)"
if ! build_log="$(cargo build --quiet --manifest-path "$TRUST_DIR/Cargo.toml" --target-dir "$TRUST_DIR/target" --bin trust 2>&1)"; then
    echo "$build_log"
    exit 1
fi

echo ">>> Generating the API from backend/sticker_paradise.tr"
log="$(mktemp)"
# Run from backend/ so the .tr file's relative paths (./logic, ./seed)
# resolve and the output lands in backend/out. The compiler dumps its
# token stream and AST on stdout; only show it if something failed.
if ! (cd "$ROOT/backend" && "$TRUST_DIR/target/debug/trust" sticker_paradise.tr --dev) >"$log" 2>&1; then
    grep "Error occurred" "$log" || tail -20 "$log"
    rm -f "$log"
    exit 1
fi
rm -f "$log"

echo ">>> Building the generated API"
# The BH-World crates (common, auth) are private git dependencies fetched
# over SSH — let cargo use the system git (and your SSH agent).
CARGO_NET_GIT_FETCH_WITH_CLI=true cargo build --manifest-path "$ROOT/backend/out/Cargo.toml" "$@"

echo ">>> Done. Run it with: scripts/dev.sh api"
