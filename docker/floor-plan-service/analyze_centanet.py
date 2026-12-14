"""
嘉匯 中原戶型圖全分析 — 自動分單位
連接 Windows Ollama (192.168.65.254:11434)
"""

import base64
import io
import json
import re
import sys
import time
import httpx
from pathlib import Path
from PIL import Image

sys.stdout.reconfigure(encoding='utf-8')

OLLAMA_URL = "http://192.168.65.254:11434"
MODEL = "llava:7b"
OUTPUT_DIR = Path("/workspace/House/data/floor_plans")

# Centanet floor plan URLs for 嘉匯
FLOOR_PLAN_URLS = [
    ("彩色全層圖 (有單位標籤)", "https://hkcdn.centanet.com/imgresize/floorplan/201906/11cpal00120578VFPMPSTU.png"),
    ("Tower 1&2 平面圖", "https://hkcdn.centanet.com/imgresize/floorplan/newFP/202109/45305_2000_Centaline.png"),
    ("Tower 3&5 平面圖", "https://hkcdn.centanet.com/imgresize/floorplan/newFP/202109/45306_2000_Centaline.png"),
    ("Tower 6&7 平面圖", "https://hkcdn.centanet.com/imgresize/floorplan/newFP/202109/44532_2000_Centaline.png"),
    ("Tower 8&9 平面圖", "https://hkcdn.centanet.com/imgresize/floorplan/newFP/202109/45307_2000_Centaline.png"),
]

PROMPT = """Count every unit on this floor plan. Each unit has a room layout with windows and doors.

For each unit, tell me:
- The letter label (A, B, C, D, E, F, G, H etc) as printed on the plan
- How many rooms you see (1房/2房/3房/4房)
- Is there a balcony? (true/false)
- Compass direction if visible (N/S/E/W)

Rules:
- Use EXACTLY what is printed on the floor plan for labels
- If labels are not visible, use "?"
- Do NOT guess areas/sizes
- Prefer "unknown" over guessing for facing direction

Return ONLY a JSON array:
[{"unit": "A", "rooms": "2房", "balcony": true, "facing": "unknown"}]

List ALL units you can see."""


def compress(img_bytes, max_size=800, quality=80):
    img = Image.open(io.BytesIO(img_bytes))
    img.thumbnail((max_size, max_size), Image.LANCZOS)
    if img.mode == "RGBA":
        img = img.convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality)
    return base64.b64encode(buf.getvalue()).decode()


def analyze(image_b64):
    resp = httpx.post(
        f"{OLLAMA_URL}/api/generate",
        json={
            "model": MODEL,
            "prompt": PROMPT,
            "images": [image_b64],
            "stream": False,
            "options": {"temperature": 0.1, "num_predict": 600},
        },
        timeout=180,
    )
    resp.raise_for_status()
    raw = resp.json().get("response", "").strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1]
        if raw.endswith("```"):
            raw = raw[:-3]
        raw = raw.strip()
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        m = re.search(r'\[[\s\S]*\]', raw)
        if m:
            return json.loads(m.group())
        raise ValueError(f"Parse error: {raw[:300]}")


def main():
    print("=" * 60)
    print("  嘉匯 中原戶型圖分析 (全自動)")
    print("=" * 60)

    # Check Ollama
    try:
        resp = httpx.get(f"{OLLAMA_URL}/api/tags", timeout=5)
        models = resp.json().get("models", [])
        print(f"  Ollama OK — {[m['name'] for m in models]}")
    except Exception as e:
        print(f"  ERROR: Cannot reach Ollama at {OLLAMA_URL}: {e}")
        return

    all_results = []

    for i, (desc, url) in enumerate(FLOOR_PLAN_URLS):
        print(f"\n[{i+1}/{len(FLOOR_PLAN_URLS)}] {desc}")
        print(f"  URL: {url.split('/')[-1]}")

        # Download
        try:
            resp = httpx.get(url, timeout=30, follow_redirects=True)
            resp.raise_for_status()
            print(f"  Downloaded: {len(resp.content)//1024}KB")
        except Exception as e:
            print(f"  FAIL download: {e}")
            all_results.append({"desc": desc, "url": url, "success": False, "error": str(e)})
            continue

        # Analyze
        try:
            image_b64 = compress(resp.content)
            t0 = time.time()
            units = analyze(image_b64)
            elapsed = time.time() - t0
            print(f"  Analyzed in {elapsed:.0f}s — {len(units)} units:")
            for u in units:
                unit = u.get("unit", "?")
                facing = u.get("facing", "?")
                rooms = u.get("rooms", "?")
                balcony = "✓" if u.get("has_balcony") else "✗"
                area = u.get("area_sqft", "?")
                print(f"    {unit:>5}: {facing:>3} {rooms} balcony={balcony} area={area}sqft")
            all_results.append({"desc": desc, "url": url, "success": True, "units": units})
        except Exception as e:
            print(f"  FAIL: {e}")
            all_results.append({"desc": desc, "url": url, "success": False, "error": str(e)})

        time.sleep(2)

    # Summary
    print(f"\n{'=' * 60}")
    print("  SUMMARY")
    print("=" * 60)

    all_units = []
    for r in all_results:
        if r["success"]:
            all_units.extend(r["units"])

    directions = {}
    room_types = {}
    balcony_count = 0

    for u in all_units:
        d = u.get("facing", "?")
        directions[d] = directions.get(d, 0) + 1
        rt = u.get("rooms", "?")
        room_types[rt] = room_types.get(rt, 0) + 1
        if u.get("has_balcony"):
            balcony_count += 1

    print(f"  Total units analyzed: {len(all_units)}")
    print(f"  Directions: {json.dumps(directions, ensure_ascii=False)}")
    print(f"  Room types: {json.dumps(room_types, ensure_ascii=False)}")
    print(f"  With balcony: {balcony_count}/{len(all_units)}")
    print("=" * 60)

    # Save
    output = {
        "estate": "嘉匯",
        "analyzed_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "total_units": len(all_units),
        "summary": {"directions": directions, "room_types": room_types, "balcony_count": balcony_count},
        "results": all_results,
    }
    out_path = OUTPUT_DIR / "centanet_report.json"
    out_path.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nReport saved: {out_path}")


if __name__ == "__main__":
    main()
