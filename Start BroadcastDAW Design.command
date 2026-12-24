#!/bin/bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_FILE="$ROOT_DIR/.server.pid"
if [[ ! -f "$PID_FILE" ]] || ! kill -0 "$(cat "$PID_FILE" 2>/dev/null || echo 0)" 2>/dev/null; then
    nohup /usr/bin/python3 "$ROOT_DIR/server.py" --port 5180 >> "$ROOT_DIR/.server.log" 2>&1 &
    sleep 0.35
fi
/usr/bin/open "http://127.0.0.1:5180"
