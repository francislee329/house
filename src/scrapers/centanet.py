import re
import time
import httpx
from bs4 import BeautifulSoup

# Centanet listing URLs for each estate
CENTANET_LISTING_URLS = {
    # Four Little Dragons (四小龍)
    5: "https://hk.centanet.com/findproperty/list/buy/%E5%8D%87%E6%82%A6%E5%B1%85_2-EGPPWPPJPK",
    6: "https://hk.centanet.com/findproperty/list/buy/%E5%AE%87%E6%99%B4%E8%BB%92_19-HMA043",
    7: "https://hk.centanet.com/findproperty/list/buy/%E6%B3%93%E6%99%AF%E8%87%BA_19-HMA043",
    8: "https://hk.centanet.com/findproperty/list/buy/%E7%A2%A7%E6%B5%B7%E8%97%8D%E5%A4%A9_19-HMA043",
    # Kai Tak (啟德)
    201: "https://hk.centanet.com/findproperty/list/buy/OASIS-KAI-TAK_2-EYPPWPPRPG",
    202: "https://hk.centanet.com/findproperty/list/buy/%E5%95%9F%E5%BE%B71%E8%99%9F_19-HMA117",
    203: "https://hk.centanet.com/findproperty/list/buy/%E9%BE%8D%E8%AD%BD_2-EYPPWPPAPG",
    204: "https://hk.centanet.com/findproperty/list/buy/%E5%98%89%E5%8C%AF_2-EYPPWPPHPG",
    205: "https://hk.centanet.com/findproperty/list/buy/-%E5%A4%A9%E5%AF%B0_2-EYPPWPPYPG",
    206: "https://hk.centanet.com/findproperty/list/buy/%E5%A4%A9%E7%8E%BA%EF%BC%8E%E5%A4%A9_3-EYEPWPPVPG",
    207: "https://hk.centanet.com/findproperty/list/buy/%E6%9F%8F%E8%94%9A%E6%A3%AE_3-EYEPWPPYPG",
    # Kowloon Station (九龍站)
    301: "https://hk.centanet.com/findproperty/list/buy/-%E6%B8%AF%E6%99%AF%E5%B3%B0_2-ESPPWPPEPS",
    302: "https://hk.centanet.com/findproperty/list/buy/-%E5%87%B1%E6%97%8B%E9%96%80_2-ESPPWPPHPD",
    # Olympic Station (奧運站)
    401: "https://hk.centanet.com/findproperty/list/buy/%E6%9F%8F%E6%99%AF%E7%81%A3_2-EYPPWPHPHP",
    402: "https://hk.centanet.com/findproperty/list/buy/%E7%B6%AD%E6%B8%AF%E7%81%A3_2-EYPPWPPPPG",
    403: "https://hk.centanet.com/findproperty/list/buy/%E5%B8%9D%E5%B3%B0%E7%9A%87%E6%AE%BF_2-EYPPWPPHPF",
    # Major estates
    1: "https://hk.centanet.com/findproperty/list/buy/%E7%BE%8E%E5%AD%9A%E6%96%B0%E9%82%A8_3-UDDCFRDSRR",
    2: "https://hk.centanet.com/findproperty/list/buy/%E5%A4%AA%E5%8F%A4%E5%9F%8E_3-OVDUURFSRJ",
    3: "https://hk.centanet.com/findproperty/list/buy/%E6%B2%99%E7%94%B0%E7%AC%AC%E4%B8%80%E5%9F%8E_3-XSHNIHSXHT",
    4: "https://hk.centanet.com/findproperty/list/buy/%E5%98%89%E6%B9%96%E5%B1%B1%E8%8E%8A_3-VOOFFRFARR",
    # Kai Tak sub-regions (new estates)
    208: "https://hk.centanet.com/findproperty/list/buy/煥然壹居_2-EYPPWPPEPP",
    209: "https://hk.centanet.com/findproperty/list/buy/啟朗苑_2-EYPPWPPVPG",
    210: "https://hk.centanet.com/findproperty/list/buy/啟盈苑_2-EYAPWPPXPG",
    211: "https://hk.centanet.com/findproperty/list/buy/The-Henley_3-EYSPWPPHPG",
    212: "https://hk.centanet.com/findproperty/list/buy/Henley-Park_2-EYEPWPPEPG",
    213: "https://hk.centanet.com/findproperty/list/buy/Monaco_3-EYSPWPPXPG",
    214: "https://hk.centanet.com/findproperty/list/buy/嘉峯匯_2-EYPPWWPSWG",
    215: "https://hk.centanet.com/findproperty/list/buy/尚·珒溋_2-EYPPWWPOWG",
    216: "https://hk.centanet.com/findproperty/list/buy/啟陽苑_2-EYAPWPPJPG",
    217: "https://hk.centanet.com/findproperty/list/buy/維港1號_2-EYSPWPPAPG",
    218: "https://hk.centanet.com/findproperty/list/buy/Miami-Quay-I_2-EYSPWPPOSG",
    219: "https://hk.centanet.com/findproperty/list/buy/啟德海灣_3-EYEPWPPJPG",
    220: "https://hk.centanet.com/findproperty/list/buy/澐璟_2-EYSPWPPSPG",
    221: "https://hk.centanet.com/findproperty/list/buy/天瀧_2-EYEPWPPXPG",
    222: "https://hk.centanet.com/findproperty/list/buy/天璽·海_3-EYEPWPPAPG",
    223: "https://hk.centanet.com/findproperty/list/buy/Double-Coast_3-EYEPWPPSPG",
    224: "https://hk.centanet.com/findproperty/list/buy/維港·雙鑽_2-EYEPWPPRPG",
    225: "https://hk.centanet.com/findproperty/list/buy/維港·灣畔_3-EYAPWPPEPG",
}

