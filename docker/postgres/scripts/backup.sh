#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# Automated pgBackRest Backup Runner (Full on Sundays / Diff Mon-Sat)
# Usage: japra-pg-backup.sh [full|diff|incr|auto]
# =============================================================================

MODE="${1:-auto}"
STANZA="${PGBACKREST_STANZA:-japra_erp}"
CONF_FILE="${PGBACKREST_CONFIG:-/etc/pgbackrest/pgbackrest.conf}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "${SCRIPT_DIR}/render-config.sh" ]; then
  # shellcheck source=docker/postgres/scripts/render-config.sh
  source "${SCRIPT_DIR}/render-config.sh"
elif [ -f "/usr/local/lib/japra-pgbackrest/render-config.sh" ]; then
  # shellcheck source=/dev/null
  source "/usr/local/lib/japra-pgbackrest/render-config.sh"
fi

render_pgbackrest_config

if [ "${MODE}" = "auto" ]; then
  if [ "$(date +%u)" = "7" ]; then
    BACKUP_TYPE="full"
  else
    BACKUP_TYPE="diff"
  fi
else
  BACKUP_TYPE="${MODE}"
fi

echo "{\"event\":\"pg_backup_start\",\"stanza\":\"${STANZA}\",\"type\":\"${BACKUP_TYPE}\",\"timestamp\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}"

pgbackrest --config="${CONF_FILE}" --stanza="${STANZA}" stanza-create
pgbackrest --config="${CONF_FILE}" --stanza="${STANZA}" check
pgbackrest --config="${CONF_FILE}" --stanza="${STANZA}" --type="${BACKUP_TYPE}" backup
pgbackrest --config="${CONF_FILE}" --stanza="${STANZA}" info --output=json

echo "{\"event\":\"pg_backup_completed\",\"stanza\":\"${STANZA}\",\"type\":\"${BACKUP_TYPE}\",\"timestamp\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}"
