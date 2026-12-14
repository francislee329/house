#!/usr/bin/env python3
"""
Floor Plan Agent — Analyzes floor plans to determine room orientations.

Supports two sources:
  - 28Hse: Building-level floor plans (成層圖)
  - Centanet (中原): Colored unit-type floor plans with individual unit details

Uses OpenCode Zen MiMo V2.5 for vision analysis.
"""

import base64
import io
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

try:
    import httpx
except ImportError:
    import urllib.request
    import urllib.error

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


# ──────────────────────────────────────────────────────────────
# Playwright environment setup (Docker / missing system libs)
# ──────────────────────────────────────────────────────────────
def setup_playwright_env():
    """Configure LD_LIBRARY_PATH so Playwright's Chromium can find system libs.

    In Docker containers without root access, system libraries (libglib, libnss,
    etc.) must be manually downloaded to /tmp/libs. This function detects that
    setup and sets LD_LIBRARY_PATH accordingly.
    """
    extra_lib_dirs = []
    check_paths = ["/tmp/libs", "/tmp/libs-local"]
    for base in check_paths:
        if os.path.isdir(base):
            for dirpath, dirnames, filenames in os.walk(base):
                if "linux-gnu" in dirpath:
                    extra_lib_dirs.append(dirpath)
    if extra_lib_dirs:
        existing = os.environ.get("LD_LIBRARY_PATH", "")
        new_path = ":".join(extra_lib_dirs)
        if existing:
            os.environ["LD_LIBRARY_PATH"] = f"{new_path}:{existing}"
        else:
            os.environ["LD_LIBRARY_PATH"] = new_path
        print(f"[floor_plan] LD_LIBRARY_PATH updated with {len(extra_lib_dirs)} extra lib dirs")
    return bool(extra_lib_dirs)

MANIFEST_PATH = os.path.join(os.path.dirname(__file__), "manifest.json")
DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
FLOOR_PLANS_DIR = os.path.join(DATA_DIR, "floor_plans")

ZEN_URL = os.getenv("ZEN_URL", "https://opencode.ai/zen")
MODEL = os.getenv("ZEN_MODEL", "mimo-v2.5-free")


def _get_zen_api_key() -> str:
    """Get Zen API key from environment or OpenCode auth.json."""
    key = os.getenv("ZEN_API_KEY", "")
    if key:
        return key
    auth_path = os.path.expanduser("~/.local/share/opencode/auth.json")
    if os.path.exists(auth_path):
        try:
            with open(auth_path) as f:
                auth = json.load(f)
            # Try opencode (Zen) first, then opencode-go
            for provider in ("opencode", "opencode-go"):
                if provider in auth:
                    return auth[provider].get("key", "")
        except (json.JSONDecodeError, KeyError):
            pass
    return ""


ZEN_API_KEY = _get_zen_api_key()

# ──────────────────────────────────────────────────────────────
# Prompts — strict, no guessing
# ──────────────────────────────────────────────────────────────
SINGLE_UNIT_PROMPT = """Analyze this floor plan image. Only describe what you can SEE. Do NOT determine compass directions.

ANALYSIS ORDER (follow strictly):
Step 1 — Find the ENTRANCE DOOR: Look for a door arc (扇形弧線). This is the unit entrance, typically near the corridor side.
Step 2 — Find all ROOMS: Look for room labels (M.B.R.=主人房, B.R.=睡房, LIV.&DIN.=客飯廳, KIT.=廚房, BATH=浴室, OPEN KIT.=開放式廚房, BAL.=露台). Note each room's POSITION relative to the entrance door (above/below/left/right of door).
Step 3 — Find all WINDOWS: Look for thin parallel lines forming rectangular breaks in exterior wall lines. Note which ROOM each window belongs to and which SIDE of the unit it is on (same side as door, opposite side, left side, right side).
Step 4 — Find DIMENSIONS: Look for numbers in mm (e.g., 2700, 3375) near room walls. Extract width and length for each room.
Step 5 — Find BALCONY: Look for BAL. label with protrusion from building face.

CRITICAL DIMENSION RULES:
- width_mm = the HORIZONTAL dimension (parallel to the entrance wall, left-to-right on the image)
- length_mm = the VERTICAL dimension (perpendicular to the entrance wall, top-to-bottom / depth into the unit)
- On floor plans, the shorter dimension is typically width_mm and longer is length_mm
- If only one dimension is visible, estimate the other from room proportions
- NEVER swap width and length — width is ALWAYS the left-right span, length is ALWAYS the depth

Floor Plan Reading Rules:
- Abbreviations: M.B.R.=主人房, B.R.(or BR)=睡房, LIV.&DIN.=客飯廳, KIT.=廚房, BATH=浴室, OPEN KIT.=開放式廚房, BAL.=露台
- Windows: thin parallel lines forming rectangular breaks in solid wall lines
- Door arcs: 扇形弧線 = door swing path
- Dimensions: numbers in mm near walls (e.g., 2700 = 2700mm)
- Do NOT guess compass directions - just describe positions relative to the entrance door

Return ONLY a JSON object:
{
  "entrance_position": "top",
  "rooms": [
    {"name": "客飯廳", "type": "living_dining", "position": "bottom", "has_window": true, "window_side": "bottom", "width_mm": 2700, "length_mm": 5250},
    {"name": "主人房", "type": "master_bedroom", "position": "left", "has_window": true, "window_side": "bottom", "width_mm": 2450, "length_mm": 3375},
    {"name": "睡房", "type": "bedroom", "position": "center", "has_window": true, "window_side": "bottom", "width_mm": 2050, "length_mm": 2400},
    {"name": "廚房", "type": "kitchen", "position": "top_right", "has_window": false, "window_side": null, "width_mm": 650, "length_mm": 1000},
    {"name": "浴室", "type": "bathroom", "position": "top_left", "has_window": false, "window_side": null, "width_mm": 1600, "length_mm": 2150},
    {"name": "露台", "type": "balcony", "position": "bottom_right", "has_window": false, "window_side": null, "width_mm": 750, "length_mm": 450}
  ],
  "balcony_position": "bottom",
  "has_balcony": true,
  "kitchen_type": "open"
}"""

MULTI_UNIT_PROMPT = """Analyze this building-level floor plan. Each unit has rooms with windows.

ANALYSIS ORDER (follow strictly for EACH unit):
Step 1 — Find the COMPASS ROSE: Look for a circle with an arrow or N/S/E/W markings (usually in a corner). Note which way north points on the image. If no compass, all directions = "unknown".
Step 2 — Find the LIFT CORE and CORRIDOR: The central area with lifts, stairs, and corridors. Entrance doors face this area.
Step 3 — For EACH unit: Find the entrance door (door arc near corridor), then find all windows and balconies (thin breaks in exterior walls, BAL. labels). Windows/balconies are on the OUTSIDE of the building, opposite the corridor.
Step 4 — Determine each window's compass direction: Using the compass from Step 1, determine which direction each window faces.

Floor Plan Reading Rules:
- Abbreviations: BR=睡房, LR=客廳, DR=飯廳, KIT=廚房, BA=浴室, BAL=露台, UP/DN=樓梯
- Unit notation: T1A = 第1座A單位, T2B = 第2座B單位
- Windows: thin rectangular breaks in solid wall lines (parallel lines = glass/frame)
- Door arcs: 扇形弧線 = door swing path
- Balcony: BAL. label with protrusion from building face

Rules:
- Use EXACTLY what is printed on the floor plan for labels
- If labels are not visible, use "?"
- Do NOT guess areas/sizes
- If no compass rose visible, all window_facing = "unknown"
- Determine which side of the building each unit is on based on window positions relative to the lift core
- The corridor side is where doors are; windows face the opposite (exterior) side

Return ONLY a JSON array:
[{"unit": "A", "rooms": "2房", "balcony": true, "facing": "S", "building_side": "south", "room_windows": [{"name": "客廳", "window_facing": "S"}, {"name": "主人房", "window_facing": "E"}]}]

List ALL units you can see."""


