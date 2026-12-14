import csv
import os
import re
import time
import httpx
from bs4 import BeautifulSoup

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "data")

ESTATES = {
    1: {"name": "美孚新邨", "hse_id": 2520, "avg_psf": 10777},
    2: {"name": "太古城", "hse_id": 1140, "avg_psf": 15500},
    3: {"name": "沙田第一城", "hse_id": 4080, "avg_psf": 11500},
    4: {"name": "嘉湖山莊", "hse_id": 4390, "avg_psf": 8146},
    5: {"name": "昇悅居", "hse_id": 2510, "avg_psf": 16300},
    6: {"name": "宇晴軒", "hse_id": 2450, "avg_psf": 17430},
    7: {"name": "泓景臺", "hse_id": 2451, "avg_psf": 14883},
    8: {"name": "碧海藍天", "hse_id": 2380, "avg_psf": 17158},
    201: {"name": "OASIS KAI TAK", "hse_id": 22370, "avg_psf": 21617},
    202: {"name": "啟德1號", "hse_ids": [8908, 23592], "avg_psf": 20511},
    203: {"name": "龍譽", "hse_id": 22198, "avg_psf": 20305},
    204: {"name": "嘉匯", "hse_id": 22114, "avg_psf": 20738},
    205: {"name": "天寰", "hse_id": 22279, "avg_psf": 19751},
    206: {"name": "天璽天", "hse_id": 28097, "avg_psf": 32255},
    207: {"name": "柏蔚森", "hse_id": 29007, "avg_psf": 22410},
    208: {"name": "煥然壹居", "hse_id": 25803, "avg_psf": 16500},
    209: {"name": "啟朗苑", "hse_id": 26189, "avg_psf": 13000},
    210: {"name": "啟盈苑", "hse_id": 34054, "avg_psf": 0},
    211: {"name": "The Henley", "hse_id": 28098, "avg_psf": 26000},
    212: {"name": "Henley Park", "hse_id": 28263, "avg_psf": 20500},
    213: {"name": "MONACO", "hse_ids": [33699, 27918], "avg_psf": 22500},
    214: {"name": "嘉峯匯", "hse_id": 23618, "avg_psf": 21000},
    215: {"name": "尚珒溋", "hse_id": 23150, "avg_psf": 24000},
    216: {"name": "啟陽苑", "hse_id": None, "avg_psf": 0},
    217: {"name": "維港1號", "hse_id": 23685, "avg_psf": 21000},
    218: {"name": "Miami Quay I", "hse_id": 24105, "avg_psf": 24000},
    219: {"name": "啟德海灣", "hse_id": 28390, "avg_psf": 22000},
    220: {"name": "澐璟", "hse_id": 27300, "avg_psf": 25000},
    221: {"name": "天瀧", "hse_id": 28058, "avg_psf": 30000},
    222: {"name": "天璽海", "hse_id": 28095, "avg_psf": 35000},
    223: {"name": "Double Coast", "hse_id": 32878, "avg_psf": 20000},
    224: {"name": "維港雙鑽", "hse_id": 29122, "avg_psf": 22000},
    225: {"name": "維港灣畔", "hse_id": 33312, "avg_psf": 23000},
    301: {"name": "港景峰", "hse_id": 2950, "avg_psf": 23530},
    302: {"name": "凱旋門", "hse_id": 2580, "avg_psf": 32000},
    303: {"name": "港灣豪庭", "hse_id": 2564, "avg_psf": 17000},
    401: {"name": "柏景灣", "hse_id": 2560, "avg_psf": 21800},
    402: {"name": "維港灣", "hse_id": 2562, "avg_psf": 23000},
    403: {"name": "帝峰皇殿", "hse_id": 5556, "avg_psf": 22700},
}

