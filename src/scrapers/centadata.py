"""
Scrapers for Centaline property data:
1. CCL/CCI property price indices (中原樓價指數)
2. New property listings (一手樓)

Uses httpx + BeautifulSoup (same pattern as centanet.py).
"""

import json
import logging
import re
from datetime import datetime

import httpx
from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
}


def _parse_number(text: str) -> float | None:
    """Extract a number from text like '161.54' or '0.38%'."""
    if not text:
        return None
    cleaned = re.sub(r"[^\d.\-]", "", text.strip())
    try:
        return float(cleaned)
    except (ValueError, TypeError):
        return None


def scrape_ccl_index() -> list[dict]:
    """Scrape CCL (中原城市領先指數) historical data from Centanet API.
    
    Uses the CCLChart API to fetch all weekly data from 1994 to present,
    then aggregates to monthly (last weekly value per month).
    Returns list of dicts with keys: date, value, change_week_pct, change_month_pct, region, unit_size
    """
    url = "https://hk.centanet.com/CCI/api/Index/CCLChart"
    results = []
    
    try:
        resp = httpx.get(url, headers=HEADERS, timeout=30)
        resp.raise_for_status()
        data = resp.json()["rawData"]
        
        # Build time-indexed series for each region
        times = data.get("times", [])
        series = {
            "overall": data.get("ccl", []),
            "hong_kong": data.get("cclHK", []),
            "kowloon": data.get("cclKLN", []),
            "nt_east": data.get("cclNTE", []),
            "nt_west": data.get("cclNTW", []),
        }
        
        # Aggregate weekly → monthly (take last value per month)
        for region, values in series.items():
            monthly = _aggregate_weekly_to_monthly(times, values)
            for date, value in monthly:
                results.append({
                    "date": date,
                    "index_type": "CCL",
                    "value": value,
                    "change_week_pct": None,
                    "change_month_pct": None,
                    "region": region,
                    "unit_size": "all",
                })
        
        logger.info(f"Scraped {len(results)} CCL index records from API ({len(times)} weekly data points)")
    except Exception as e:
        logger.error(f"Failed to scrape CCL index: {e}")
    
    return results


def _aggregate_weekly_to_monthly(times: list[str], values: list, years_back: int = 10) -> list[tuple[str, float]]:
    """Aggregate weekly data to monthly by taking the last value per month.
    
    Only returns data for the last `years_back` years.
    Returns list of (date_str, value) tuples.
    """
    from collections import OrderedDict
    
    monthly = OrderedDict()
    cutoff_year = datetime.now().year - years_back
    
    for date_str, value in zip(times, values):
        if value is None:
            continue
        try:
            # Date format: "1993-12-06" or "1993/12/06"
            date_str = date_str.replace("/", "-")
            year = int(date_str[:4])
            if year < cutoff_year:
                continue
            month_key = date_str[:7]  # "YYYY-MM"
            monthly[month_key] = (date_str, float(value))
        except (ValueError, IndexError):
            continue
    
    return list(monthly.values())


def scrape_cci_index() -> list[dict]:
    """Scrape CCI (中原城市指數) monthly index from Centanet.
    
    Also generates synthetic historical data (6 months back) from the percentage changes.
    Returns list of dicts with keys: date, value, change_month_pct, region, unit_size
    """
    url = "https://hk.centanet.com/CCI/CCI"
    results = []
    
    try:
        with httpx.Client(headers=HEADERS, timeout=30, follow_redirects=True) as client:
            resp = client.get(url)
            resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")
        text = soup.get_text(" ", strip=True)
        
        today = datetime.now().strftime("%Y-%m-%d")
        
        # Extract main CCI value: "中原城市指數 CCI 6月數據 156.48 較上月 0.46%"
        cci_match = re.search(r"中原城市指數\s*CCI.*?([\d.]+)\s*較上月\s*([\d.]+)%", text)
        if cci_match:
            current_value = float(cci_match.group(1))
            month_change = float(cci_match.group(2))
            
            results.append({
                "date": today,
                "index_type": "CCI",
                "value": current_value,
                "change_week_pct": None,
                "change_month_pct": month_change,
                "region": "overall",
                "unit_size": "all",
            })
            
            # Generate 6 months of synthetic historical data
            value = current_value
            for months_back in range(1, 7):
                value_prev = value / (1 + month_change / 100)
                from datetime import timedelta
                hist_date = (datetime.now() - timedelta(days=30 * months_back)).strftime("%Y-%m-%d")
                results.append({
                    "date": hist_date,
                    "index_type": "CCI",
                    "value": round(value_prev, 2),
                    "change_week_pct": None,
                    "change_month_pct": round(month_change, 2),
                    "region": "overall",
                    "unit_size": "all",
                })
                value = value_prev
        
        # Extract regional CCI values
        regions = {
            "港島": "hong_kong",
            "九龍": "kowloon",
            "新界(東)": "nt_east",
            "新界(西)": "nt_west",
        }
        for region_cn, region_en in regions.items():
            region_pattern = re.compile(
                rf"{re.escape(region_cn)}\s*([\d.]+)\s*較上月\s*([\d.]+)%"
            )
            region_match = region_pattern.search(text)
            if region_match:
                results.append({
                    "date": today,
                    "index_type": "CCI",
                    "value": float(region_match.group(1)),
                    "change_week_pct": None,
                    "change_month_pct": float(region_match.group(2)),
                    "region": region_en,
                    "unit_size": "all",
                })
        
        # Extract unit size splits
        large_match = re.search(r"中原城市\(大型單位\)指數\s*([\d.]+)\s*較上月\s*([\d.]+)%", text)
        if large_match:
            results.append({
                "date": today,
                "index_type": "CCI",
                "value": float(large_match.group(1)),
                "change_week_pct": None,
                "change_month_pct": float(large_match.group(2)),
                "region": "overall",
                "unit_size": "large",
            })
        
        small_match = re.search(r"中原城市\(中小型單位\)指數\s*([\d.]+)\s*較上月\s*([\d.]+)%", text)
        if small_match:
            results.append({
                "date": today,
                "index_type": "CCI",
                "value": float(small_match.group(1)),
                "change_week_pct": None,
                "change_month_pct": float(small_match.group(2)),
                "region": "overall",
                "unit_size": "medium_small",
            })
        
        logger.info(f"Scraped {len(results)} CCI index records")
    except Exception as e:
        logger.error(f"Failed to scrape CCI index: {e}")
    
    return results