def convert_positions_to_compass(ai_result: dict, overall_facing: str) -> list[dict]:
    """Convert AI-detected room positions to compass directions using known overall unit facing.
    
    AI returns room positions relative to entrance door (top/bottom/left/right).
    We use the known overall unit direction to calculate actual compass direction for each window.
    
    Mapping (Centanet plan orientation):
      - entrance at "top" → corridor side (interior)
      - "bottom" → opposite to entrance = main exterior direction (overall_facing)
      - "left" → 90° counter-clockwise from overall_facing
      - "right" → 90° clockwise from overall_facing
    """
    DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
    
    def rotate(base_dir: str, steps: int) -> str:
        idx = DIRECTIONS.index(base_dir)
        return DIRECTIONS[(idx + steps) % 8]
    
    if not overall_facing or overall_facing == "unknown":
        # Can't determine, mark all as unknown
        rooms = ai_result.get("rooms", [])
        return [
            {"name": r["name"], "window_facing": "unknown"}
            for r in rooms if r.get("has_window")
        ]
    
    # Position → compass offset from overall_facing
    # "bottom" = main exterior = overall_facing (0 offset)
    # "right" = 90° clockwise = +2 steps
    # "left" = 90° counter-clockwise = -2 steps
    # "top" = opposite = +4 steps (but this is corridor side, usually no window)
    POSITION_OFFSET = {
        "bottom": 0,
        "right": 2,
        "left": -2,
        "top": 4,
    }
    
    result = []
    for room in ai_result.get("rooms", []):
        if not room.get("has_window"):
            continue
        window_side = room.get("window_side", "unknown")
        offset = POSITION_OFFSET.get(window_side)
        if offset is not None:
            compass = rotate(overall_facing, offset)
        else:
            compass = "unknown"
        result.append({"name": room["name"], "window_facing": compass})
    
    return result

# ──────────────────────────────────────────────────────────────
# Estate → source URL mappings
# ──────────────────────────────────────────────────────────────
ESTATE_28HSE_SLUGS = {
    204: "嘉匯-22114",
    401: "柏景灣-2560",
    402: "維港灣-1970",
    403: "帝峰皇殿-5105",
    303: "港灣豪庭-3880",
    301: "港景峰-3680",
    302: "凱旋門-3803",
}

CENTANET_ESTATE_URLS = {
    5: "https://hk.centanet.com/estate/昇悅居/2-EGPPWPPJPK",
    6: "https://hk.centanet.com/estate/宇晴軒/3-EGPPWPPVPK",
    7: "https://hk.centanet.com/estate/泓景臺/2-EGPPWPPESK",
    8: "https://hk.centanet.com/estate/碧海藍天/1-EGPPWGPJPK",
    201: "https://hk.centanet.com/estate/OASIS-KAI-TAK/2-EYPPWPPRPG",
    202: "https://hk.centanet.com/estate/啟德1號/3-EYPPWPPJPG",
    203: "https://hk.centanet.com/estate/龍譽/2-EYPPWPPAPG",
    204: "https://hk.centanet.com/estate/嘉匯/2-EYPPWPPHPG",
    205: "https://hk.centanet.com/estate/天寰/2-EYPPWPPYPG",
    206: "https://hk.centanet.com/estate/天璽·天/3-EYEPWPPVPG",
    207: "https://hk.centanet.com/estate/柏蔚森/3-EYEPWPPYPG",
    301: "https://hk.centanet.com/estate/港景峰/2-ESPPWPPEPS",
    302: "https://hk.centanet.com/estate/凱旋門/2-ESPPWPPHPD",
    401: "https://hk.centanet.com/estate/柏景灣/2-EYPPWPHPHP",
    402: "https://hk.centanet.com/estate/維港灣/1-EEPPWGPEPW",
    403: "https://hk.centanet.com/estate/帝峰皇殿/2-EEPPWPPVPW",
    303: "https://hk.centanet.com/estate/港灣豪庭/3-EEPPWPPEPS",
    1: "https://hk.centanet.com/estate/美孚新邨/3-UDDCFRDSRR",
    2: "https://hk.centanet.com/estate/太古城/3-OVDUURFSRJ",
    3: "https://hk.centanet.com/estate/沙田第一城/3-XSHNIHSXHT",
    4: "https://hk.centanet.com/estate/嘉湖山莊/3-VOOFFRFARR",
}

# Centanet typeCode for API calls (extracted from estate URLs)
CENTANET_TYPECODES = {
    # Four Little Dragons (四小龍) - individual typecodes
    5: "2-EGPPWPPJPK",   # 昇悅居
    6: "3-EGPPWPPVPK",   # 宇晴軒
    7: "2-EGPPWPPESK",   # 泓景臺 1期
    8: "1-EGPPWGPJPK",   # 碧海藍天
    # Kai Tak (啟德)
    201: "2-EYPPWPPRPG", # OASIS KAI TAK
    202: "3-EYPPWPPJPG", # 啟德1號 (啟德新區)
    203: "2-EYPPWPPAPG", # 龍譽
    204: "2-EYPPWPPHPG", # 嘉匯
    205: "2-EYPPWPPYPG", # 天寰
    206: "3-EYEPWPPVPG", # 天璽·天
    207: "3-EYEPWPPYPG", # 柏蔚森
    # Kowloon Station (九龍站)
    301: "2-ESPPWPPEPS", # 港景峰
    302: "2-ESPPWPPHPD", # 凱旋門
    # Olympic Station (奧運站)
    401: "2-EYPPWPHPHP", # 柏景灣
    402: "1-EEPPWGPEPW", # 維港灣
    403: "2-EEPPWPPVPW", # 帝峰皇殿
    # 大角咀
    303: "3-EEPPWPPEPS", # 港灣豪庭
    # Major estates
    1: "3-UDDCFRDSRR",   # 美孚新邨
    2: "3-OVDUURFSRJ",   # 太古城
    3: "3-XSHNIHSXHT",   # 沙田第一城
    4: "3-VOOFFRFARR",   # 嘉湖山莊
}

CENTANET_LISTING_URLS = {
    5: "https://hk.centanet.com/findproperty/list/buy/%E5%8D%87%E6%82%A6%E5%B1%85_2-EGPPWPPJPK?layout=true",
    6: "https://hk.centanet.com/findproperty/list/buy/%E5%AE%87%E6%99%B4%E8%BB%92_19-HMA043?layout=true",
    7: "https://hk.centanet.com/findproperty/list/buy/%E6%B3%93%E6%99%AF%E8%87%BA_19-HMA043?layout=true",
    8: "https://hk.centanet.com/findproperty/list/buy/%E7%A2%A7%E6%B5%B7%E8%97%8D%E5%A4%A9_19-HMA043?layout=true",
    201: "https://hk.centanet.com/findproperty/list/buy/OASIS-KAI-TAK_2-EYPPWPPRPG?layout=true",
    202: "https://hk.centanet.com/findproperty/list/buy/%E5%95%9F%E5%BE%B71%E8%99%9F_3-EYPPWPPJPG?layout=true",
    203: "https://hk.centanet.com/findproperty/list/buy/%E9%BE%8D%E8%AD%BD_2-EYPPWPPAPG?layout=true",
    204: "https://hk.centanet.com/findproperty/list/buy/%E5%98%89%E5%8C%AF_2-EYPPWPPHPG?layout=true",
    205: "https://hk.centanet.com/findproperty/list/buy/-%E5%A4%A9%E5%AF%B0_2-EYPPWPPYPG?layout=true",
    206: "https://hk.centanet.com/findproperty/list/buy/%E5%A4%A9%E7%8E%BA%EF%BC%8E%E5%A4%A9_3-EYEPWPPVPG?layout=true",
    207: "https://hk.centanet.com/findproperty/list/buy/%E6%9F%8F%E8%94%9A%E6%A3%AE_3-EYEPWPPYPG?layout=true",
    301: "https://hk.centanet.com/findproperty/list/buy/-%E6%B8%AF%E6%99%AF%E5%B3%B0_2-ESPPWPPEPS?layout=true",
    302: "https://hk.centanet.com/findproperty/list/buy/-%E5%87%B1%E6%97%8B%E9%96%80_2-ESPPWPPHPD?layout=true",
    401: "https://hk.centanet.com/findproperty/list/buy/%E6%9F%8F%E6%99%AF%E7%81%A3_2-EYPPWPHPHP?layout=true",
    402: "https://hk.centanet.com/findproperty/list/buy/%E7%B6%AD%E6%B8%AF%E7%81%A3_2-EYPPWPPPPG?layout=true",
    403: "https://hk.centanet.com/findproperty/list/buy/%E5%B8%9D%E5%B3%B0%E7%9A%87%E6%AE%BF_2-EYPPWPPHPF?layout=true",
    1: "https://hk.centanet.com/findproperty/list/buy/%E7%BE%8E%E5%AD%9A%E6%96%B0%E9%82%A8_3-UDDCFRDSRR?layout=true",
    2: "https://hk.centanet.com/findproperty/list/buy/%E5%A4%AA%E5%8F%A4%E5%9F%8E_3-OVDUURFSRJ?layout=true",
    3: "https://hk.centanet.com/findproperty/list/buy/%E6%B2%99%E7%94%B0%E7%AC%AC%E4%B8%80%E5%9F%8E_3-XSHNIHSXHT?layout=true",
    4: "https://hk.centanet.com/findproperty/list/buy/%E5%98%89%E6%B9%96%E5%B1%B1%E8%8E%8A_3-VOOFFRFARR?layout=true",
    303: "https://hk.centanet.com/findproperty/list/buy/%E6%B8%AF%E7%81%A3%E8%B1%AA%E5%BA%AD_3-EEPPWPPEPS?layout=true",
}

