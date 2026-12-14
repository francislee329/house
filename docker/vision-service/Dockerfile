FROM ollama/ollama:latest

# Pre-download LLaVA model during build
RUN ollama serve & \
    sleep 5 && \
    ollama pull llava:7b && \
    pkill ollama

EXPOSE 11434

CMD ["ollama", "serve"]
