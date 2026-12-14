#!/bin/bash
# Keep Ollama running as a daemon inside Docker
# This script starts ollama and keeps it alive

OLLAMA_BIN="$HOME/.ollama/bin/ollama"
LOG_FILE="/tmp/ollama_daemon.log"

# Kill any existing ollama
pkill -f "ollama serve" 2>/dev/null
sleep 1

# Start ollama with nohup
echo "[$(date)] Starting Ollama daemon..."
nohup "$OLLAMA_BIN" serve > "$LOG_FILE" 2>&1 &
OLLAMA_PID=$!

# Wait for it to start
sleep 3

# Verify
if curl -s http://127.0.0.1:11434/api/tags > /dev/null 2>&1; then
    echo "[$(date)] Ollama daemon running (PID: $OLLAMA_PID)"
    echo "Log: $LOG_FILE"
else
    echo "[$(date)] Failed to start Ollama"
    cat "$LOG_FILE"
    exit 1
fi

# Keep script alive to prevent zombie
echo "Press Ctrl+C to stop"
wait $OLLAMA_PID