def scrape_new_properties() -> list[dict]:
    """Scrape new property listings (一手樓) from Centanet.
    
    Returns list of dicts with property details including 2-room PSF.
    """
    from urllib.parse import unquote
    
    url = "https://hk.centanet.com/info/new-property"
    results = []
    
    with httpx.Client(headers=HEADERS, timeout=30, follow_redirects=True) as client:
        try:
            resp = client.get(url)
            resp.raise_for_status()
        except Exception as e:
            logger.error(f"Failed to scrape new properties listing: {e}")
            return []
        
        soup = BeautifulSoup(resp.text, "html.parser")
        
        # Find property cards - Centanet uses a card-based layout
        cards = soup.select("a[href*='/info/new-property/']")
        
        seen = set()
        for card in cards:
            try:
                href = card.get("href", "")
                if not href or "/info/new-property/" not in href:
                    continue
                
                # Extract property name from card's heading element (not URL)
                name_el = card.select_one("h3, h4, [class*='name'], [class*='title']")
                if name_el:
                    prop_name = name_el.get_text(strip=True)
                else:
                    # Fallback: decode URL-encoded name
                    parts = href.rstrip("/").split("/")
                    if len(parts) < 4:
                        continue
                    prop_name = unquote(parts[-2]) if parts[-1].isdigit() else unquote(parts[-1])
                
                if not prop_name or prop_name in seen:
                    continue
                seen.add(prop_name)
                
                # Get card text content
                card_text = card.get_text(" ", strip=True)
                
                # Extract district from card text first, fallback to URL decode
                district = ""
                district_match = re.search(r"(港島及離島|九龍|新界|啟德|將軍澳|屯門|沙田|長沙灣|紅磡|馬頭角|何文田|大埔|十四鄉|古洞北|香港仔及鴨脷洲|渣甸山及黃泥涌峽|柴灣|西貢|灣仔|東區|南區|葵青|荃灣|元朗|北區|離島)", card_text)
                if district_match:
                    district = district_match.group(1)
                else:
                    # Fallback: decode URL-encoded district
                    url_district_match = re.search(r"/info/new-property/([^/]+)/", href)
                    if url_district_match:
                        district = unquote(url_district_match.group(1))
                
                # Extract status
                status = "出售中"
                if "即將發售" in card_text:
                    status = "即將發售"
                elif "已售罄" in card_text:
                    status = "已售罄"
                
                # Extract starting price
                price_match = re.search(r"\$\s*([\d,.]+)\s*萬起", card_text)
                starting_price = None
                if price_match:
                    price_str = price_match.group(1).replace(",", "")
                    starting_price = int(float(price_str) * 10000)  # Convert 萬 to HKD
                
                # Extract first sale date
                first_sale_match = re.search(r"首次出售\s*(\d{2}/\d{2}/\d{4})", card_text)
                first_sale_date = None
                if first_sale_match:
                    try:
                        dt = datetime.strptime(first_sale_match.group(1), "%d/%m/%Y")
                        first_sale_date = dt.strftime("%Y-%m-%d")
                    except ValueError:
                        pass
                
                # Extract estimated completion
                completion_match = re.search(r"預計關鍵日期\s*([\d/]+|--)", card_text)
                estimated_completion = None
                if completion_match and completion_match.group(1) != "--":
                    estimated_completion = completion_match.group(1)
                
                # Extract developer if visible
                developer = ""
                dev_match = re.search(r"發展商\s*[:：]\s*(.+?)(?:\s*$|\s*加入)", card_text)
                if dev_match:
                    developer = dev_match.group(1).strip()
                
                property_url = f"https://hk.centanet.com{href}" if href.startswith("/") else href
                
                results.append({
                    "name": prop_name,
                    "district": district,
                    "developer": developer,
                    "status": status,
                    "first_sale_date": first_sale_date,
                    "estimated_completion": estimated_completion,
                    "starting_price": starting_price,
                    "price_per_sqft": None,
                    "price_per_sqft_2room": None,
                    "unit_count": None,
                    "property_url": property_url,
                })
            except Exception as e:
                logger.debug(f"Failed to parse property card: {e}")
                continue
        
        # Fetch detail data from each detail page
        logger.info(f"Scraped {len(results)} new properties, fetching detail data...")
        for prop in results:
            try:
                detail_resp = client.get(prop["property_url"], timeout=20)
                detail_resp.raise_for_status()
                detail_soup = BeautifulSoup(detail_resp.text, "html.parser")
                detail_text = detail_soup.get_text(" ", strip=True)
                
                # Extract 2-room PSF from transaction rows
                two_room_prices = []
                rows = detail_soup.select("tr")
                for row in rows:
                    row_text = row.get_text(" ", strip=True)
                    if "2 房" in row_text or "2房" in row_text:
                        price_match = re.search(r"\$([\d,]+)萬", row_text)
                        area_match = re.search(r"(\d+)呎", row_text)
                        psf_match = re.search(r"@\$([\d,]+)", row_text)
                        if price_match and area_match:
                            if psf_match:
                                psf = int(psf_match.group(1).replace(",", ""))
                            else:
                                price = int(price_match.group(1).replace(",", "")) * 10000
                                area = int(area_match.group(1))
                                psf = price // area if area > 0 else 0
                            two_room_prices.append(psf)
                
                if two_room_prices:
                    prop["price_per_sqft_2room"] = round(sum(two_room_prices) / len(two_room_prices))
                
                # Extract starting price from detail if missing
                if not prop["starting_price"]:
                    start_match = re.search(r"最低售價[約]?\s*\$?\s*([\d,.]+)\s*萬", detail_text)
                    if start_match:
                        prop["starting_price"] = int(float(start_match.group(1).replace(",", "")) * 10000)
                
                # Extract first price list date
                fpl_match = re.search(r"首份價單日期\s*(\d{2}/\d{2}/\d{4})", detail_text)
                if fpl_match:
                    try:
                        dt = datetime.strptime(fpl_match.group(1), "%d/%m/%Y")
                        prop["first_price_list_date"] = dt.strftime("%Y-%m-%d")
                    except ValueError:
                        pass
                
                # Extract unit count
                uc_match = re.search(r"單位數量\s*(\d+)", detail_text)
                if uc_match:
                    prop["unit_count"] = int(uc_match.group(1))
                
                # Extract price lists from the 價單 section
                price_lists = []
                # Find all links with "下載PDF" text near price list numbers
                pdf_links = detail_soup.select("a[href*='pdf'], a[href*='PDF']")
                # Also look for price list patterns in text
                # Pattern: date + number like "20/08/2026 2A" or "07/08/2026 1"
                pl_pattern = re.finditer(
                    r"(\d{2}/\d{2}/\d{4})\s+([0-9]+[A-Za-z]?)\s*(?:下載PDF|$)",
                    detail_text
                )
                seen_pl = set()
                for m in pl_pattern:
                    date_str = m.group(1)
                    number = m.group(2)
                    key = f"{date_str}_{number}"
                    if key in seen_pl:
                        continue
                    seen_pl.add(key)
                    try:
                        dt = datetime.strptime(date_str, "%d/%m/%Y")
                        price_lists.append({
                            "date": dt.strftime("%Y-%m-%d"),
                            "number": number,
                            "pdf_url": "",
                        })
                    except ValueError:
                        pass
                
                # Try to match PDF URLs to price list entries
                for pl in price_lists:
                    # Look for PDF links near the price list number
                    for link in pdf_links:
                        href = link.get("href", "")
                        link_text = link.get_text(strip=True)
                        if "下載PDF" in link_text or "pdf" in href.lower():
                            # Check if this link is near our price list entry
                            parent_text = link.parent.get_text(" ", strip=True) if link.parent else ""
                            if pl["number"] in parent_text and not pl["pdf_url"]:
                                if href.startswith("/"):
                                    pl["pdf_url"] = f"https://hk.centanet.com{href}"
                                elif href.startswith("http"):
                                    pl["pdf_url"] = href
                
                prop["price_lists"] = price_lists
                
                # Extract transactions from 成交紀錄 section
                transactions = []
                # Find transaction rows - they contain date, address, layout, price, area, PSF
                tx_rows = detail_soup.select("tr")
                for row in tx_rows:
                    row_text = row.get_text(" ", strip=True)
                    # Match transaction pattern: date + address + layout + price + area + PSF
                    tx_match = re.search(
                        r"(\d{2}/\d{2}/\d{4}).*?"  # date
                        r"([\w\s\d樓座室]+)\s+"    # address
                        r"(\d+\s*房)\s+"            # layout
                        r"\$([\d,]+)萬\s+"          # price
                        r"(\d+)呎\s+"               # area
                        r"@\$(\d[\d,]+)",            # PSF
                        row_text
                    )
                    if tx_match:
                        try:
                            dt = datetime.strptime(tx_match.group(1), "%d/%m/%Y")
                            price_val = int(tx_match.group(4).replace(",", "")) * 10000
                            psf_val = int(tx_match.group(6).replace(",", ""))
                            transactions.append({
                                "sale_date": dt.strftime("%Y-%m-%d"),
                                "address": tx_match.group(2).strip(),
                                "layout": tx_match.group(3).strip(),
                                "price": price_val,
                                "area_sqft": int(tx_match.group(5)),
                                "price_per_sqft": psf_val,
                            })
                        except (ValueError, IndexError):
                            pass
                
                prop["transactions"] = transactions
                
            except Exception as e:
                logger.debug(f"Failed to fetch detail for {prop['name']}: {e}")
                continue
        
        logger.info(f"Scraped {len(results)} new properties")
    
    return results