HSE_SLUGS = {
    22370: "Oasis-Kai-Tak",
    22279: "victoria-skye",
    28097: "cullinan-sky",
    8908: "啟德1號-I",
    23592: "啟德1號-II",
    25803: "煥然壹居",
    26189: "啟朗苑",
    34054: "啟盈苑",
    28098: "The-Henley",
    28263: "Henley-Park",
    33699: "Monaco",
    27918: "Monaco-One",
    23618: "嘉峯匯",
    23150: "尚珒溋",
    23685: "維港1號",
    24105: "Miami-Quay-I",
    28390: "啟德海灣",
    27300: "澐璟",
    28058: "天瀧",
    28095: "天璽海",
    32878: "Double-Coast",
    29122: "維港雙鑽",
    33312: "維港灣畔",
}

FULL_MAX_PAGES = 65
UPDATE_MAX_PAGES = 5
TARGET_MAX_PAGES = 15


def _parse_price(text: str) -> int | None:
    text = text.strip().replace(",", "")
    m = re.search(r"\$([\d.]+)\s*萬", text)
    if m:
        return int(float(m.group(1)) * 10000)
    m = re.search(r"\$([\d.]+)\s*元", text)
    if m:
        return int(float(m.group(1)))
    return None


def _parse_area(text: str) -> int | None:
    m = re.search(r"實(\d+)呎", text)
    if m:
        return int(m.group(1))
    return None


def _parse_rooms(text: str) -> str:
    if "3房" in text or "三房" in text:
        return "3房"
    if "2房" in text or "兩房" in text:
        return "2房"
    if "1房" in text or "一房" in text:
        return "1房"
    if "開放式" in text or "Studio" in text:
        return "開放式"
    return ""


def _parse_floor(text: str) -> str:
    m = re.search(r"(\d+)樓", text)
    if m:
        return f"{m.group(1)}樓"
    if "高層" in text:
        return "高層"
    if "中層" in text:
        return "中層"
    if "低層" in text:
        return "低層"
    return ""


def _parse_page(soup: BeautifulSoup, estate_id: int) -> list[dict]:
    txns = []
    for table in soup.find_all("table"):
        headers = [th.get_text(strip=True) for th in table.find_all("th")]
        if "成交價錢" not in headers and "成交價" not in " ".join(headers):
            continue

        for row in table.find_all("tr"):
            cols = row.find_all("td")
            if len(cols) < 3:
                continue

            addr_col = cols[0].get_text(strip=True)
            if not re.search(r"\d{4}-\d{2}-\d{2}", addr_col):
                continue

            date_match = re.search(r"(\d{4}-\d{2}-\d{2})", addr_col)
            date = date_match.group(1) if date_match else ""

            block_match = re.search(r"([A-Z]?\d+[A-Z]?)座", addr_col)
            block = f"{block_match.group(1)}座" if block_match else ""

            flat_match = re.search(r"([A-Z])室", addr_col)
            flat = flat_match.group(1) if flat_match else ""

            phase_match = re.search(r"(\d+[A-Z]?)期", addr_col)
            phase = f"第{phase_match.group(1)}期" if phase_match else ""

            rooms = _parse_rooms(addr_col)
            floor_desc = _parse_floor(addr_col)

            area_col = cols[1].get_text(strip=True) if len(cols) > 1 else ""
            area = _parse_area(area_col)

            price_col = cols[2].get_text(strip=True) if len(cols) > 2 else ""
            price = _parse_price(price_col)

            psf = 0
            psf_match = re.search(r"@([\d,]+)", price_col.replace(",", ""))
            if psf_match:
                psf = int(psf_match.group(1).replace(",", ""))

            if not price or not area:
                continue

            txns.append({
                "estate_id": estate_id,
                "date": date,
                "phase": phase,
                "block": block,
                "floor": floor_desc,
                "flat": flat,
                "rooms": rooms,
                "area_sqft": area,
                "price": price,
                "price_per_sqft": psf if psf > 0 else round(price / area),
                "source": "28hse",
            })
        break
    return txns


def _estate_hse_ids(estate: dict) -> list[int]:
    if estate.get("hse_ids"):
        return estate["hse_ids"]
    if estate.get("hse_id"):
        return [estate["hse_id"]]
    return []

