"""
Floor Plan Analysis Service — Windows standalone.
Downloads floor plans from 28Hse, analyzes with Ollama + LLaVA.
No frontend needed — pure API service.
"""

import base64
import io
import json
import os
import re
from datetime import datetime

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

app = FastAPI(title="Floor Plan Analysis Service", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")
MODEL = os.getenv("OLLAMA_MODEL", "llava:7b")

ANALYSIS_PROMPT = """This is a Hong Kong apartment floor plan.

Return ONLY a JSON object, no markdown fences:
{"facing": "南", "rooms": ["客廳", "主人房", "睡房", "廚房", "廁所"], "has_balcony": true}"""


def compress_image(image_bytes: bytes, max_size: int = 600, quality: int = 75) -> str:
    img = Image.open(io.BytesIO(image_bytes))
    img.thumbnail((max_size, max_size), Image.LANCZOS)
    if img.mode == "RGBA":
        img = img.convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality)
    return base64.b64encode(buf.getvalue()).decode()


def parse_analysis(raw: str) -> dict:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1]
        if raw.endswith("```"):
            raw = raw[:-3]
        raw = raw.strip()

    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        match = re.search(r'\{[^{}]*\}', raw)
        if match:
            data = json.loads(match.group())
        else:
            raise ValueError(f"Cannot parse response: {raw}")

    facing = data.get("facing", "")
    rooms = data.get("rooms", [])
    has_balcony = data.get("has_balcony", False)

    return {
        "compass_direction": facing,
        "rooms": rooms,
        "has_balcony": has_balcony,
        "overall_orientation": facing,
        "compass_found": bool(facing),
    }


def call_ollama(image_b64: str) -> dict:
    """Call Ollama with image, return parsed result."""
    try:
        resp = httpx.post(
            f"{OLLAMA_URL}/api/generate",
            json={
                "model": MODEL,
                "prompt": ANALYSIS_PROMPT,
                "images": [image_b64],
                "stream": False,
                "options": {"temperature": 0.1, "num_predict": 200},
            },
            timeout=120,
        )
        resp.raise_for_status()
        raw_response = resp.json().get("response", "")
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="Ollama timed out (model may be loading)")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Ollama error: {e}")

    try:
        parsed = parse_analysis(raw_response)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=f"Cannot parse AI response: {e}")

    return {"analysis": parsed, "raw_response": raw_response}


def extract_floor_plan_urls(html: str) -> list[str]:
    """Extract floor plan image URLs from 28Hse HTML."""
    pattern = r'https://i1\.28hse\.com/estate_data/[^"]*FLOOR[^"]*_large\.jpg'
    urls = re.findall(pattern, html)
    return list(dict.fromkeys(urls))


def extract_block_flat_from_url(url: str) -> dict:
    """Try to extract block/flat info from 28Hse floor plan URL."""
    # URL pattern: .../22114_6_C_large.jpg → block 6, flat C
    match = re.search(r'/(\d+)_(\d+)_([A-Z])_large\.jpg', url)
    if match:
        return {"estate_28hse_id": match.group(1), "block": match.group(2), "flat": match.group(3)}

    match = re.search(r'/(\d+)_(\w+)_large\.jpg', url)
    if match:
        return {"estate_28hse_id": match.group(1), "block": match.group(2), "flat": "?"}

    return {"estate_28hse_id": "", "block": "?", "flat": "?"}


# ─── Endpoints ────────────────────────────────────────────

@app.get("/health")
def health():
    try:
        resp = httpx.get(f"{OLLAMA_URL}/api/tags", timeout=5)
        models = resp.json().get("models", [])
        llava_ready = any(m.get("name", "").startswith("llava") for m in models)
        return {"status": "ok", "ollama": "connected", "llava_ready": llava_ready}
    except Exception as e:
        return {"status": "error", "ollama": str(e), "llava_ready": False}


@app.post("/analyze")
async def analyze_upload(file: bytes = None):
    """Analyze a floor plan image (upload)."""
    if not file:
        raise HTTPException(status_code=400, detail="No file uploaded")
    if len(file) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image too large (max 10MB)")

    try:
        image_b64 = compress_image(file)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image: {e}")

    result = call_ollama(image_b64)
    return {"success": True, **result, "model": MODEL, "analyzed_at": datetime.now().isoformat()}


@app.post("/analyze-url")
async def analyze_url(image_url: str):
    """Analyze a floor plan from URL."""
    try:
        resp = httpx.get(image_url, timeout=30, follow_redirects=True)
        resp.raise_for_status()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Cannot download: {e}")

    try:
        image_b64 = compress_image(resp.content)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image: {e}")

    result = call_ollama(image_b64)
    return {"success": True, **result, "model": MODEL, "analyzed_at": datetime.now().isoformat()}