CENTANET_TRANSACTION_CODES = {
    208: ["2-EYPPWPPEPP"],
    209: ["2-EYPPWPPVPG"],
    210: ["2-EYAPWPPXPG"],
    211: ["3-EYSPWPPHPG"],
    212: ["2-EYEPWPPEPG"],
    213: ["3-EYSPWPPXPG", "3-EYSPWPPRPG"],
    214: ["2-EYPPWWPSWG"],
    215: ["2-EYPPWWPOWG"],
    216: ["2-EYAPWPPJPG"],
    217: ["2-EYSPWPPAPG"],
    218: ["3-EYSPWPPOPG"],
    219: ["3-EYEPWPPJPG"],
    220: ["2-EYSPWPPSPG"],
    221: ["2-EYEPWPPXPG"],
    222: ["3-EYEPWPPAPG"],
    223: ["3-EYEPWPPSPG"],
    224: ["2-EYEPWPPRPG"],
    225: ["3-EYAPWPPEPG"],
}


def _parse_direction(text: str) -> str:
    """Parse direction from Chinese text like '向南', '向西北'"""
    directions = {
        "向東南": "SE", "向西南": "SW", "向東北": "NE", "向西北": "NW",
        "向南": "S", "向北": "N", "向東": "E", "向西": "W",
    }
    for zh, en in directions.items():
        if zh in text:
            return en
    return "unknown"


def _parse_floor(text: str) -> str:
    """Parse floor level from text like '低層', '中層', '高層'"""
    if "低" in text:
        return "low"
    elif "中" in text:
        return "mid"
    elif "高" in text:
        return "high"
    return "unknown"


def scrape_listings(estate_id: int = 204) -> list[dict]:
    """Scrape current buy listings from Centanet."""
    url = CENTANET_LISTING_URLS.get(estate_id)
    if not url:
        print(f"[centanet] No listing URL for estate {estate_id}")
        return []

    print(f"[centanet] Scraping listings from {url}")

    session = httpx.Client(
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/128.0",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8",
        },
        follow_redirects=True,
        timeout=30,
    )

    try:
        resp = session.get(url)
        resp.raise_for_status()
    except Exception as e:
        print(f"[centanet] Failed to fetch: {e}")
        return []

    soup = BeautifulSoup(resp.text, "html.parser")
    listings = []

    for link in soup.find_all("a", class_="property-text"):
        listing = {}

        # Extract block from title-lg
        title_lg = link.find("span", class_="title-lg")
        if title_lg:
            block_match = re.search(r"(\d+)座", title_lg.get_text())
            if block_match:
                listing["block"] = block_match.group(1)

        # Extract flat, floor, rooms from title-sm
        title_sm = link.find("span", class_="title-sm")
        if title_sm:
            text = title_sm.get_text()
            flat_match = re.search(r"([A-H])室", text)
            floor_match = re.search(r"(低層|中層|高層)", text)
            rooms_match = re.search(r"(\d+)房", text)

            if flat_match:
                listing["flat"] = flat_match.group(1)
            if floor_match:
                listing["floor"] = _parse_floor(floor_match.group(1))
            if rooms_match:
                listing["rooms"] = rooms_match.group(0)

        # Extract area from usable-area div
        area_div = link.find("div", class_="usable-area")
        if area_div:
            area_match = re.search(r"(\d+)\s*呎", area_div.get_text())
            if area_match:
                listing["area_sqft"] = int(area_match.group(1))

        # Extract price from price-info span (format: "1,050<label>萬</label>")
        price_span = link.find("span", class_="price-info")
        if price_span:
            # Get all text content including labels
            price_text = price_span.get_text()
            price_text = price_text.strip().replace(",", "")

            if "億" in price_text:
                m = re.search(r"([\d.]+)\s*億", price_text)
                if m:
                    listing["price"] = int(float(m.group(1)) * 100000000)
            elif "萬" in price_text:
                m = re.search(r"([\d.]+)\s*萬", price_text)
                if m:
                    listing["price"] = int(float(m.group(1)) * 10000)
            else:
                m = re.search(r"([\d.]+)", price_text)
                if m:
                    listing["price"] = int(float(m.group(1)))

        # Extract direction from floor-info div
        floor_info = link.find("div", class_="floor-info")
        if floor_info:
            direction_match = re.search(r"向([東南西北]+)", floor_info.get_text())
            if direction_match:
                listing["direction"] = _parse_direction(direction_match.group(0))

        # Extract price per sqft
        psf_div = link.find("div", class_="area-price")
        if psf_div:
            psf_match = re.search(r"@\s*\$([\d,]+)", psf_div.get_text())
            if psf_match:
                listing["price_per_sqft"] = int(psf_match.group(1).replace(",", ""))

        # Extract listing URL
        href = link.get("href", "")
        if href:
            listing["listing_url"] = f"https://hk.centanet.com{href}"

        # Only add if we have required fields
        if "block" in listing and "flat" in listing and "price" in listing:
            listing["estate_id"] = estate_id
            listing["source"] = "centanet"
            listings.append(listing)

    print(f"[centanet] Found {len(listings)} listings")
    return listings


