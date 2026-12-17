#!/bin/sh
set -eu

STOP_REQUESTED=0
CHILD_PID=""

handle_term() {
    STOP_REQUESTED=1
    echo "[japra-scheduler] SIGTERM/SIGINT received; waiting for active schedule:run before exit..." >&2
    if [ -n "${CHILD_PID}" ] && kill -0 "${CHILD_PID}" 2>/dev/null; then
        wait "${CHILD_PID}" || true
    fi
    exit 0
}

trap handle_term TERM INT

echo "[japra-scheduler] Starting minute-aligned Laravel scheduler loop." >&2

while [ "${STOP_REQUESTED}" -eq 0 ]; do
    SEC="$(date +%S | sed 's/^0*//')"
    [ -n "${SEC}" ] || SEC=0
    SLEEP_FOR=$((60 - SEC))
    if [ "${SLEEP_FOR}" -le 0 ] || [ "${SLEEP_FOR}" -gt 60 ]; then
        SLEEP_FOR=60
    fi

    # Interruptible sleep so SIGTERM exits promptly when idle
    while [ "${SLEEP_FOR}" -gt 0 ] && [ "${STOP_REQUESTED}" -eq 0 ]; do
        sleep 1 &
        SLEEP_PID=$!
        wait "${SLEEP_PID}" || true
        SLEEP_FOR=$((SLEEP_FOR - 1))
    done

    if [ "${STOP_REQUESTED}" -ne 0 ]; then
        break
    fi

    php /var/www/html/artisan schedule:run --no-interaction &
    CHILD_PID=$!
    wait "${CHILD_PID}" || true
    CHILD_PID=""
done
