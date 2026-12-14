#!/bin/bash
# Start the Telegram ↔ OpenCode bridge
# Usage: ./start_telegram_bridge.sh [--bg]

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BRIDGE_SCRIPT="$SCRIPT_DIR/telegram_bridge.py"
LOG_FILE="$SCRIPT_DIR/../data/telegram_bridge.log"

mkdir -p "$(dirname "$LOG_FILE")"

if [ "$1" = "--bg" ]; then
    echo "Starting Telegram bridge in background..."
    nohup uv run python "$BRIDGE_SCRIPT" >> "$LOG_FILE" 2>&1 &
    echo "PID: $!"
    echo "Log: $LOG_FILE"
    echo "Stop: kill $!"
else
    echo "Starting Telegram bridge (foreground)..."
    uv run python "$BRIDGE_SCRIPT"
fi
