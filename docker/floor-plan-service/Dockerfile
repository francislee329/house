FROM ollama/ollama:0.33.2

WORKDIR /app

# Install Python + dependencies for the API wrapper
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-pip curl && \
    rm -rf /var/lib/apt/lists/*

RUN pip3 install --break-system-packages fastapi uvicorn python-multipart Pillow httpx

# Copy API server
COPY server.py /app/server.py

# Copy entrypoint
COPY start.sh /app/start.sh
RUN chmod +x /app/start.sh

EXPOSE 11434
EXPOSE 8080

ENTRYPOINT ["/app/start.sh"]