def _rooms_from_count(count) -> str:
    try:
        count = int(count or 0)
    except (TypeError, ValueError):
        return ""
    if count <= 0:
        return "開放式"
    return f"{count}房"

def scrape_transactions(
    estate_id: int | None = None,
    typecode: str | None = None,
    day: str = "Day1095",
    page_size: int = 100,
    max_pages: int = 20,
) -> list[dict]:
    """Scrape sale transactions from Centanet's Transaction/Search API.

    Falls back to Centanet when 28Hse is rate-limited by Cloudflare.
    """
    if estate_id is not None:
        codes = CENTANET_TRANSACTION_CODES.get(estate_id, [])
    elif typecode:
        codes = [typecode]
    else:
        codes = []

    if not codes:
        print(f"[centanet] No transaction typecode for estate {estate_id}")
        return []

    results = []
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Referer": "https://hk.centanet.com/findproperty/list/transaction",
        "Content-Type": "application/json",
        "Platform": "Web",
    }

    for code in codes:
        offset = 0
        fetched = 0
        total = None
        for _ in range(max_pages):
            payload = {
                "postType": "Sale",
                "day": day,
                "sort": "InsOrRegDate",
                "order": "Descending",
                "size": page_size,
                "offset": offset,
                "bigestAndEstate": [code],
            }
            try:
                resp = httpx.post(
                    "https://hk.centanet.com/findproperty/api/Transaction/Search",
                    json=payload,
                    headers=headers,
                    timeout=30,
                )
                if resp.status_code != 200:
                    print(f"[centanet] Transaction API failed for {code}: {resp.status_code}")
                    break
                data = resp.json()
            except Exception as exc:
                print(f"[centanet] Transaction API error for {code}: {exc}")
                break

            rows = data.get("data", [])
            total = data.get("count", total or 0)
            if not rows:
                break

            for item in rows:
                line1 = (item.get("displayText", {}).get("addr", {}) or {}).get("line1", "")
                phase_match = re.search(r"(\d+[A-Z]?期)", line1)
                flat = (item.get("xAxis") or "").replace("室", "").strip()
                price = item.get("transactionPrice")
                area = item.get("nArea")
                try:
                    price = int(float(price))
                    area = int(float(area))
                except (TypeError, ValueError):
                    continue
                if not price or not area:
                    continue
                psf = item.get("nUnitPrice")
                try:
                    psf = int(float(psf))
                except (TypeError, ValueError):
                    psf = round(price / area)
                date = (item.get("insDate") or "")[:10]
                if not date:
                    continue
                results.append({
                    "estate_id": estate_id,
                    "date": date,
                    "phase": f"第{phase_match.group(1)}" if phase_match else "",
                    "block": item.get("buildingName") or "",
                    "floor": item.get("yAxis") or "",
                    "flat": flat,
                    "rooms": _rooms_from_count(item.get("bedroomCount")),
                    "area_sqft": area,
                    "price": price,
                    "price_per_sqft": psf,
                    "source": "centanet",
                })

            fetched += len(rows)
            offset += page_size
            if total is not None and (offset >= total or fetched >= total):
                break
            time.sleep(0.3)

        print(f"[centanet] Scraped {fetched}/{total or 0} sale transactions for {code}")

    return results


def generate_price_history() -> list[dict]:
    print("[centanet] Skipped — use 28hse for real data")
    return []


if __name__ == "__main__":
    listings = scrape_listings(204)
    for l in listings:
        print(l)