# ──────────────────────────────────────────────────────────────
# Image utilities
# ──────────────────────────────────────────────────────────────
def _compress_image_file(image_path: str, max_size: int = 600, quality: int = 75) -> str:
    """Compress a local image file for Zen API, return base64."""
    from PIL import Image
    img = Image.open(image_path)
    img.thumbnail((max_size, max_size), Image.LANCZOS)
    if img.mode == "RGBA":
        img = img.convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality)
    return base64.b64encode(buf.getvalue()).decode()


def _compress_image_bytes(data: bytes, max_size: int = 800, quality: int = 80) -> str:
    """Compress raw image bytes for Zen API, return base64."""
    from PIL import Image
    img = Image.open(io.BytesIO(data))
    img.thumbnail((max_size, max_size), Image.LANCZOS)
    if img.mode == "RGBA":
        img = img.convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality)
    return base64.b64encode(buf.getvalue()).decode()

# ──────────────────────────────────────────────────────────────
# Zen API analysis
# ──────────────────────────────────────────────────────────────
def _call_zen(image_b64: str, prompt: str, max_tokens: int = 600) -> str | None:
    """Call OpenCode Zen API with an image and prompt, return raw text response.

    Includes retry logic with exponential backoff for rate limiting (HTTP 429).
    """
    if not ZEN_URL:
        print("[floor_plan] ERROR: No Zen endpoint available")
        return None

    headers = {"Content-Type": "application/json"}
    if ZEN_API_KEY:
        headers["Authorization"] = f"Bearer {ZEN_API_KEY}"

    payload = {
        "model": MODEL,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{image_b64}"}},
                ],
            }
        ],
        "max_tokens": max_tokens,
        "temperature": 0.1,
    }

    max_retries = 3
    for attempt in range(max_retries):
        t0 = time.time()
        try:
            resp = httpx.post(f"{ZEN_URL}/v1/chat/completions", json=payload, headers=headers, timeout=180)
            if resp.status_code == 429:
                retry_after = int(resp.headers.get("Retry-After", 10))
                wait = max(retry_after, 5 * (2 ** attempt))
                print(f"[floor_plan] Zen rate limited (429), retrying in {wait}s (attempt {attempt + 1}/{max_retries})")
                time.sleep(wait)
                continue
            resp.raise_for_status()
            elapsed = time.time() - t0
            raw = resp.json()["choices"][0]["message"]["content"].strip()
            print(f"[floor_plan] Zen responded in {elapsed:.0f}s, {len(raw)} chars")
            return raw
        except httpx.TimeoutException:
            print("[floor_plan] Zen timed out (180s)")
            return None
        except Exception as e:
            print(f"[floor_plan] Zen error: {e}")
            return None
    print(f"[floor_plan] Zen failed after {max_retries} retries")
    return None


def _parse_json(raw: str):
    """Extract JSON from LLM response, stripping markdown fences."""
    if not raw:
        return None
    clean = raw.strip()
    if clean.startswith("```"):
        clean = re.sub(r"^```\w*\n?", "", clean)
        clean = re.sub(r"\n?```$", "", clean)
        clean = clean.strip()
    try:
        return json.loads(clean)
    except json.JSONDecodeError:
        m = re.search(r"(\[[\s\S]*\]|\{[\s\S]*\})", clean)
        if m:
            try:
                return json.loads(m.group(1))
            except json.JSONDecodeError:
                pass
    return None


def analyze_single_unit(image_path: str, overall_facing: str = None) -> dict | None:
    """Analyze a single-unit floor plan image.
    
    Args:
        image_path: Path to the floor plan image
        overall_facing: Known overall unit direction (N/S/E/W/NE/NW/SE/SW) from KNOWN_ORIENTATIONS.
                       If provided, room positions are converted to compass directions.
                       If None, room positions are returned as-is.
    """
    image_b64 = _compress_image_file(image_path)
    raw = _call_zen(image_b64, SINGLE_UNIT_PROMPT, max_tokens=800)
    parsed = _parse_json(raw)
    if not parsed:
        return None

    rooms_raw = parsed.get("rooms", [])
    
    # Process rooms with dimensions
    room_details = []
    for r in rooms_raw:
        if not isinstance(r, dict):
            continue
        
        room = {
            "name": r.get("name", "?"),
            "type": r.get("type", "unknown"),
            "position": r.get("position", "unknown"),
            "has_window": r.get("has_window", False),
            "window_side": r.get("window_side"),
            "window_facing": "unknown",
            "width_mm": r.get("width_mm"),
            "length_mm": r.get("length_mm"),
            "area_sqft": None,
        }
        
        # Calculate area in sqft if dimensions available
        if room["width_mm"] and room["length_mm"]:
            area_sqmm = room["width_mm"] * room["length_mm"]
            room["area_sqft"] = round(area_sqmm / 92903.04)  # 1 sqft = 92903.04 sqmm
        
        room_details.append(room)
    
    # If we have overall_facing, convert positions to compass directions
    if overall_facing and overall_facing != "unknown":
        # Create a mock ai_result for convert_positions_to_compass
        ai_result = {"rooms": []}
        for r in rooms_raw:
            if isinstance(r, dict) and r.get("has_window"):
                ai_result["rooms"].append({
                    "name": r.get("name", "?"),
                    "has_window": True,
                    "window_side": r.get("window_side", "unknown"),
                })
        
        room_windows = convert_positions_to_compass(ai_result, overall_facing)
        
        # Merge compass directions back into room_details
        compass_map = {rw["name"]: rw["window_facing"] for rw in room_windows}
        for room in room_details:
            if room["name"] in compass_map:
                room["window_facing"] = compass_map[room["name"]]
    
    # Extract kitchen type
    kitchen_type = "unknown"
    for r in rooms_raw:
        if isinstance(r, dict) and r.get("type") == "kitchen":
            name = r.get("name", "")
            if "開放" in name or "OPEN" in name.upper():
                kitchen_type = "open"
            else:
                kitchen_type = "enclosed"
            break
    
    facing = overall_facing or parsed.get("overall_facing", "")
    return {
        "compass_found": bool(overall_facing),
        "compass_direction": facing,
        "rooms": [r["name"] for r in room_details],
        "room_windows": [{"name": r["name"], "window_facing": r["window_facing"]} for r in room_details],
        "room_details": room_details,
        "has_balcony": parsed.get("has_balcony", False),
        "kitchen_type": kitchen_type,
        "overall_orientation": facing,
    }


def analyze_multi_unit(image_bytes: bytes, estate_id: int = None, block: str = None) -> dict:
    """Analyze a building-level floor plan.
    
    Returns:
        {
            "units": list[dict],       # AI analysis results
            "validation": dict | None, # Cross-check against known layout
            "raw_response": str,       # Raw AI response for debugging
        }
    """
    from agents.building_layouts import validate_ai_analysis

    image_b64 = _compress_image_bytes(image_bytes)
    raw = _call_zen(image_b64, MULTI_UNIT_PROMPT, max_tokens=800)
    parsed = _parse_json(raw)

    units = parsed if isinstance(parsed, list) else []

    # Cross-check against known layout
    validation = None
    if estate_id and block and units:
        validation = validate_ai_analysis(estate_id, block, units)
        if validation and validation.get("warnings"):
            print(f"[floor_plan] Validation warnings:")
            for w in validation["warnings"]:
                print(f"  ⚠ {w}")

    return {
        "units": units,
        "validation": validation,
        "raw_response": raw or "",
    }

# ──────────────────────────────────────────────────────────────
# 28Hse scraping
# ──────────────────────────────────────────────────────────────
def _extract_floor_plan_urls_28hse(html: str) -> list[str]:
    pattern = r'https://i1\.28hse\.com/estate_data/[^"]*FLOOR[^"]*_large\.jpg'
    urls = re.findall(pattern, html)
    return list(dict.fromkeys(urls))


