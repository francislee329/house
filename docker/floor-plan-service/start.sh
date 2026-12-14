#!/bin/bash
set -e

echo "Starting Ollama server..."
ollama serve &
OLLAMA_PID=$!

# Wait for Ollama to be ready
echo "Waiting for Ollama to start..."
for i in $(seq 1 30); do
    if curl -s http://localhost:11434/api/tags > /dev/null 2>&1; then
        echo "Ollama ready!"
        break
    fi
    sleep 1
done

# Pull LLaVA model if not present
echo "Checking LLaVA model..."
if ! ollama list 2>/dev/null | grep -q llava; then
    echo "Pulling llava:7b (this may take several minutes)..."
    ollama pull llava:7b
fi
echo "LLaVA model ready!"

echo "Starting Floor Plan Analysis API on port 8080..."
python3 /app/server.py &
SERVER_PID=$!

# Handle shutdown
trap "kill $OLLAMA_PID $SERVER_PID 2>/dev/null; exit 0" SIGTERM SIGINT

wait $SERVER_PID
