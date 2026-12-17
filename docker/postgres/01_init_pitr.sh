#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# JapraERP PostgreSQL WAL Archiving & PITR Initialization (L2-DR-01)
# Targets RPO <= 15 minutes (archive_timeout = 300s) and RTO <= 1 hour.
# =============================================================================

CONF_FILE="${PGDATA}/postgresql.conf"

if [ ! -f "${CONF_FILE}" ]; then
  echo "ERROR: ${CONF_FILE} not found." >&2
  exit 1
fi

# Append PITR & WAL archiving block idempotently
if ! grep -q "JAPRA_PITR_CONFIG" "${CONF_FILE}"; then
  cat >> "${CONF_FILE}" <<'EOF'

# --- JAPRA_PITR_CONFIG (L2-DR-01) ---
wal_level = replica
archive_mode = on
archive_command = '/usr/local/bin/japra-archive-wal.sh %p'
archive_timeout = 300
max_wal_senders = 4
wal_keep_size = 512MB
checkpoint_timeout = 10min
log_checkpoints = on
EOF
fi
