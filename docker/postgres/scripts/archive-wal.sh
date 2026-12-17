#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# PostgreSQL archive_command wrapper for pgBackRest continuous WAL archiving.
# In local dev (PGBACKREST_ENABLED=false and no S3/local repo), exits 0 safely.
# In production (PGBACKREST_ENABLED=true), fails non-zero if WAL push fails so
# PostgreSQL preserves WAL segments until safely archived to S3.
# =============================================================================

WAL_PATH="${1:?WAL segment path argument is required}"
STANZA="${PGBACKREST_STANZA:-japra_erp}"

if [ "${PGBACKREST_ENABLED:-false}" != "true" ] \
  && [ -z "${PGBACKREST_REPO1_S3_BUCKET:-}" ] \
  && [ -z "${PGBACKREST_REPO1_LOCAL_PATH:-}" ]; then
  exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "${SCRIPT_DIR}/render-config.sh" ]; then
  # shellcheck source=docker/postgres/scripts/render-config.sh
  source "${SCRIPT_DIR}/render-config.sh"
elif [ -f "/usr/local/lib/japra-pgbackrest/render-config.sh" ]; then
  # shellcheck source=/dev/null
  source "/usr/local/lib/japra-pgbackrest/render-config.sh"
fi

CONF_FILE="${PGBACKREST_CONFIG:-/etc/pgbackrest/pgbackrest.conf}"
if [ ! -f "${CONF_FILE}" ] && declare -F render_pgbackrest_config >/dev/null 2>&1; then
  render_pgbackrest_config
fi

exec pgbackrest --config="${CONF_FILE}" --stanza="${STANZA}" archive-push "${WAL_PATH}"
