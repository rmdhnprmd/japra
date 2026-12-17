#!/bin/sh
set -eu

ROLE="${1:-${JAPRA_CONTAINER_ROLE:-api}}"

export OCTANE_PORT="${OCTANE_PORT:-8000}"
export OCTANE_WORKERS="${OCTANE_WORKERS:-4}"
export OCTANE_MAX_REQUESTS="${OCTANE_MAX_REQUESTS:-500}"
export REVERB_SERVER_PORT="${REVERB_SERVER_PORT:-8080}"

CHILD_PID=""

forward_signal() {
    SIGNAL_NAME="$1"
    echo "[japra-entrypoint] Received ${SIGNAL_NAME} for role=${ROLE}; initiating graceful shutdown..." >&2
    if [ -n "${CHILD_PID}" ] && kill -0 "${CHILD_PID}" 2>/dev/null; then
        kill -"${SIGNAL_NAME}" "${CHILD_PID}" 2>/dev/null || true
        wait "${CHILD_PID}" || true
    fi
    exit 0
}

trap 'forward_signal TERM' TERM
trap 'forward_signal INT' INT

if [ "${APP_ENV:-production}" = "production" ]; then
    php /var/www/html/artisan config:cache --no-interaction
    php /var/www/html/artisan route:cache --no-interaction
    php /var/www/html/artisan view:cache --no-interaction
fi

case "${ROLE}" in
    api)
        php /var/www/html/artisan octane:start \
            --server=frankenphp \
            --host=0.0.0.0 \
            --port="${OCTANE_PORT}" \
            --workers="${OCTANE_WORKERS}" \
            --max-requests="${OCTANE_MAX_REQUESTS}" &
        CHILD_PID=$!
        wait "${CHILD_PID}"
        ;;
    worker)
        supervisord -n -c /etc/supervisor/supervisord.conf &
        CHILD_PID=$!
        wait "${CHILD_PID}"
        ;;
    reverb)
        php /var/www/html/artisan reverb:start \
            --host=0.0.0.0 \
            --port="${REVERB_SERVER_PORT}" \
            --no-interaction &
        CHILD_PID=$!
        wait "${CHILD_PID}"
        ;;
    scheduler)
        /usr/local/bin/japra-scheduler-loop.sh &
        CHILD_PID=$!
        wait "${CHILD_PID}"
        ;;
    all)
        supervisord -n -c /etc/supervisor/supervisord-all.conf &
        CHILD_PID=$!
        wait "${CHILD_PID}"
        ;;
    *)
        exec "$@"
        ;;
esac