def fetch_floor_plan_urls_from_28hse(estate_name_28hse: str) -> list[str]:
    url = f"https://www.28hse.com/estate/detail/{estate_name_28hse}"
    try:
        resp = httpx.get(url, timeout=30, follow_redirects=True, headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0"
        })
        return _extract_floor_plan_urls_28hse(resp.text)
    except Exception as e:
        print(f"[floor_plan] Error fetching 28Hse page: {e}")
        return []

# ──────────────────────────────────────────────────────────────
# Centanet scraping (Node.js IIFE evaluation)
# ──────────────────────────────────────────────────────────────
_NUXT_EVAL_JS_TEMPLATE = r"""
const data = NUXT_PLACEHOLDER;
const result = eval(data);
process.stdout.write(JSON.stringify(result));
"""

def _fetch_centanet_nuxt_js(url: str) -> dict | None:
    """Fetch Centanet page and extract window.__NUXT__ by evaluating the JS IIFE.

    Centanet's NUXT data is a JavaScript IIFE (not JSON).
    We extract the script content and evaluate it via Node.js subprocess.
    Falls back to Playwright if httpx fails (bot detection, JS rendering needed).
    """
    try:
        resp = httpx.get(url, timeout=30, follow_redirects=True, headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/128.0"
        })
        resp.raise_for_status()
    except Exception as e:
        print(f"[floor_plan] httpx failed ({e}), trying Playwright fallback...")
        return _fetch_centanet_with_playwright(url)

    # Extract the NUXT IIFE script
    nuxt_match = re.search(
        r'window\.__NUXT__\s*=\s*(.+?)(?:</script>|;\s*(?:\n|var )|$)',
        resp.text, re.DOTALL
    )
    if not nuxt_match:
        print("[floor_plan] No __NUXT__ data found on Centanet page")
        return None

    nuxt_raw = nuxt_match.group(1).strip().rstrip(';')

    # Try plain JSON first
    try:
        return json.loads(nuxt_raw)
    except (json.JSONDecodeError, ValueError):
        pass

    # It's a JS IIFE — write to temp file and evaluate via Node.js
    if not nuxt_raw.startswith('(') and not nuxt_raw.startswith('function'):
        print(f"[floor_plan] NUXT data is not JSON or IIFE: {nuxt_raw[:100]}...")
        return None

    # Write JS to temp file to avoid argument list too long
    import tempfile
    js_code = f"process.stdout.write(JSON.stringify(eval({nuxt_raw})));"

    try:
        with tempfile.NamedTemporaryFile(mode='w', suffix='.js', delete=False) as f:
            f.write(js_code)
            tmp_path = f.name

        import subprocess
        result = subprocess.run(
            ["node", tmp_path],
            capture_output=True, text=True, timeout=15
        )
        if result.returncode != 0:
            print(f"[floor_plan] Node.js eval error: {result.stderr[:200]}")
            return None
        return json.loads(result.stdout)
    except FileNotFoundError:
        print("[floor_plan] ERROR: 'node' not found. Install Node.js to evaluate Centanet pages.")
        return None
    except subprocess.TimeoutExpired:
        print("[floor_plan] Node.js eval timed out (15s)")
        return None
    except Exception as e:
        print(f"[floor_plan] Node.js eval failed: {e}")
        return None
    finally:
        import os
        try:
            os.unlink(tmp_path)
        except Exception:
            pass


def _fetch_centanet_with_playwright(url: str) -> dict | None:
    """Fetch Centanet page using Playwright as fallback when httpx fails.

    Blocks bot-detection scripts (DataDome, etc.) via request routing.
    Returns parsed NUXT data or None.
    """
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("[floor_plan] Playwright not installed — pip install playwright")
        return None

    setup_playwright_env()

    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(
                headless=True,
                args=[
                    "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu",
                    "--disable-blink-features=AutomationControlled",
                ],
            )
        except Exception as e:
            print(f"[floor_plan] Playwright browser launch failed: {e}")
            return None

        context = browser.new_context(
            viewport={"width": 1366, "height": 768},
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
            ),
        )
        page = context.new_page()

        # Block bot-detection scripts
        blocked = ["datadome", "captcha", "challenge", "perimeterx", "kasada", "incapsula", "akamai"]
        def _route(route):
            req_url = route.request.url.lower()
            if any(pat in req_url for pat in blocked):
                route.abort()
            else:
                route.continue_()
        context.route("**/*", _route)

        # Capture raw HTML to extract NUXT before browser crashes from Skia errors
        html_parts = []
        def _on_response(response):
            if response.status == 200 and "centanet" in response.url:
                try:
                    html_parts.append(response.text())
                except Exception:
                    pass
        page.on("response", _on_response)

        try:
            page.goto(url, wait_until="commit", timeout=30000)
            time.sleep(3)  # Let initial HTML load
        except Exception as e:
            print(f"[floor_plan] Playwright navigation error: {e}")
        finally:
            try:
                browser.close()
            except Exception:
                pass

    # Extract NUXT from captured HTML
    if not html_parts:
        print("[floor_plan] Playwright captured no HTML")
        return None

    full_html = html_parts[0]
    nuxt_start = full_html.find("window.__NUXT__=")
    if nuxt_start == -1:
        print("[floor_plan] No __NUXT__ in Playwright HTML")
        return None

    start = nuxt_start + len("window.__NUXT__=")
    depth = 0
    in_string = False
    escape = False
    end = start
    for idx in range(start, len(full_html)):
        c = full_html[idx]
        if escape:
            escape = False
            continue
        if c == "\\":
            escape = True
            continue
        if c in ('"', "'") and not in_string:
            in_string = c
            continue
        if c == in_string:
            in_string = False
            continue
        if not in_string:
            if c == "(":
                depth += 1
            elif c == ")":
                depth -= 1
                if depth == 0:
                    end = idx + 1
                    break

    nuxt_iife = full_html[start:end]
    if not nuxt_iife:
        return None

    # Evaluate via Node.js
    import tempfile
    js_code = f"var window = {{}}; process.stdout.write(JSON.stringify(eval({nuxt_iife})));"
    try:
        with tempfile.NamedTemporaryFile(mode="w", suffix=".js", delete=False) as f:
            f.write(js_code)
            tmp_path = f.name
        result = subprocess.run(["node", tmp_path], capture_output=True, text=True, timeout=15)
        if result.returncode != 0:
            print(f"[floor_plan] Playwright NUXT eval error: {result.stderr[:200]}")
            return None
        return json.loads(result.stdout)
    except Exception as e:
        print(f"[floor_plan] Playwright NUXT eval failed: {e}")
        return None
    finally:
        try:
            os.unlink(tmp_path)
        except Exception:
            pass


def _fetch_centanet_listing_floor_plans(estate_id: int) -> list[dict]:
    """Fetch floor plan URLs from Centanet listing detail pages.

    Each listing detail page has a NUXT payload with post.media.floorPlans[]
    and post.media.unitPlans[] containing floor plan image URLs.
    Returns list of {url, type, dataFrom, listing_id} dicts.
    """
    # Use the listing page URL (not estate page) — it has postList.data
    listing_urls = {
        204: "https://hk.centanet.com/findproperty/list/buy/嘉匯_2-EYPPWPPHPG?layout=true",
        401: "https://hk.centanet.com/findproperty/list/buy/柏景灣_2-EYPPWPHPHP?layout=true",
        402: "https://hk.centanet.com/findproperty/list/buy/維港灣_2-EYPPWPPPPG?layout=true",
        403: "https://hk.centanet.com/findproperty/list/buy/帝峰皇殿_2-EYPPWPPHPF?layout=true",
        303: "https://hk.centanet.com/findproperty/list/buy/港灣豪庭_2-EYPPWPHPHP?layout=true",
    }
    listing_url = listing_urls.get(estate_id)
    if not listing_url:
        return []

    print(f"[floor_plan] Fetching Centanet listing page for detail URLs...")
    nuxt_data = _fetch_centanet_nuxt_js(listing_url)
    if not nuxt_data:
        return []

    state = nuxt_data.get("state", {})
    post = state.get("post", {})
    post_list = post.get("postList", {})
    listings = post_list.get("data", [])

    if not listings:
        print("[floor_plan] No listings found in NUXT data")
        return []

    print(f"[floor_plan] Found {len(listings)} listings, fetching detail pages...")

    all_floor_plans = []
    seen_urls = set()

    for listing in listings[:12]:  # Limit to avoid too many requests
        detail_url = listing.get("detailUrl", "")
        if not detail_url:
            continue

        listing_id = listing.get("refNo", "")
        building = listing.get("buildingName", "")
        unit = listing.get("xAxis", "")
        print(f"  Fetching {building} {unit} ({listing_id})...")

        detail_nuxt = _fetch_centanet_nuxt_js(detail_url)
        if not detail_nuxt:
            continue

        data = detail_nuxt.get("data", [])
        if not data:
            continue

        post_data = data[0].get("post", {})
        media = post_data.get("media", {})
        floor_plans = media.get("floorPlans", [])

        for fp in floor_plans:
            raw_url = fp.get("rawImage", "")
            if not raw_url or raw_url in seen_urls:
                continue
            seen_urls.add(raw_url)
            all_floor_plans.append({
                "url": raw_url,
                "type": fp.get("floorPlanType", "Unknown"),
                "dataFrom": fp.get("dataFrom", ""),
                "listing_id": listing_id,
            })

        time.sleep(1)  # Rate limiting

    print(f"[floor_plan] Found {len(all_floor_plans)} unique floor plans from listing details")
    return all_floor_plans


