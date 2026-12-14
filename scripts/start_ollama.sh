#!/bin/bash
# Start Ollama server for floor plan analysis
# Usage: ./start_ollama.sh

OLLAMA_BIN="$HOME/.ollama/bin/ollama"
OLLAMA_HOST="127.0.0.1:11434"

# Check if ollama exists
if [ ! -f "$OLLAMA_BIN" ]; then
    echo "Error: Ollama not found at $OLLAMA_BIN"
    exit 1
fi

# Check if already running
if curl -s "http://$OLLAMA_HOST/api/tags" > /dev/null 2>&1; then
    echo "Ollama already running at http://$OLLAMA_HOST"
    curl -s "http://$OLLAMA_HOST/api/tags" | python3 -m json.tool
    exit 0
fi

# Start ollama serve in background
echo "Starting Ollama server..."
nohup "$OLLAMA_BIN" serve > /tmp/ollama.log 2>&1 &
sleep 3

# Check if started
if curl -s "http://$OLLAMA_HOST/api/tags" > /dev/null 2>&1; then
    echo "Ollama started successfully!"
    curl -s "http://$OLLAMA_HOST/api/tags" | python3 -m json.tool
else
    echo "Failed to start Ollama. Check /tmp/ollama.log"
    exit 1
fi
