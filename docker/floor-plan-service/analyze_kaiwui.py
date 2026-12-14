"""
嘉匯全平面圖分析 + Dashboard — Windows 全自動
用法: uv run --with Pillow --with httpx analyze_kaiwui.py
結果: kaiwui_report.json + kaiwui_dashboard.html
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

# Force UTF-8 output on Windows
sys.stdout.reconfigure(encoding='utf-8')

OLLAMA_URL = "http://localhost:11434"
MODEL = "llava:7b"
ESTATE_SLUG = "嘉匯-22114"
OUTPUT_DIR = Path(__file__).parent

PROMPT = """This is a Hong Kong apartment floor plan.

Return ONLY a JSON object, no markdown fences:
{"facing": "南", "rooms": ["客廳", "主人房", "睡房", "廚房", "廁所"], "has_balcony": true}"""


def compress(img_bytes, max_size=600, quality=75):
    img = Image.open(io.BytesIO(img_bytes))
    img.thumbnail((max_size, max_size), Image.LANCZOS)
    if img.mode == "RGBA":
        img = img.convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality)
    return base64.b64encode(buf.getvalue()).decode()


def extract_urls(html):
    pattern = r'https://i1\.28hse\.com/estate_data/[^"]*FLOOR[^"]*_large\.jpg'
    urls = re.findall(pattern, html)
    return list(dict.fromkeys(urls))


def extract_name(html, url):
    escaped = re.escape(url.replace("/", "\\/"))
    match = re.search(rf'"url":"{escaped}","name":"([^"]+)"', html)
    if match:
        try:
            return match.group(1).encode().decode('unicode_escape')
        except:
            return match.group(1)
    return ""


def analyze(image_b64):
    resp = httpx.post(
        f"{OLLAMA_URL}/api/generate",
        json={
            "model": MODEL,
            "prompt": PROMPT,
            "images": [image_b64],
            "stream": False,
            "options": {"temperature": 0.1, "num_predict": 200},
        },
        timeout=120,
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
        m = re.search(r'\{[^{}]*\}', raw)
        if m:
            return json.loads(m.group())
        raise ValueError(f"Parse error: {raw}")


def generate_dashboard(report, output_path):
    """Generate HTML dashboard from analysis report."""
    summary = report["summary"]
    directions = summary["directions"]
    room_patterns = summary["room_patterns"]
    results = report["results"]
    successful = [r for r in results if r["success"]]

    # Direction chart data
    dir_labels = json.dumps(list(directions.keys()), ensure_ascii=False)
    dir_values = json.dumps(list(directions.values()))

    # Room pattern chart data
    rp_labels = json.dumps([k[:20] + "..." if len(k) > 20 else k for k in room_patterns.keys()], ensure_ascii=False)
    rp_values = json.dumps(list(room_patterns.values()))

    # Per-block summary
    blocks = {}
    for r in successful:
        name = r.get("name", "")
        block_match = re.search(r'(\d+)座', name)
        if block_match:
            block = block_match.group(1) + "座"
            if block not in blocks:
                blocks[block] = {"directions": {}, "count": 0}
            blocks[block]["count"] += 1
            d = r.get("facing", "?")
            blocks[block]["directions"][d] = blocks[block]["directions"].get(d, 0) + 1

    block_rows = ""
    for b in sorted(blocks.keys()):
        info = blocks[b]
        dir_str = ", ".join(f"{k}:{v}" for k, v in info["directions"].items())
        block_rows += f'<tr><td>{b}</td><td>{info["count"]}</td><td>{dir_str}</td></tr>\n'

    html = f"""<!DOCTYPE html>