def _extract_unit_plans_from_nuxt(nuxt_data: dict) -> list[tuple[str, str, dict]]:
    """Extract unit type floor plan URLs from Centanet NUXT data.

    Returns list of (name, url, metadata) tuples where:
      - name: e.g. "T1A", "T2B" (unitPlanGroupId-based)
      - url: large floor plan image URL
      - metadata: {bedroom_cnt, min_area, max_area, group_id}
    """
    results = []

    # NUXT data structure: layout -> unitPlanGroups -> list of group objects
    # or nested under specific keys. We search recursively for unitPlanGroup entries.
    def find_unit_plan_groups(obj, depth=0):
        if depth > 10:
            return
        if isinstance(obj, dict):
            # Check if this dict looks like a unitPlanGroup
            if "unitPlanGroupId" in obj and "imgLargeUrl" in obj:
                results.append(obj)
            for v in obj.values():
                find_unit_plan_groups(v, depth + 1)
        elif isinstance(obj, list):
            for item in obj:
                find_unit_plan_groups(item, depth + 1)

    find_unit_plan_groups(nuxt_data)

    # Deduplicate by unitPlanGroupId
    seen = set()
    unique = []
    for g in results:
        gid = g["unitPlanGroupId"]
        if gid not in seen:
            seen.add(gid)
            unique.append(g)

    # Build (name, url, metadata) tuples
    fp_urls = []
    for i, g in enumerate(unique):
        img_url = g.get("imgLargeUrl", "")
        if not img_url:
            continue
        if img_url.startswith("//"):
            img_url = "https:" + img_url

        # Derive a readable name from group ID and bedroom count
        bedroom_cnt = g.get("bedroomCnt", 0)
        group_id = g.get("unitPlanGroupId", 0)
        name = f"unitType_{group_id}"

        # If we have bedroom count, make the name more descriptive
        if bedroom_cnt:
            name = f"{bedroom_cnt}BR_{group_id}"

        metadata = {
            "group_id": group_id,
            "bedroom_cnt": bedroom_cnt,
            "min_area": g.get("minNArea"),
            "max_area": g.get("maxNArea"),
            "sale_cnt": g.get("saleCnt", 0),
            "rent_cnt": g.get("rentCnt", 0),
        }
        fp_urls.append((name, img_url, metadata))

    return fp_urls


def fetch_floor_plan_urls_from_centanet(estate_id: int) -> list[tuple[str, str]]:
    """Fetch ALL unit plan group floor plans from Centanet API.

    Uses the UnitPlanGroupSearch API to get all floor plan types (e.g. 34 for 嘉匯).
    Returns list of (name, url, metadata) tuples compatible with the existing pipeline.
    """
    typecode = CENTANET_TYPECODES.get(estate_id)
    listing_url = CENTANET_LISTING_URLS.get(estate_id)
    if not typecode or not listing_url:
        print(f"[floor_plan] No Centanet typeCode/listing URL mapped for estate {estate_id}")
        return []

    print(f"[floor_plan] Fetching Centanet unit plan groups via API...")

    # Create a session with cookies (required by Centanet API)
    session = httpx.Client(
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/128.0",
            "Accept": "application/json, text/plain, */*",
            "Referer": listing_url,
        },
        follow_redirects=True,
        timeout=15,
    )
    # Visit listing page to get auth cookies
    session.get(listing_url)

    # Get bedroom categories (singular "typecode", not "typecodes")
    cat_resp = session.get(
        "https://hk.centanet.com/findproperty/api/UnitPlanGroup/BedroomCategories",
        params={"typecode": typecode},
    )
    if cat_resp.status_code != 200:
        print(f"[floor_plan] BedroomCategories API failed ({cat_resp.status_code}), falling back to NUXT scrape")
        return _fetch_floor_plan_urls_from_nuxt(estate_id)

    categories = cat_resp.json()
    bedroom_values = [c["value"] for c in categories]

    print(f"[floor_plan] Bedroom categories: {json.dumps(categories, ensure_ascii=False)}")

    # Search all unit plan groups
    search_resp = session.post(
        "https://hk.centanet.com/findproperty/api/UnitPlanGroup/UnitPlanGroupSearch",
        json={"typecodes": [typecode], "bedroomCategories": bedroom_values},
    )
    if search_resp.status_code != 200:
        print(f"[floor_plan] UnitPlanGroupSearch API failed ({search_resp.status_code})")
        return []

    data = search_resp.json()
    groups = data.get("data", [])
    total = data.get("count", len(groups))

    print(f"[floor_plan] Found {total} unit plan groups from Centanet API")

    # Store metadata globally for downstream use
    global _CENTANET_UNIT_METADATA
    _CENTANET_UNIT_METADATA = {}

    fp_urls = []
    for g in groups:
        gid = g.get("unitPlanGroupId", 0)
        img_url = g.get("imgLargeUrl", "")
        if not img_url:
            continue

        bedroom_cnt = g.get("bedroomCnt", 0)
        bedroom_name = g.get("bedroomCatName", "")
        name = f"{bedroom_name}_{gid}"

        metadata = {
            "group_id": gid,
            "bedroom_cnt": bedroom_cnt,
            "bedroom_cat": g.get("bedroomCategory", ""),
            "bedroom_name": bedroom_name,
            "min_area": g.get("minNArea"),
            "max_area": g.get("maxNArea"),
            "sale_cnt": g.get("saleCnt", 0),
            "rent_cnt": g.get("rentCnt", 0),
            "trans_cnt": g.get("transCnt", 0),
        }
        _CENTANET_UNIT_METADATA[name] = metadata
        fp_urls.append((name, img_url, metadata))

    # Print summary by bedroom count
    by_bedroom = {}
    for name, url, meta in fp_urls:
        bn = meta["bedroom_name"]
        if bn not in by_bedroom:
            by_bedroom[bn] = []
        by_bedroom[bn].append((name, url, meta))

    for bn in ["1房", "2房", "3房", "4房或以上"]:
        items = by_bedroom.get(bn, [])
        if items:
            print(f"  {bn}: {len(items)} types")
            for name, url, meta in items:
                area_str = f" {meta['min_area']}-{meta['max_area']}sqft" if meta.get("min_area") else ""
                print(f"    {name}{area_str}")

    return [(name, url) for name, url, _ in fp_urls]


def _fetch_floor_plan_urls_from_nuxt(estate_id: int) -> list[tuple[str, str]]:
    """Fallback: fetch floor plan URLs from Centanet NUXT data (estate page only)."""
    base_url = CENTANET_ESTATE_URLS.get(estate_id)
    if not base_url:
        return []

    nuxt_data = _fetch_centanet_nuxt_js(base_url)
    if not nuxt_data:
        return []

    unit_plans = _extract_unit_plans_from_nuxt(nuxt_data)
    if not unit_plans:
        return []

    global _CENTANET_UNIT_METADATA
    _CENTANET_UNIT_METADATA = {name: meta for name, url, meta in unit_plans}

    print(f"[floor_plan] Found {len(unit_plans)} Centanet unit type plans (NUXT fallback):")
    for name, url, meta in unit_plans:
        area_str = ""
        if meta.get("min_area") and meta.get("max_area"):
            area_str = f" ({meta['min_area']}-{meta['max_area']}sqft)"
        print(f"  {name}: {meta.get('bedroom_cnt', '?')}房{area_str}")

    return [(name, url) for name, url, _ in unit_plans]


# Global storage for unit metadata extracted from Centanet
_CENTANET_UNIT_METADATA: dict = {}

