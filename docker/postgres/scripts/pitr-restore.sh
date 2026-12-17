#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# JapraERP Point-in-Time Recovery (PITR) Restore Script (L2-DR-01)
# Usage:
#   TARGET_PGDATA=/var/lib/postgresql/pitr_restore \
#   PITR_TARGET_TIME="2026-12-15 14:30:00+07" \
#   japra-pg-restore.sh
# Leave PITR_TARGET_TIME empty to recover to the latest archived WAL point.
# =============================================================================

STANZA="${PGBACKREST_STANZA:-japra_erp}"
CONF_FILE="${PGBACKREST_CONFIG:-/etc/pgbackrest/pgbackrest.conf}"
TARGET_PGDATA="${TARGET_PGDATA:?TARGET_PGDATA must be specified explicitly (never overwrite live PGDATA blindly)}"
PITR_TARGET_TIME="${PITR_TARGET_TIME:-}"
MAX_RTO_SECONDS="${MAX_RTO_SECONDS:-3600}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "${SCRIPT_DIR}/render-config.sh" ]; then
  # shellcheck source=docker/postgres/scripts/render-config.sh
  source "${SCRIPT_DIR}/render-config.sh"
elif [ -f "/usr/local/lib/japra-pgbackrest/render-config.sh" ]; then
  # shellcheck source=/dev/null
  source "/usr/local/lib/japra-pgbackrest/render-config.sh"
fi

render_pgbackrest_config

START_EPOCH="$(date +%s)"
mkdir -p "${TARGET_PGDATA}"
chmod 700 "${TARGET_PGDATA}"

RESTORE_ARGS=(
  "--config=${CONF_FILE}"
  "--stanza=${STANZA}"
  "--pg1-path=${TARGET_PGDATA}"
  "--delta"
  "--target-action=promote"
)

if [ -n "${PITR_TARGET_TIME}" ]; then
  RESTORE_ARGS+=("--type=time" "--target=${PITR_TARGET_TIME}")
else
  RESTORE_ARGS+=("--type=default")
fi

pgbackrest "${RESTORE_ARGS[@]}" restore

END_EPOCH="$(date +%s)"
ELAPSED="$((END_EPOCH - START_EPOCH))"

echo "{\"event\":\"pg_pitr_restore_completed\",\"stanza\":\"${STANZA}\",\"target_time\":\"${PITR_TARGET_TIME:-latest}\",\"elapsed_seconds\":${ELAPSED},\"max_rto_seconds\":${MAX_RTO_SECONDS}}"

if [ "${ELAPSED}" -gt "${MAX_RTO_SECONDS}" ]; then
  echo "ERROR: PITR restore exceeded RTO threshold (${ELAPSED}s > ${MAX_RTO_SECONDS}s)" >&2
  exit 1
fi
