#!/usr/bin/env bash
set -euo pipefail

# Shared helper to render /etc/pgbackrest/pgbackrest.conf from environment variables.
# Fails fast in production if required S3 / encryption env vars are missing.

render_pgbackrest_config() {
  local conf_out="${PGBACKREST_CONFIG:-/etc/pgbackrest/pgbackrest.conf}"
  local tmpl="${PGBACKREST_CONF_TMPL:-/etc/pgbackrest/pgbackrest.conf.tmpl}"

  if [ -n "${PGBACKREST_REPO1_LOCAL_PATH:-}" ]; then
    # Local/CI repository mode (no S3 network required for CI restore drills)
    mkdir -p "${PGBACKREST_REPO1_LOCAL_PATH}"
    cat > "${conf_out}" <<EOF
[global]
repo1-path=${PGBACKREST_REPO1_LOCAL_PATH}
repo1-cipher-type=aes-256-cbc
repo1-cipher-pass=${PGBACKREST_CIPHER_PASS:?PGBACKREST_CIPHER_PASS is required}
repo1-retention-full=${PGBACKREST_RETENTION_FULL:-4}
repo1-retention-diff=${PGBACKREST_RETENTION_DIFF:-14}
compress-type=zst
compress-level=3
process-max=${PGBACKREST_PROCESS_MAX:-2}
start-fast=y
stop-auto=y
spool-path=/var/spool/pgbackrest
log-path=/var/log/pgbackrest

[${PGBACKREST_STANZA:-japra_erp}]
pg1-path=${PGDATA:-/var/lib/postgresql/data}
pg1-port=${PGPORT:-5432}
pg1-user=${POSTGRES_USER:-postgres}
EOF
    return 0
  fi

  : "${PGBACKREST_REPO1_S3_BUCKET:?PGBACKREST_REPO1_S3_BUCKET is required}"
  : "${PGBACKREST_REPO1_S3_ENDPOINT:?PGBACKREST_REPO1_S3_ENDPOINT is required}"
  : "${PGBACKREST_REPO1_S3_KEY:?PGBACKREST_REPO1_S3_KEY is required}"
  : "${PGBACKREST_REPO1_S3_KEY_SECRET:?PGBACKREST_REPO1_S3_KEY_SECRET is required}"
  : "${PGBACKREST_CIPHER_PASS:?PGBACKREST_CIPHER_PASS is required}"

  export PGBACKREST_REPO1_S3_REGION="${PGBACKREST_REPO1_S3_REGION:-ap-southeast-3}"
  export PGBACKREST_REPO1_S3_URI_STYLE="${PGBACKREST_REPO1_S3_URI_STYLE:-host}"
  export PGBACKREST_REPO1_PATH="${PGBACKREST_REPO1_PATH:-/pgbackrest/japra_erp}"
  export PGBACKREST_RETENTION_FULL="${PGBACKREST_RETENTION_FULL:-4}"
  export PGBACKREST_RETENTION_DIFF="${PGBACKREST_RETENTION_DIFF:-14}"
  export PGBACKREST_RETENTION_ARCHIVE="${PGBACKREST_RETENTION_ARCHIVE:-4}"
  export PGBACKREST_PROCESS_MAX="${PGBACKREST_PROCESS_MAX:-4}"
  export PGDATA="${PGDATA:-/var/lib/postgresql/data}"
  export PGPORT="${PGPORT:-5432}"
  export POSTGRES_USER="${POSTGRES_USER:-postgres}"

  envsubst < "${tmpl}" > "${conf_out}"

  if [ -n "${PGBACKREST_S3_KMS_KEY_ID:-}" ]; then
    sed -i.bak "/^repo1-s3-bucket=/a\\
repo1-s3-kms-key-id=${PGBACKREST_S3_KMS_KEY_ID}" "${conf_out}"
    rm -f "${conf_out}.bak"
  fi

  chmod 600 "${conf_out}"
}