# ──────────────────────────────────────────────────────────────
# Download & store
# ──────────────────────────────────────────────────────────────
def download_floor_plan(url: str, estate_id: int, block: str, flat: str) -> str | None:
    os.makedirs(FLOOR_PLANS_DIR, exist_ok=True)
    ext = ".png" if ".png" in url.lower() else ".jpg"
    filename = f"{estate_id}_{block}_{flat}{ext}"
    filepath = os.path.join(FLOOR_PLANS_DIR, filename)
    if os.path.exists(filepath):
        return filepath
    try:
        resp = httpx.get(url, timeout=30, follow_redirects=True)
        resp.raise_for_status()
        with open(filepath, "wb") as f:
            f.write(resp.content)
        print(f"[floor_plan] Downloaded: {filename} ({len(resp.content)//1024}KB)")
        return filepath
    except Exception as e:
        print(f"[floor_plan] Error downloading {url}: {e}")
        return None


def store_floor_plan_result(db, estate_id: int, block: str, flat: str,
                           image_path: str, analysis: dict,
                           min_area: int | None = None, max_area: int | None = None,
                           bedroom_category: str | None = None,
                           matched_centanet_type: str | None = None):
    from src.database.models import FloorPlan
    from datetime import datetime

    # Extract room_windows from analysis (per-room data)
    room_windows = analysis.get("room_windows", [])

    existing = db.query(FloorPlan).filter(
        FloorPlan.estate_id == estate_id,
        FloorPlan.block == block,
        FloorPlan.flat == flat,
    ).first()

    if existing:
        existing.image_path = image_path
        existing.compass_direction = analysis.get("compass_direction", analysis.get("overall_orientation", ""))
        existing.rooms = json.dumps(analysis.get("rooms", []))
        existing.overall_orientation = analysis.get("overall_orientation", "")
        existing.compass_found = analysis.get("compass_found", False)
        existing.analyzed_at = datetime.now()
        if min_area is not None:
            existing.min_area = min_area
        if max_area is not None:
            existing.max_area = max_area
        if bedroom_category is not None:
            existing.bedroom_category = bedroom_category
        if matched_centanet_type is not None:
            existing.matched_centanet_type = matched_centanet_type
        if room_windows:
            existing.rooms = json.dumps(room_windows)
    else:
        db.add(FloorPlan(
            estate_id=estate_id,
            block=block,
            flat=flat,
            image_path=image_path,
            compass_direction=analysis.get("compass_direction", analysis.get("overall_orientation", "")),
            rooms=json.dumps(room_windows if room_windows else analysis.get("rooms", [])),
            overall_orientation=analysis.get("overall_orientation", ""),
            compass_found=analysis.get("compass_found", False),
            analyzed_at=datetime.now(),
            min_area=min_area,
            max_area=max_area,
            bedroom_category=bedroom_category,
            matched_centanet_type=matched_centanet_type,
        ))
    db.commit()

# ──────────────────────────────────────────────────────────────
# Main run
# ──────────────────────────────────────────────────────────────
def run(estate_ids: list[int] | None = None, source: str = "28hse",
        force: bool = False, max_per_estate: int = 5) -> dict:
    """Run floor plan analysis.

    Args:
        estate_ids: List of estate IDs to analyze (None = all)
        source: "28hse" or "centanet"
        force: Re-analyze even if already done
        max_per_estate: Max floor plans to analyze per estate
    """
    from src.database.db import init_db, SessionLocal
    from src.database.models import Estate

    print("=" * 60)
    print("FLOOR PLAN AGENT — Analyze Floor Plan Orientations")
    print(f"Source: {source.upper()} | Force: {force} | Max per estate: {max_per_estate}")
    print("=" * 60)

    print(f"Model: {MODEL} via {ZEN_URL}")

    init_db()
    db = SessionLocal()

    if estate_ids:
        estates = db.query(Estate).filter(Estate.id.in_(estate_ids)).all()
    else:
        estates = db.query(Estate).filter(Estate.is_group == False).all()

    results = {"analyzed": 0, "errors": 0, "skipped": 0, "details": []}

    for estate in estates:
        print(f"\n{'='*60}")
        print(f"[{estate.name}]")
        print(f"{'='*60}")

        # ─── Step 1: Research estate info from web ───
        from agents.estate_research import research_estate
        slug = ESTATE_28HSE_SLUGS.get(estate.id)
        research = None
        if slug:
            print(f"  Step 1: Researching estate info...")
            research = research_estate(slug)
            if research and not research.get("error"):
                ref = research.get("reference_layout", {})
                print(f"  Found: {ref.get('name', '?')}, "
                      f"{ref.get('total_units', '?')} units, "
                      f"{len(ref.get('blocks', {}))} blocks")
            else:
                print(f"  Research failed, continuing with AI analysis only")

        # ─── Step 2: Fetch floor plan URLs ───
        if source == "centanet":
            fp_list = fetch_floor_plan_urls_from_centanet(estate.id)
            if not fp_list:
                print(f"  No Centanet floor plan URLs found")
                results["skipped"] += 1
                continue
            print(f"  Step 2: Found {len(fp_list)} Centanet floor plans")
        else:
            if not slug:
                print(f"  No 28Hse slug mapping, skipping")
                results["skipped"] += 1
                continue
            fp_urls = fetch_floor_plan_urls_from_28hse(slug)
            if not fp_urls:
                print(f"  No floor plan images found")
                results["skipped"] += 1
                continue
            fp_list = [(f"block_{i}", url) for i, url in enumerate(fp_urls)]
            print(f"  Step 2: Found {len(fp_list)} 28Hse floor plans")

            # ─── Step 3: Analyze each floor plan ───
        print(f"  Step 3: Analyzing (max {max_per_estate})...")
        for i, (name, url) in enumerate(fp_list[:max_per_estate]):
            print(f"\n  [{i+1}/{min(len(fp_list), max_per_estate)}] {name}")

            image_path = download_floor_plan(url, estate.id, name[:10], source)
            if not image_path:
                results["errors"] += 1
                continue

            with open(image_path, "rb") as f:
                image_bytes = f.read()

            # Extract block/flat info from name
            if source == "centanet":
                # Centanet unit-type images are single-unit close-ups
                # Names like "1BR_12239" or "2BR_12393"
                flat_label = name
                block_num = "centanet"

                # Use single-unit analysis for Centanet unit-type plans
                analysis = analyze_single_unit(image_path)
                if analysis:
                    # Get bedroom count from Centanet metadata
                    meta = _CENTANET_UNIT_METADATA.get(name, {})
                    bedroom_cnt = meta.get("bedroom_cnt", 0)
                    min_area = meta.get("min_area")
                    max_area = meta.get("max_area")

                    # Build room list from metadata + AI analysis
                    ai_rooms = analysis.get("rooms", [])
                    if bedroom_cnt and not ai_rooms:
                        # AI couldn't detect rooms — use metadata
                        if bedroom_cnt == 1:
                            ai_rooms = ["開放式/1房"]
                        elif bedroom_cnt == 2:
                            ai_rooms = ["2房"]
                        elif bedroom_cnt == 3:
                            ai_rooms = ["3房"]

                    facing = analysis.get("overall_orientation", "unknown")
                    has_balcony = analysis.get("has_balcony", False)

                    # Use hardcoded orientation if available
                    from agents.building_layouts import get_orientation
                    known_facing = get_orientation(estate.id, block_num, flat_label)
                    if known_facing:
                        facing = known_facing

                    area_str = ""
                    if min_area and max_area:
                        area_str = f" ({min_area}-{max_area}sqft)"

                    print(f"    {bedroom_cnt}房{area_str}: {facing} rooms={ai_rooms} balcony={has_balcony}")
                    store_floor_plan_result(db, estate.id, block_num, flat_label,
                                           image_path, {
                        "compass_found": analysis.get("compass_found", False),
                        "compass_direction": facing,
                        "rooms": ai_rooms,
                        "has_balcony": has_balcony,
                        "overall_orientation": facing,
                    })
                    results["analyzed"] += 1
                else:
                    print(f"    Analysis failed")
                    results["errors"] += 1

            else:
                # 28Hse building-level floor plans — multi-unit analysis
                block_num = re.sub(r'[^0-9]', '', name[:3]) or "unknown"
                flat_label = source

                # Get reference layout for this block
                ref_layout = None
                if research and research.get("reference_layout", {}).get("blocks", {}).get(block_num):
                    ref_layout = research["reference_layout"]["blocks"][block_num]

                result = analyze_multi_unit(image_bytes, estate_id=estate.id, block=block_num)
                units = result.get("units", [])
                validation = result.get("validation")

                if units:
                    for u in units:
                        unit_label = u.get("unit", "?")
                        confidence = u.get("confidence", "unknown")

                        if confidence == "low":
                            print(f"    {unit_label}: SKIP (low confidence)")
                            continue

                        facing = u.get("facing", "unknown")
                        rooms = u.get("rooms", "未知")
                        balcony = u.get("has_balcony")

                        # Use hardcoded orientation if available
                        from agents.building_layouts import get_orientation
                        known_facing = get_orientation(estate.id, block_num, unit_label)
                        if known_facing:
                            facing = known_facing

                        # Cross-check with reference if available
                        ref_note = ""
                        if ref_layout:
                            expected = ref_layout.get("expected_labels", [])
                            if unit_label in expected:
                                ref_note = " ✓"
                            elif unit_label != "?":
                                ref_note = " ⚠ unexpected label"

                        print(f"    {unit_label}: {facing} {rooms} balcony={balcony}{ref_note}")
                        store_floor_plan_result(db, estate.id, block_num, unit_label,
                                               image_path, {
                            "compass_found": facing != "unknown",
                            "compass_direction": facing,
                            "rooms": [rooms] if rooms != "未知" else [],
                            "has_balcony": balcony if balcony is not None else False,
                            "overall_orientation": facing,
                        })
                        results["analyzed"] += 1

                    # Print validation summary
                    if validation:
                        if validation.get("match"):
                            print(f"    ✓ Matches known layout ({validation['expected_units']} units)")
                        else:
                            print(f"    ⚠ Mismatch: expected {validation.get('expected_units')}, got {validation.get('actual_units')}")

                    results["details"].append({
                        "estate": estate.name, "name": name,
                        "units": len(units),
                        "validation": validation,
                    })
                else:
                    print(f"    Analysis failed or no units detected")
                    results["errors"] += 1
            time.sleep(2)

    db.close()

    # Update manifest
    manifest = load_manifest()
    entry = {
        "agent": "floor_plan",
        "source": source,
        "summary": f"Analyzed {results['analyzed']} floor plans, {results['errors']} errors, {results['skipped']} skipped",
        "results": results,
    }
    manifest["changelog"].append(entry)
    save_manifest(manifest)

    print(f"\n{'='*60}")
    print(f"DONE — Analyzed: {results['analyzed']}, Errors: {results['errors']}, Skipped: {results['skipped']}")
    print(f"{'='*60}")

    return results