@app.get("/floor-plans/{estate_slug}")
async def get_floor_plans_from_28hse(estate_slug: str):
    """Scrape 28Hse for floor plan URLs. Slug format: 嘉匯-22114"""
    url = f"https://www.28hse.com/estate/detail/{estate_slug}"
    try:
        resp = httpx.get(url, timeout=30, follow_redirects=True, headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        })
        resp.raise_for_status()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Cannot fetch 28Hse page: {e}")

    urls = extract_floor_plan_urls(resp.text)
    floor_plans = []
    for u in urls:
        info = extract_block_flat_from_url(u)
        floor_plans.append({"url": u, **info})

    return {"estate_slug": estate_slug, "count": len(floor_plans), "floor_plans": floor_plans}


@app.post("/scrape-and-analyze/{estate_slug}")
async def scrape_and_analyze(estate_slug: str):
    """Scrape 28Hse floor plans and analyze ALL of them with AI. Slug: 嘉匯-22114"""
    # 1. Scrape URLs
    url = f"https://www.28hse.com/estate/detail/{estate_slug}"
    try:
        resp = httpx.get(url, timeout=30, follow_redirects=True, headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        })
        resp.raise_for_status()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Cannot fetch 28Hse page: {e}")

    html = resp.text
    urls = extract_floor_plan_urls(html)
    if not urls:
        return {"success": True, "count": 0, "results": [], "message": "No floor plans found"}

    # 2. Extract names from JSON-LD
    def get_name(u):
        escaped = re.escape(u.replace("/", "\\/"))
        match = re.search(rf'"url":"{escaped}","name":"([^"]+)"', html)
        if match:
            return match.group(1).encode().decode('unicode_escape')
        return ""

    # 3. Download + analyze each
    results = []
    for i, fp_url in enumerate(urls):
        name = get_name(fp_url)

        # Download
        try:
            img_resp = httpx.get(fp_url, timeout=30, follow_redirects=True)
            img_resp.raise_for_status()
        except Exception as e:
            results.append({"name": name, "url": fp_url, "success": False, "error": f"Download failed: {e}"})
            continue

        # Compress + analyze
        try:
            image_b64 = compress_image(img_resp.content)
            result = call_ollama(image_b64)
            results.append({"name": name, "url": fp_url, "success": True, **result})
        except HTTPException as e:
            results.append({"name": name, "url": fp_url, "success": False, "error": e.detail})

    return {
        "success": True,
        "estate_slug": estate_slug,
        "count": len(results),
        "analyzed_at": datetime.now().isoformat(),
        "results": results,
    }


PROMPT_UNITS = """This is a Hong Kong apartment building floor plan showing multiple units.

For EACH visible unit, identify:
1. Unit label (e.g. T1A, T1B, T2A, etc.)
2. Approximate facing direction (compass)
3. Room count (1房/2房/3房)
4. Whether it has a balcony

Return ONLY a JSON array, no markdown:
[
  {"unit": "T1A", "facing": "南", "rooms": "2房", "has_balcony": true},
  {"unit": "T1B", "facing": "東", "rooms": "1房", "has_balcony": false}
]

List ALL visible units."""


@app.post("/analyze-centanet")
async def analyze_centanet_floor_plan(image_url: str):
    """Analyze a Centanet floor plan image — splits into individual units."""
    try:
        resp = httpx.get(image_url, timeout=30, follow_redirects=True)
        resp.raise_for_status()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Cannot download: {e}")

    try:
        image_b64 = compress_image(resp.content)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image: {e}")

    # Call Ollama with unit-splitting prompt
    try:
        ollama_resp = httpx.post(
            f"{OLLAMA_URL}/api/generate",
            json={
                "model": MODEL,
                "prompt": PROMPT_UNITS,
                "images": [image_b64],
                "stream": False,
                "options": {"temperature": 0.1, "num_predict": 500},
            },
            timeout=180,
        )
        ollama_resp.raise_for_status()
        raw = ollama_resp.json().get("response", "").strip()
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="Ollama timed out")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Ollama error: {e}")

    # Parse
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1]
        if raw.endswith("```"):
            raw = raw[:-3]
        raw = raw.strip()

    try:
        units = json.loads(raw)
    except json.JSONDecodeError:
        m = re.search(r'\[[\s\S]*\]', raw)
        if m:
            units = json.loads(m.group())
        else:
            raise HTTPException(status_code=422, detail=f"Cannot parse: {raw[:200]}")

    return {
        "success": True,
        "unit_count": len(units),
        "units": units,
        "model": MODEL,
        "analyzed_at": datetime.now().isoformat(),
    }


if __name__ == "__main__":
    import uvicorn
    print("=" * 50)
    print("  Floor Plan Analysis Service")
    print("  API: http://localhost:8080")
    print("  Docs: http://localhost:8080/docs")
    print("=" * 50)
    uvicorn.run(app, host="0.0.0.0", port=8080)
