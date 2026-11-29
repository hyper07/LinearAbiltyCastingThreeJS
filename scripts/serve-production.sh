#!/bin/sh
# Run the production server (server/server.js) on this machine, for players on other machines: the built client
# (dist/, `npm run build`), the deployed game releases (releases/), its own data in data/production (never the
# dev server's data/postgres: one PGlite opener per folder), the map tiles linked from data/geo, settings from .env.
# Listens on every network at PORT (8787). Logs to data/production/server.log; stops with scripts/serve-production.sh stop.
cd "$(dirname "$0")/.." || exit 1
PIDFILE=data/production/server.pid
if [ "$1" = "stop" ]; then
  [ -f "$PIDFILE" ] && kill "$(cat "$PIDFILE")" && rm -f "$PIDFILE" && echo "stopped"
  exit 0
fi
if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  echo "already running (pid $(cat "$PIDFILE"))"
  exit 0
fi
mkdir -p data/production
[ -e data/production/geo ] || ln -s ../geo data/production/geo
DATA_DIR=data/production PORT="${PORT:-8787}" HOST=0.0.0.0 nohup node --env-file-if-exists=.env --max-old-space-size=4096 \
  --disable-warning=ExperimentalWarning server/server.js >> data/production/server.log 2>&1 &
echo $! > "$PIDFILE"
echo "started (pid $!) — http://0.0.0.0:${PORT:-8787}"