# ──────────────────────────────────────────────────────────────
# Combined run (28Hse + Centanet merged)
# ──────────────────────────────────────────────────────────────
def _map_centanet_to_28hse(centanet_types: list[dict], known_layout: dict) -> dict:
    """Map Centanet unit types to 28Hse unit labels using room count.

    Centanet provides: bedroom_cnt, min_area, max_area per unit type
    28Hse provides: unit labels (A-H) with known room counts per block

    Returns mapping: {centanet_name: {unit_label, block, bedroom_cnt, ...}}
    """
    mapping = {}

    blocks = known_layout.get("blocks", {})
    if not blocks:
        return mapping

    # Build reverse lookup: bedroom_cnt -> [(label, block_id, min_sqft)]
    cnt_to_labels = []
    for block_id, block_info in blocks.items():
        for label in block_info.get("unit_labels", []):
            sizes = block_info.get("unit_sizes_sqft", {})
            label_info = sizes.get(label, {})
            min_sqft = label_info.get("min", 0)
            room_type = label_info.get("type", "")

            # Determine room count from type string
            if "1房" in room_type or "開放式" in room_type:
                room_cnt = 1
            elif "2房" in room_type:
                room_cnt = 2
            elif "3房" in room_type:
                room_cnt = 3
            elif "4房" in room_type:
                room_cnt = 4
            else:
                # Fallback to area-based estimation
                if min_sqft < 360:
                    room_cnt = 1
                elif min_sqft < 500:
                    room_cnt = 2
                elif min_sqft < 650:
                    room_cnt = 3
                else:
                    room_cnt = 4

            cnt_to_labels.append({
                "label": label,
                "block": block_id,
                "min_sqft": min_sqft,
                "room_cnt": room_cnt,
            })

    # Match each Centanet type to a 28Hse unit label
    for ct in centanet_types:
        name = ct["name"]
        bedroom_cnt = ct.get("bedroom_cnt", 0)
        min_area = ct.get("min_area", 0)

        candidates = [c for c in cnt_to_labels if c["room_cnt"] == bedroom_cnt]
        if not candidates:
            mapping[name] = {"unit_label": "?", "block": "unknown", "match": False}
            continue

        # Find best match by area
        best = None
        best_diff = float("inf")
        for c in candidates:
            diff = abs(c["min_sqft"] - min_area) if min_area else 0
            if diff < best_diff:
                best_diff = diff
                best = c

        if best:
            mapping[name] = {
                "unit_label": best["label"],
                "block": best["block"],
                "match": True,
                "area_diff_sqft": best_diff,
            }
        else:
            mapping[name] = {"unit_label": "?", "block": "unknown", "match": False}

    return mapping


