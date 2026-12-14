"""
Vision Service — FastAPI wrapper around Ollama LLaVA for floor plan analysis.

Usage:
  docker build -t vision-service .
  docker run -d --name vision -p 11434:11434 vision-service
  docker run -d --name vision-api -p 8100:8100 --link vision vision-api
"""

import base64
import os
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import httpx

app = FastAPI(title="Vision Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://vision:11434")


class AnalyzeRequest(BaseModel):
    image_base64: str
    prompt: str


class AnalyzeResponse(BaseModel):
    result: str
    model: str


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/analyze", response_model=AnalyzeResponse)
async def analyze_image(req: AnalyzeRequest):
    """Send image + prompt to LLaVA and return analysis."""
    payload = {
        "model": "llava:7b",
        "prompt": req.prompt,
        "images": [req.image_base64],
        "stream": False,
        "options": {
            "temperature": 0.1,
            "num_predict": 2048,
        }
    }

    try:
        async with httpx.AsyncClient(timeout=120) as client:
            resp = await client.post(f"{OLLAMA_URL}/api/generate", json=payload)
            resp.raise_for_status()
            data = resp.json()
            return AnalyzeResponse(result=data["response"], model="llava:7b")
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=502, detail=f"Ollama error: {e.response.text}")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Connection error: {str(e)}")


@app.post("/analyze-file", response_model=AnalyzeResponse)
async def analyze_file(file: UploadFile = File(...), prompt: str = "Analyze this floor plan"):
    """Upload an image file and analyze it."""
    contents = await file.read()
    image_b64 = base64.b64encode(contents).decode("utf-8")

    req = AnalyzeRequest(image_base64=image_b64, prompt=prompt)
    return await analyze_image(req)
