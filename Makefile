.PHONY: dev-erp dev-pos frontend-build frontend-typecheck frontend-lint backend-test backend-migrate

dev-erp:
	cd frontend && pnpm run dev:erp

dev-pos:
	cd frontend && pnpm run dev:pos

frontend-typecheck:
	cd frontend && pnpm run typecheck

frontend-lint:
	cd frontend && pnpm --filter @japra/web-erp run lint

frontend-build:
	cd frontend && pnpm run build

backend-migrate:
	cd backend && php artisan migrate --database=pgsql_migrator

backend-test:
	cd backend && ./vendor/bin/pest