def run_combined(estate_ids: list[int] | None = None, force: bool = False,
                 max_per_estate: int = 10) -> dict:
    """Combined run: fetch from both 28Hse and Centanet, merge results.

    28Hse provides: room types per unit (A-H mapping), building coverage
    Centanet provides: balcony detection, area range, bedroom count metadata

    Merged result: best room type from 28Hse + balcony/area from Centanet.
    """
    from src.database.db import init_db, SessionLocal
    from src.database.models import Estate, FloorPlan
    from agents.building_layouts import KNOWN_LAYOUTS

    print("=" * 60)
    print("FLOOR PLAN AGENT — COMBINED (28Hse + Centanet)")
    print(f"Force: {force} | Max per estate: {max_per_estate}")
    print("=" * 60)

    print(f"Model: {MODEL} via {ZEN_URL}")

    init_db()
    db = SessionLocal()

    if estate_ids:
        estates = db.query(Estate).filter(Estate.id.in_(estate_ids)).all()
    else:
        estates = db.query(Estate).filter(Estate.is_group == False).all()

    results = {"analyzed": 0, "errors": 0, "skipped": 0, "mismatches": [], "details": []}

    for estate in estates:
        print(f"\n{'='*60}")
        print(f"[{estate.name}]")
        print(f"{'='*60}")

        slug = ESTATE_28HSE_SLUGS.get(estate.id)

        # ─── Step 1: Fetch 28Hse building-level plans ───
        print(f"\n  Step 1: Fetching 28Hse building-level plans...")
        hse_floor_plans = {}  # {block: {unit_label: {rooms, facing, balcony}}}
        hse_image_paths = {}  # {block: image_path}

        if slug:
            fp_urls = fetch_floor_plan_urls_from_28hse(slug)
            if fp_urls:
                # Map sequential URLs to actual block IDs
                # 嘉匯 has blocks 1,2,3,5,6,7,8,9 (no 4)
                known_blocks = list(KNOWN_LAYOUTS.get(estate.id, {}).get("blocks", {}).keys())
                if not known_blocks:
                    known_blocks = [str(i) for i in range(1, len(fp_urls) + 1)]

                print(f"  Found {len(fp_urls)} 28Hse floor plans → mapping to blocks {known_blocks}")
                for i, url in enumerate(fp_urls[:max_per_estate]):
                    block_num = known_blocks[i] if i < len(known_blocks) else f"unknown_{i}"

                    image_path = download_floor_plan(url, estate.id, f"block_{block_num}", "28hse")
                    if not image_path:
                        continue

                    hse_image_paths[block_num] = image_path
                    with open(image_path, "rb") as f:
                        image_bytes = f.read()

                    result = analyze_multi_unit(image_bytes, estate_id=estate.id, block=block_num)
                    units = result.get("units", [])

                    hse_floor_plans[block_num] = {}
                    for u in units:
                        label = u.get("unit", "?")
                        hse_floor_plans[block_num][label] = {
                            "rooms": u.get("rooms", "未知"),
                            "facing": u.get("facing", "unknown"),
                            "balcony": u.get("has_balcony"),
                            "room_windows": u.get("room_windows", []),
                        }
                    print(f"    Block {block_num}: {len(units)} units analyzed")
                    time.sleep(2)
            else:
                print(f"  No 28Hse floor plan images found")
        else:
            print(f"  No 28Hse slug mapping")

        # ─── Step 2: Fetch Centanet unit-type metadata via API ───
        print(f"\n  Step 2: Fetching Centanet unit-type metadata via API...")
        centanet_types = []  # list of {name, bedroom_cnt, min_area, max_area, url}
        centanet_images = {}  # {name: image_path}

        fp_urls = fetch_floor_plan_urls_from_centanet(estate.id)
        if fp_urls:
            print(f"  Found {len(fp_urls)} Centanet unit types:")
            for name, url in fp_urls:
                meta = _CENTANET_UNIT_METADATA.get(name, {})
                ct = {"name": name, "url": url, **meta}
                centanet_types.append(ct)

                area_str = ""
                if meta.get("min_area") and meta.get("max_area"):
                    area_str = f" ({meta['min_area']}-{meta['max_area']}sqft)"
                print(f"    {name}: {meta.get('bedroom_cnt', '?')}房{area_str}")

                # Download Centanet image for balcony detection
                img_path = download_floor_plan(url, estate.id, name, "centanet")
                if img_path:
                    centanet_images[name] = img_path
        else:
            print(f"  No Centanet unit types found")

        # ─── Step 3: Analyze Centanet images for balcony detection ───
        print(f"\n  Step 3: Analyzing Centanet images for balcony detection...")
        centanet_analysis = {}  # {name: {balcony, facing}}
        for name, img_path in centanet_images.items():
            analysis = analyze_single_unit(img_path)
            if analysis:
                centanet_analysis[name] = {
                    "balcony": analysis.get("has_balcony", False),
                    "facing": analysis.get("overall_orientation", "unknown"),
                    "rooms": analysis.get("rooms", []),
                }
                print(f"    {name}: balcony={analysis.get('has_balcony')} facing={analysis.get('overall_orientation')}")
            time.sleep(2)

        # ─── Step 4: Merge results ───
        print(f"\n  Step 4: Merging results...")

        # Build mapping: Centanet unit type -> 28Hse unit label
        known_layout = KNOWN_LAYOUTS.get(estate.id, {})
        type_mapping = _map_centanet_to_28hse(centanet_types, known_layout)

        # For each 28Hse block/unit, merge with Centanet data
        mismatches = []

        for block_num, units in hse_floor_plans.items():
            used_centanet = set()  # Reset per block — each block gets its own matches

            for unit_label, hse_data in units.items():
                # Find matching Centanet type by room count + area
                matched_ct = None
                matched_name = None

                # Get ground truth room count for this unit from known layout
                ground_truth_rooms = None
                block_info = known_layout.get("blocks", {}).get(block_num, {})
                unit_sizes = block_info.get("unit_sizes_sqft", {})
                unit_info = unit_sizes.get(unit_label, {})
                ground_truth_type = unit_info.get("type", "")
                ground_truth_min = unit_info.get("min", 0)

                if "1房" in ground_truth_type or "開放式" in ground_truth_type:
                    ground_truth_rooms = 1
                elif "2房" in ground_truth_type:
                    ground_truth_rooms = 2
                elif "3房" in ground_truth_type:
                    ground_truth_rooms = 3
                elif "4房" in ground_truth_type:
                    ground_truth_rooms = 4

                # Find Centanet type with matching bedroom count
                if ground_truth_rooms:
                    for ct in centanet_types:
                        if ct["name"] in used_centanet:
                            continue
                        if ct.get("bedroom_cnt") == ground_truth_rooms:
                            matched_ct = ct
                            matched_name = ct["name"]
                            used_centanet.add(matched_name)
                            break

                # Build merged data — use ground truth rooms, not AI-detected
                rooms = ground_truth_type if ground_truth_type else hse_data.get("rooms", "未知")
                facing = hse_data.get("facing", "unknown")
                balcony = hse_data.get("balcony")
                min_area = None
                max_area = None

                if matched_ct:
                    min_area = matched_ct.get("min_area")
                    max_area = matched_ct.get("max_area")

                    # Get balcony from Centanet analysis (more reliable)
                    ct_analysis = centanet_analysis.get(matched_name, {})
                    if ct_analysis.get("balcony") is not None:
                        balcony = ct_analysis["balcony"]

                # Store merged result
                image_path = hse_image_paths.get(block_num, "")
                merged_rooms = [rooms] if rooms and rooms != "未知" else []
                area_str = ""
                if min_area and max_area:
                    area_str = f" {min_area}-{max_area}sqft"
                match_note = f" ← {matched_name}" if matched_ct else ""

                print(f"    {block_num}/{unit_label}: {rooms} {facing} balcony={balcony}{area_str}{match_note}")

                # Use hardcoded orientation first, then Centanet compass as fallback
                final_facing = facing
                room_windows = hse_data.get("room_windows", [])

                # Priority 1: Known orientation from building_layouts
                from agents.building_layouts import get_orientation
                known_facing = get_orientation(estate.id, block_num, unit_label)
                if known_facing:
                    final_facing = known_facing

                # Priority 2: Centanet compass (if block-level is unknown)
                if (not final_facing or final_facing == "unknown") and matched_ct:
                    ct_analysis = centanet_analysis.get(matched_name, {})
                    if ct_analysis.get("facing") and ct_analysis["facing"] != "unknown":
                        final_facing = ct_analysis["facing"]

                store_floor_plan_result(db, estate.id, block_num, unit_label,
                                       image_path, {
                    "compass_found": final_facing != "unknown",
                    "compass_direction": final_facing,
                    "rooms": merged_rooms,
                    "room_windows": room_windows,
                    "has_balcony": balcony if balcony is not None else False,
                    "overall_orientation": final_facing,
                }, min_area=min_area, max_area=max_area,
                   bedroom_category=rooms if rooms and rooms != "未知" else None,
                   matched_centanet_type=matched_name)
                results["analyzed"] += 1

        # Report mismatches
        if mismatches:
            print(f"\n  ⚠ MISMATCHES FOUND ({len(mismatches)}):")
            for m in mismatches:
                print(f"    Block {m['block']}/{m['unit']}: 28Hse={m['28hse_count']}房 vs Centanet={m['centanet_count']}房")
            results["mismatches"] = mismatches

        # Store Centanet-only unit types that didn't map to 28Hse
        for ct in centanet_types:
            name = ct["name"]
            if name not in used_centanet:
                ct_analysis = centanet_analysis.get(name, {})
                img_path = centanet_images.get(name, "")
                bedroom_cnt = ct.get("bedroom_cnt", 0)
                min_area = ct.get("min_area")
                max_area = ct.get("max_area")

                room_label = f"{bedroom_cnt}房" if bedroom_cnt else "未知"
                area_str = f" {min_area}-{max_area}sqft" if min_area and max_area else ""

                print(f"    [centanet-only] {name}: {room_label}{area_str}")
                store_floor_plan_result(db, estate.id, "centanet", name,
                                       img_path, {
                    "compass_found": ct_analysis.get("facing", "unknown") != "unknown",
                    "compass_direction": ct_analysis.get("facing", "unknown"),
                    "rooms": [room_label],
                    "has_balcony": ct_analysis.get("balcony", False),
                    "overall_orientation": ct_analysis.get("facing", "unknown"),
                }, min_area=min_area, max_area=max_area,
                   bedroom_category=room_label)
                results["analyzed"] += 1

        results["details"].append({
            "estate": estate.name,
            "hse_blocks": len(hse_floor_plans),
            "centanet_types": len(centanet_types),
            "mismatches": len(mismatches),
        })

    db.close()

    # Update manifest
    manifest = load_manifest()
    entry = {
        "agent": "floor_plan",
        "source": "combined",
        "summary": f"Analyzed {results['analyzed']} floor plans, {results['errors']} errors, {len(results['mismatches'])} mismatches",
        "results": results,
    }
    manifest["changelog"].append(entry)
    save_manifest(manifest)

    print(f"\n{'='*60}")
    print(f"DONE — Analyzed: {results['analyzed']}, Errors: {results['errors']}, Mismatches: {len(results['mismatches'])}")
    print(f"{'='*60}")

    return results


def load_manifest() -> dict:
    with open(MANIFEST_PATH, encoding="utf-8") as f:
        return json.load(f)


def save_manifest(manifest: dict):
    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Floor Plan Agent")
    parser.add_argument("estate_ids", nargs="*", type=int, help="Estate IDs to analyze")
    parser.add_argument("--source", choices=["28hse", "centanet", "combined"], default="28hse",
                       help="Floor plan source (default: 28hse)")
    parser.add_argument("--force", action="store_true", help="Re-analyze even if already done")
    parser.add_argument("--max", type=int, default=5, help="Max floor plans per estate")
    args = parser.parse_args()

    if args.source == "combined":
        run_combined(
            estate_ids=args.estate_ids if args.estate_ids else None,
            force=args.force,
            max_per_estate=args.max,
        )
    else:
        run(
            estate_ids=args.estate_ids if args.estate_ids else None,
            source=args.source,
            force=args.force,
            max_per_estate=args.max,
        )
