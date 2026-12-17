#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# JapraERP Weekly Automated Restore Verification Drill (L2-DR-01)
# Restores latest pgBackRest backup + WAL into an isolated sandbox PostgreSQL
# instance, verifies 9-role least-privilege accounts, FORCE RLS, and core tables,
# enforces RTO <= 3600s, and tears down the sandbox cleanly.
# =============================================================================

STANZA="${PGBACKREST_STANZA:-japra_erp}"
APP_DB="${DB_DATABASE:-japra_erp}"
DRILL_PORT="${DRILL_PG_PORT:-55432}"
DRILL_ROOT="${DRILL_WORK_DIR:-/tmp/japra-restore-drill-$$}"
DRILL_PGDATA="${DRILL_ROOT}/pgdata"
DRILL_LOG="${DRILL_ROOT}/postgres.log"
CONF_FILE="${PGBACKREST_CONFIG:-/etc/pgbackrest/pgbackrest.conf}"
MAX_RTO_SECONDS="${MAX_RTO_SECONDS:-3600}"
PITR_TARGET_TIME="${PITR_TARGET_TIME:-}"

PG_BIN_DIR="${PG_BIN_DIR:-$(dirname "$(command -v pg_ctl || find /usr/lib/postgresql -name pg_ctl -type f | head -n 1)")}"
if [ -z "${PG_BIN_DIR}" ] || [ ! -x "${PG_BIN_DIR}/pg_ctl" ]; then
  echo "ERROR: PostgreSQL server binaries (pg_ctl) not found." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "${SCRIPT_DIR}/render-config.sh" ]; then
  # shellcheck source=docker/postgres/scripts/render-config.sh
  source "${SCRIPT_DIR}/render-config.sh"
elif [ -f "/usr/local/lib/japra-pgbackrest/render-config.sh" ]; then
  # shellcheck source=/dev/null
  source "/usr/local/lib/japra-pgbackrest/render-config.sh"
fi

cleanup() {
  if [ -d "${DRILL_PGDATA}" ] && [ -f "${DRILL_PGDATA}/postmaster.pid" ]; then
    "${PG_BIN_DIR}/pg_ctl" -D "${DRILL_PGDATA}" -m fast stop >/dev/null 2>&1 || true
  fi
  rm -rf "${DRILL_ROOT}"
}
trap cleanup EXIT INT TERM

render_pgbackrest_config

START_EPOCH="$(date +%s)"
mkdir -p "${DRILL_PGDATA}"
chmod 700 "${DRILL_PGDATA}"

echo "{\"event\":\"restore_drill_start\",\"stanza\":\"${STANZA}\",\"timestamp\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}"

RESTORE_ARGS=(
  "--config=${CONF_FILE}"
  "--stanza=${STANZA}"
  "--pg1-path=${DRILL_PGDATA}"
  "--target-action=promote"
)

if [ -n "${PITR_TARGET_TIME}" ]; then
  RESTORE_ARGS+=("--type=time" "--target=${PITR_TARGET_TIME}")
else
  RESTORE_ARGS+=("--type=default")
fi

pgbackrest "${RESTORE_ARGS[@]}" restore

# Isolate sandbox instance strictly to localhost on dedicated drill port and disable archive_mode
cat >> "${DRILL_PGDATA}/postgresql.conf" <<EOF
listen_addresses = '127.0.0.1'
port = ${DRILL_PORT}
archive_mode = off
ssl = off
unix_socket_directories = '${DRILL_ROOT}'
EOF

"${PG_BIN_DIR}/pg_ctl" -D "${DRILL_PGDATA}" -l "${DRILL_LOG}" -o "-k ${DRILL_ROOT}" -w start

# Wait for recovery promotion to complete so database accepts read-only verification queries
for _ in $(seq 1 60); do
  IN_RECOVERY="$(psql -h "${DRILL_ROOT}" -p "${DRILL_PORT}" -U "${POSTGRES_USER:-postgres}" -d postgres -tAc "SELECT pg_is_in_recovery();" 2>/dev/null || echo "t")"
  if [ "${IN_RECOVERY}" = "f" ]; then
    break
  fi
  sleep 1
