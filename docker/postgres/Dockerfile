# =============================================================================
# JapraERP PostgreSQL 16 + pgBackRest (PITR / AES-256 + S3 Offsite Backup)
# Satisfies L2-DR-01: RPO <= 15 minutes (archive_timeout=300s), RTO <= 1 hour.
# =============================================================================

FROM postgres:16-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
    pgbackrest \
    ca-certificates \
    curl \
    gettext-base \
    && rm -rf /var/lib/apt/lists/*

RUN mkdir -p /etc/pgbackrest /var/log/pgbackrest /var/spool/pgbackrest /usr/local/lib/japra-pgbackrest \
    && chown -R postgres:postgres /etc/pgbackrest /var/log/pgbackrest /var/spool/pgbackrest

COPY docker/postgres/00_init_roles.sh /docker-entrypoint-initdb.d/00_init_roles.sh
COPY docker/postgres/01_init_pitr.sh /docker-entrypoint-initdb.d/01_init_pitr.sh
COPY docker/postgres/pgbackrest.conf.tmpl /etc/pgbackrest/pgbackrest.conf.tmpl
COPY docker/postgres/scripts/render-config.sh /usr/local/lib/japra-pgbackrest/render-config.sh
COPY docker/postgres/scripts/archive-wal.sh /usr/local/bin/japra-archive-wal.sh
COPY docker/postgres/scripts/backup.sh /usr/local/bin/japra-pg-backup.sh
COPY docker/postgres/scripts/pitr-restore.sh /usr/local/bin/japra-pg-restore.sh
COPY docker/postgres/scripts/restore-drill.sh /usr/local/bin/japra-pg-restore-drill.sh
COPY docker/postgres/scripts/backup-daemon.sh /usr/local/bin/japra-pg-backup-daemon.sh

RUN chmod +x \
    /docker-entrypoint-initdb.d/00_init_roles.sh \
    /docker-entrypoint-initdb.d/01_init_pitr.sh \
    /usr/local/lib/japra-pgbackrest/render-config.sh \
    /usr/local/bin/japra-archive-wal.sh \
    /usr/local/bin/japra-pg-backup.sh \
    /usr/local/bin/japra-pg-restore.sh \
    /usr/local/bin/japra-pg-restore-drill.sh \
    /usr/local/bin/japra-pg-backup-daemon.sh
