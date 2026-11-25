# JapraERP PostgreSQL 16+ Least-Privilege Role Bootstrap

Skrip [`00_bootstrap_roles.sql`](./00_bootstrap_roles.sql) menyiapkan 9 role PostgreSQL terisolasi beserta database `japra_erp` dan `japra_erp_testing` sesuai [`tech-stack/04-backend-database-orm.md`](../../../japra-prd/Research%20Japra%20ERP/tech-stack/04-backend-database-orm.md).

## Langkah Eksekusi Lokal

1. Jalankan skrip bootstrap sebagai superuser PostgreSQL (`postgres`):
   ```bash
   psql -h 127.0.0.1 -p 5432 -U postgres -f backend/database/sql/00_bootstrap_roles.sql
   ```
2. Jalankan migrasi pada database pengembangan menggunakan koneksi `pgsql_migrator`:
   ```bash
   cd backend && php artisan migrate --database=pgsql_migrator
   ```
3. Jalankan seluruh suite pengujian Pest (termasuk verifikasi live `FORCE ROW LEVEL SECURITY` 9 role, imutabilitas, UU PDP, dan deferred balance trigger):
   ```bash
   cd backend && ./vendor/bin/pest
   ```