done

IN_RECOVERY="$(psql -h "${DRILL_ROOT}" -p "${DRILL_PORT}" -U "${POSTGRES_USER:-postgres}" -d postgres -tAc "SELECT pg_is_in_recovery();")"
if [ "${IN_RECOVERY}" != "f" ]; then
  echo "ERROR: Sandbox PostgreSQL did not finish recovery promotion within timeout." >&2
  exit 1
fi

# 1. Verify all 9 least-privilege PostgreSQL roles
MISSING_ROLES="$(psql -h "${DRILL_ROOT}" -p "${DRILL_PORT}" -U "${POSTGRES_USER:-postgres}" -d "${APP_DB}" -tAc "
  WITH expected(rolname) AS (
    VALUES
      ('japra_owner'),
      ('app_migrator'),
      ('app_runtime'),
      ('app_audit_writer'),
      ('app_compliance_worker'),
      ('app_auth_lookup'),
      ('app_platform_auth'),
      ('app_platform_cms'),
      ('app_super_admin')
  )
  SELECT string_agg(e.rolname, ',')
  FROM expected e
  LEFT JOIN pg_roles r ON r.rolname = e.rolname
  WHERE r.rolname IS NULL;
")"

if [ -n "${MISSING_ROLES}" ]; then
  echo "ERROR: Restored database missing required 9-role accounts: ${MISSING_ROLES}" >&2
  exit 1
fi

# 2. Verify critical ERP tables exist and are readable
if [ "${SKIP_MIGRATION_TABLE_CHECK:-false}" != "true" ]; then
  MISSING_TABLES="$(psql -h "${DRILL_ROOT}" -p "${DRILL_PORT}" -U "${POSTGRES_USER:-postgres}" -d "${APP_DB}" -tAc "
    WITH expected(tbl) AS (
      VALUES
        ('tenants'),
        ('users'),
        ('branches'),
        ('journal_entries'),
        ('journal_entry_lines'),
        ('pos_orders'),
        ('activity_logs'),
        ('approval_items'),
        ('migrations')
    )
    SELECT string_agg(e.tbl, ',')
    FROM expected e
    LEFT JOIN information_schema.tables t
      ON t.table_schema = 'public' AND t.table_name = e.tbl
    WHERE t.table_name IS NULL;
  ")"

  if [ -n "${MISSING_TABLES}" ]; then
    echo "ERROR: Restored database missing critical tables: ${MISSING_TABLES}" >&2
    exit 1
  fi

  # 3. Verify FORCE ROW LEVEL SECURITY on core tenant-scoped tables
  UNPROTECTED_RLS="$(psql -h "${DRILL_ROOT}" -p "${DRILL_PORT}" -U "${POSTGRES_USER:-postgres}" -d "${APP_DB}" -tAc "
    SELECT string_agg(c.relname, ',')
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname IN ('users', 'journal_entries', 'journal_entry_lines', 'pos_orders', 'approval_items')
      AND NOT (c.relrowsecurity AND c.relforcerowsecurity);
  ")"

  if [ -n "${UNPROTECTED_RLS}" ]; then
    echo "ERROR: FORCE ROW LEVEL SECURITY missing on restored tables: ${UNPROTECTED_RLS}" >&2
    exit 1
  fi
fi

END_EPOCH="$(date +%s)"
ELAPSED="$((END_EPOCH - START_EPOCH))"

echo "{\"event\":\"restore_drill_passed\",\"stanza\":\"${STANZA}\",\"database\":\"${APP_DB}\",\"elapsed_seconds\":${ELAPSED},\"max_rto_seconds\":${MAX_RTO_SECONDS},\"roles_verified\":9,\"timestamp\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}"

if [ "${ELAPSED}" -gt "${MAX_RTO_SECONDS}" ]; then
  echo "ERROR: Restore drill exceeded RTO SLA (${ELAPSED}s > ${MAX_RTO_SECONDS}s)" >&2
  exit 1
fi
