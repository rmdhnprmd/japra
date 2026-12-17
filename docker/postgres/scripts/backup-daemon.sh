#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# JapraERP Backup & Weekly Restore Drill Scheduler Loop (L2-DR-01)
# Runs inside the postgres container or backup sidecar sharing PGDATA & pgBackRest config.
# - Daily backup at 02:00 WIB (19:00 UTC): Full on Sunday, Differential Mon-Sat
# - Weekly automated restore drill on Sunday at 03:00 WIB (20:00 UTC)
# =============================================================================

LAST_BACKUP_DAY=""
LAST_DRILL_WEEK=""

trap 'exit 0' TERM INT

while true; do
  NOW_DAY="$(date -u +%Y-%m-%d)"
  NOW_HOUR="$(date -u +%H)"
  NOW_DOW="$(date -u +%u)"
  NOW_WEEK="$(date -u +%G-W%V)"

  # Daily backup at 19:00 UTC (02:00 WIB)
  if [ "${NOW_HOUR}" = "19" ] && [ "${LAST_BACKUP_DAY}" != "${NOW_DAY}" ]; then
    /usr/local/bin/japra-pg-backup.sh auto
    LAST_BACKUP_DAY="${NOW_DAY}"
  fi

  # Weekly restore verification drill on Sunday (7) at 20:00 UTC (03:00 WIB)
  if [ "${NOW_DOW}" = "7" ] && [ "${NOW_HOUR}" = "20" ] && [ "${LAST_DRILL_WEEK}" != "${NOW_WEEK}" ]; then
    /usr/local/bin/japra-pg-restore-drill.sh
    LAST_DRILL_WEEK="${NOW_WEEK}"
  fi

  sleep 30
done