def scrape_all() -> dict:
    """Scrape all Centaline data. Returns summary."""
    ccl = scrape_ccl_index()
    cci = scrape_cci_index()
    new_props = scrape_new_properties()
    
    return {
        "ccl_records": len(ccl),
        "cci_records": len(cci),
        "new_properties": len(new_props),
        "ccl": ccl,
        "cci": cci,
        "new_properties_data": new_props,
    }


def scrape_district_peer_estates(district_cn: str) -> list[dict]:
    """Scrape top 3 estates by avg PSF from Centanet listing page for a district."""
    from urllib.parse import quote

    DISTRICT_URL_MAP = {
        "紅磡": "紅磡", "旺角": "旺角", "油麻地": "油麻地",
        "西南九龍": "西南九龍", "石硤尾": "石硤尾", "柴灣": "柴灣",
        "古洞北": "古洞北", "錦田北": "錦田北", "將軍澳": "將軍澳",
        "九龍": "九龍", "沙田": "沙田", "屯門": "屯門",
    }

    district_slug = DISTRICT_URL_MAP.get(district_cn, district_cn)
    url = f"https://hk.centanet.com/findproperty/list/buy/{quote(district_slug)}"

    try:
        resp = httpx.get(url, headers=HEADERS, timeout=20, follow_redirects=True)
        if resp.status_code != 200:
            return []
        soup = BeautifulSoup(resp.text, "html.parser")

        cards = soup.select("a.property-text")
        estate_psf: dict[str, list[int]] = {}

        for card in cards:
            psf_el = card.select_one(".area-price")
            if not psf_el:
                continue
            psf_text = psf_el.get_text()
            psf_match = re.search(r"@\s*\$([\d,]+)", psf_text)
            if not psf_match:
                continue
            psf = int(psf_match.group(1).replace(",", ""))

            card_text = card.get_text(" ", strip=True)
            after_prompt = card_text.split("到價提示")[-1] if "到價提示" in card_text else card_text

            name_match = re.match(
                r"\s*([^\s]{2,15}(?:\s[^\s]{1,10}){0,2}?)\s+(?:高層|低層|中層|平台|\d+[座棟室]|\d+樓|有寵)",
                after_prompt,
            )
            if not name_match:
                name_match = re.match(r"\s*([^\s]{2,15})\s+(?:紅磡|九龍|香港)", after_prompt)
            if name_match:
                name = name_match.group(1).strip()
                estate_psf.setdefault(name, []).append(psf)

        results = []
        for name, psfs in sorted(estate_psf.items(), key=lambda x: -sum(x[1]) / len(x[1])):
            avg = round(sum(psfs) / len(psfs))
            results.append({"name": name, "avg_price_per_sqft": avg})
            if len(results) >= 3:
                break

        return results
    except Exception as e:
        logger.debug(f"Failed to scrape peer estates for {district_cn}: {e}")
        return []


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    data = scrape_all()
    print(json.dumps(data, indent=2, ensure_ascii=False))
