# =============================================================================
# JapraERP Backend Multi-Stage Dockerfile (L2-OPS-01 & L2-OPS-03)
# FrankenPHP + Laravel Octane + Queue Workers + Reverb + Scheduler
# =============================================================================

FROM dunglas/frankenphp:1-php8.3-bookworm AS php-base

RUN install-php-extensions \
    pdo_pgsql \
    pgsql \
    redis \
    pcntl \
    bcmath \
    intl \
    zip \
    opcache \
    sockets

FROM php-base AS composer-deps

COPY --from=composer:2.8 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/html

COPY backend/composer.json backend/composer.lock ./

RUN composer install \
    --no-dev \
    --no-interaction \
    --prefer-dist \
    --optimize-autoloader \
    --no-scripts

FROM php-base AS runtime

RUN apt-get update && apt-get install -y --no-install-recommends \
    supervisor \
    postgresql-client \
    curl \
    ca-certificates \
    tini \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd -g 10001 japra \
    && useradd -u 10001 -g japra -m -s /bin/sh japra

WORKDIR /var/www/html

COPY docker/backend/php.ini /usr/local/etc/php/conf.d/99-japra-prod.ini
COPY --chown=japra:japra backend/ /var/www/html/
COPY --from=composer-deps --chown=japra:japra /var/www/html/vendor /var/www/html/vendor

# Never bake local dev env files or sqlite artifacts into production images
RUN rm -f /var/www/html/.env /var/www/html/database/database.sqlite \
    && mkdir -p \
        /var/www/html/storage/app/private \
        /var/www/html/storage/app/public \
        /var/www/html/storage/framework/cache/data \
        /var/www/html/storage/framework/sessions \
        /var/www/html/storage/framework/views \
        /var/www/html/storage/logs \
        /var/www/html/bootstrap/cache \
        /var/log/supervisor \
        /var/run/supervisor \
    && chown -R japra:japra \
        /var/www/html/storage \
        /var/www/html/bootstrap/cache \
        /var/log/supervisor \
        /var/run/supervisor \
    && php artisan package:discover --ansi --no-interaction

COPY --chown=japra:japra docker/backend/supervisord.conf /etc/supervisor/supervisord.conf
COPY --chown=japra:japra docker/backend/supervisord-all.conf /etc/supervisor/supervisord-all.conf
COPY --chown=japra:japra docker/backend/supervisor/conf.d/ /etc/supervisor/conf.d/
COPY --chown=japra:japra docker/backend/cron/japra-scheduler /etc/cron.d/japra-scheduler
COPY docker/backend/entrypoint.sh /usr/local/bin/japra-entrypoint.sh
COPY docker/backend/scheduler-loop.sh /usr/local/bin/japra-scheduler-loop.sh

RUN chmod +x /usr/local/bin/japra-entrypoint.sh /usr/local/bin/japra-scheduler-loop.sh \
    && chmod 0644 /etc/cron.d/japra-scheduler

USER japra

EXPOSE 8000 8080

STOPSIGNAL SIGTERM

ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/japra-entrypoint.sh"]
CMD ["api"]
