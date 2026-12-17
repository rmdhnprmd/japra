.PHONY: dev-erp dev-pos frontend-build frontend-typecheck frontend-lint frontend-test backend-test backend-pint backend-migrate audit

dev-erp:
	cd frontend && pnpm run dev:erp

dev-pos:
	cd frontend && pnpm run dev:pos

frontend-typecheck:
	cd frontend && pnpm run typecheck

frontend-lint:
	cd frontend && pnpm run lint

frontend-test:
	cd frontend && pnpm run test

frontend-build:
	cd frontend && pnpm run build

backend-migrate:
	cd backend && php artisan migrate --database=pgsql_migrator

backend-pint:
	cd backend && ./vendor/bin/pint --test

backend-test:
	cd backend && ./vendor/bin/pest

audit:
	cd backend && composer audit
	cd frontend && pnpm audit --audit-level=high