def _scrape_estate(estate_id: int, hse_id: int, name: str, max_pages: int) -> list[dict]:
    slug = HSE_SLUGS.get(hse_id, name)
    base_url = f"https://www.28hse.com/estate/detail/{slug}-{hse_id}/transaction"
    all_txns = []
    client = httpx.Client(timeout=15, follow_redirects=True, verify=False)
    hdrs = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8",
    }

    for page in range(1, max_pages + 1):
        url = base_url if page == 1 else f"{base_url}/page-{page}"
        resp = None
        for attempt in range(4):
            try:
                resp = client.get(url, headers=hdrs)
                if resp.status_code == 429:
                    wait = 10 * (attempt + 1)
                    print(f"[28hse] Rate limited {name} page {page}, retry in {wait}s")
                    time.sleep(wait)
                    continue
                break
            except Exception as e:
                print(f"[28hse] Error page {page} for {name}: {e}")
                time.sleep(3)
        if resp is None or resp.status_code != 200:
            break

        soup = BeautifulSoup(resp.text, "html.parser")
        txns = _parse_page(soup, estate_id)
        all_txns.extend(txns)

        has_next = any(f"page-{page + 1}" in a["href"] for a in soup.find_all("a", href=True))
        if not has_next:
            break
        time.sleep(1)

    print(f"[28hse] Scraped {len(all_txns)} transactions from {name} ({page} pages)")
    return all_txns


def _txn_key(t: dict) -> tuple:
    return (
        int(float(t.get("estate_id") or 0)),
        t.get("phase") or "",
        t.get("block") or "",
        t.get("flat") or "",
        int(float(t.get("price") or 0)),
        int(float(t.get("area_sqft") or 0)),
    )

def scrape(full: bool = False, estate_ids: list[int] | None = None, max_pages: int | None = None) -> list[dict]:
    target = {
        eid: e for eid, e in ESTATES.items()
        if estate_ids is None or eid in estate_ids
    }
    if max_pages is None:
        if estate_ids is not None:
            max_pages = TARGET_MAX_PAGES
        else:
            max_pages = FULL_MAX_PAGES if full else UPDATE_MAX_PAGES

    out_path = os.path.join(DATA_DIR, "28hse_listings.csv")
    all_txns = []
    seen = {}

    # Targeted runs preserve rows for estates outside the target set.
    if estate_ids is not None and os.path.exists(out_path):
        with open(out_path, encoding="utf-8") as f:
            for row in csv.DictReader(f):
                try:
                    row_eid = int(float(row.get("estate_id") or 0))
                except (TypeError, ValueError):
                    continue
                if row_eid in target:
                    continue
                key = _txn_key(row)
                if key not in seen:
                    seen[key] = row
                    all_txns.append(row)

    for eid, e in target.items():
        for hse_id in _estate_hse_ids(e):
            txns = _scrape_estate(eid, hse_id, e["name"], max_pages)
            time.sleep(2)
            for t in txns:
                # Dedup on estate + phase + block + flat + price + area.
                # 28Hse lists market date + registration date as separate rows.
                key = _txn_key(t)
                if key in seen:
                    # Keep the later date (registration date is more reliable).
                    if t["date"] > seen[key]["date"]:
                        all_txns = [x if x is not seen[key] else t for x in all_txns]
                        seen[key] = t
                else:
                    seen[key] = t
                    all_txns.append(t)

    os.makedirs(DATA_DIR, exist_ok=True)
    if all_txns:
        with open(out_path, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=all_txns[0].keys())
            writer.writeheader()
            writer.writerows(all_txns)
        print(f"[28hse] Saved {len(all_txns)} transactions to {out_path}")
    else:
        print("[28hse] No transactions scraped")
    return all_txns

if __name__ == "__main__":
    import sys
    full = "--full" in sys.argv
    ids = None
    if "--estates" in sys.argv:
        idx = sys.argv.index("--estates")
        ids = [int(x) for x in sys.argv[idx + 1].split(",") if x.strip()]
    scrape(full=full, estate_ids=ids)