<html lang="zh-HK">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>嘉匯 平面圖分析報告</title>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4"></script>
<style>
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  body {{ font-family: -apple-system, 'PingFang SC', sans-serif; background: #0f172a; color: #e2e8f0; padding: 2rem; }}
  .container {{ max-width: 1200px; margin: 0 auto; }}
  h1 {{ font-size: 2rem; margin-bottom: 0.5rem; color: #f8fafc; }}
  .subtitle {{ color: #94a3b8; margin-bottom: 2rem; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.5rem; margin-bottom: 2rem; }}
  .card {{ background: #1e293b; border-radius: 16px; padding: 1.5rem; border: 1px solid #334155; }}
  .card h2 {{ font-size: 1rem; color: #94a3b8; margin-bottom: 1rem; }}
  .stat {{ font-size: 2.5rem; font-weight: bold; color: #818cf8; }}
  .stat-label {{ font-size: 0.875rem; color: #64748b; }}
  table {{ width: 100%; border-collapse: collapse; }}
  th, td {{ padding: 0.75rem; text-align: left; border-bottom: 1px solid #334155; }}
  th {{ color: #94a3b8; font-size: 0.75rem; text-transform: uppercase; }}
  .badge {{ display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 0.75rem; }}
  .badge-s {{ background: #dc262620; color: #f87171; }}
  .badge-n {{ background: #2563eb20; color: #60a5fa; }}
  .badge-e {{ background: #d9770620; color: #fbbf24; }}
  .badge-w {{ background: #7c3aed20; color: #a78bfa; }}
  canvas {{ max-height: 300px; }}
</style>
</head>
<body>
<div class="container">
  <h1>嘉匯 平面圖分析報告</h1>
  <p class="subtitle">28Hse ID: {report["estate_28hse_slug"]} | 分析時間: {report["analyzed_at"]} | AI: Ollama + LLaVA 7B</p>

  <div class="grid">
    <div class="card">
      <h2>總分析</h2>
      <div class="stat">{report["successful"]}/{report["total"]}</div>
      <div class="stat-label">張平面圖成功分析</div>
    </div>
    <div class="card">
      <h2>朝向分佈</h2>
      <canvas id="dirChart"></canvas>
    </div>
    <div class="card">
      <h2>間隔パターン</h2>
      <canvas id="roomChart"></canvas>
    </div>
    <div class="card">
      <h2>露台</h2>
      <div class="stat">{summary["balcony_count"]}/{report["successful"]}</div>
      <div class="stat-label">張有露台 ({summary["balcony_count"]*100//max(report["successful"],1)}%)</div>
    </div>
  </div>

  <div class="card" style="margin-bottom: 2rem;">
    <h2>各座分佈</h2>
    <table>
      <thead><tr><th>座數</th><th>平面圖數</th><th>朝向</th></tr></thead>
      <tbody>{block_rows}</tbody>
    </table>
  </div>

  <div class="card">
    <h2>各張分析結果</h2>
    <table>
      <thead><tr><th>名稱</th><th>朝向</th><th>房間</th><th>露台</th></tr></thead>
      <tbody>
"""

    for r in successful:
        facing = r.get("facing", "?")
        rooms = ", ".join(r.get("rooms", []))
        balcony = "有" if r.get("has_balcony") else "無"
        name = r.get("name", "?")
        html += f'        <tr><td>{name}</td><td>{facing}</td><td>{rooms}</td><td>{balcony}</td></tr>\n'

    html += f"""      </tbody>
    </table>
  </div>
</div>

<script>
new Chart(document.getElementById('dirChart'), {{
  type: 'doughnut',
  data: {{
    labels: {dir_labels},
    datasets: [{{ data: {dir_values}, backgroundColor: ['#f87171','#60a5fa','#fbbf24','#a78bfa','#34d399','#fb923c','#e879f9','#38bdf8'] }}]
  }},
  options: {{ plugins: {{ legend: {{ labels: {{ color: '#94a3b8' }} }} }} }}
}});

new Chart(document.getElementById('roomChart'), {{
  type: 'bar',
  data: {{
    labels: {rp_labels},
    datasets: [{{ data: {rp_values}, backgroundColor: '#818cf8' }}]
  }},
  options: {{
    indexAxis: 'y',
    plugins: {{ legend: {{ display: false }} }},
    scales: {{
      x: {{ ticks: {{ color: '#94a3b8' }}, grid: {{ color: '#334155' }} }},
      y: {{ ticks: {{ color: '#94a3b8' }}, grid: {{ display: false }} }}
    }}
  }}
}});
</script>
</body>
</html>"""

    output_path.write_text(html, encoding="utf-8")


def main():
    print("=" * 60)
    print("  嘉匯 平面圖全分析 (自動版)")
    print("=" * 60)

    # 1. Fetch page
    print("\n[1/3] 抓取 28Hse 頁面...")
    url = f"https://www.28hse.com/estate/detail/{ESTATE_SLUG}"
    resp = httpx.get(url, timeout=30, follow_redirects=True, headers={
        "User-Agent": "Mozilla/5.0 Chrome/120.0"
    })
    resp.raise_for_status()
    html = resp.text

    urls = extract_urls(html)
    print(f"  搵到 {len(urls)} 張平面圖")

    if not urls:
        print("  冇搵到平面圖，退出")
        return

    # 2. Analyze each
    print(f"\n[2/3] 開始分析...")
    results = []
    for i, fp_url in enumerate(urls):
        name = extract_name(html, fp_url)
        print(f"  [{i+1}/{len(urls)}] {name}", end=" ", flush=True)

        # Download
        try:
            img_resp = httpx.get(fp_url, timeout=30, follow_redirects=True)
            img_resp.raise_for_status()
        except Exception as e:
            print(f"FAIL download: {e}")
            results.append({"name": name, "url": fp_url, "success": False, "error": str(e)})
            continue

        # Compress + analyze
        try:
            image_b64 = compress(img_resp.content)
            t0 = time.time()
            parsed = analyze(image_b64)
            elapsed = time.time() - t0
            facing = parsed.get("facing", "")
            rooms = parsed.get("rooms", [])
            balcony = parsed.get("has_balcony", False)
            print(f"OK {elapsed:.0f}s [{facing}] [{', '.join(rooms)}]")
            results.append({
                "name": name, "url": fp_url, "success": True,
                "facing": facing, "rooms": rooms, "has_balcony": balcony,
            })
        except Exception as e:
            print(f"FAIL: {e}")
            results.append({"name": name, "url": fp_url, "success": False, "error": str(e)})

        time.sleep(1)

    # 3. Build report
    print(f"\n[3/3] 生成報告...")
    successful = [r for r in results if r["success"]]

    directions = {}
    for r in successful:
        d = r["facing"]
        directions[d] = directions.get(d, 0) + 1

    room_patterns = {}
    for r in successful:
        key = ", ".join(sorted(r["rooms"]))
        room_patterns[key] = room_patterns.get(key, 0) + 1

    balcony_count = sum(1 for r in successful if r["has_balcony"])

    report = {
        "estate": "嘉匯",
        "estate_28hse_slug": ESTATE_SLUG,
        "analyzed_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "total": len(results),
        "successful": len(successful),
        "summary": {
            "directions": directions,
            "room_patterns": room_patterns,
            "balcony_count": balcony_count,
        },
        "results": results,
    }

    # Save JSON
    json_path = OUTPUT_DIR / "kaiwui_report.json"
    json_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"  JSON: {json_path}")

    # Generate dashboard
    html_path = OUTPUT_DIR / "kaiwui_dashboard.html"
    generate_dashboard(report, html_path)
    print(f"  Dashboard: {html_path}")

    # Print summary
    print(f"\n{'=' * 60}")
    print(f"  嘉匯 分析完成!")
    print(f"  成功: {len(successful)}/{len(results)}")
    print(f"  朝向: {directions}")
    print(f"  露台: {balcony_count}/{len(successful)}")
    print(f"{'=' * 60}")
    print(f"\n打開 dashboard: {html_path}")


if __name__ == "__main__":
    main()
