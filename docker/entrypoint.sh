#!/bin/bash
set -eu

mkdir -p storage/app storage/tenants storage/logs

./laravel migrate --force

./laravel queue:work &
(while true; do ./laravel schedule:run >/dev/null 2>&1; sleep 60; done) &
./laravel &

# The container is only healthy while the server, queue worker and scheduler all run.
wait -n
exit $?
