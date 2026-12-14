"""
Estate Research — Fetch basic estate info from web before floor plan analysis.

Workflow:
  1. Search 28Hse for estate metadata (units, blocks, area range)
  2. Parse floor plan page for unit labels and layout
  3. Return structured reference data for AI cross-checking

Usage:
  from agents.estate_research import research_estate
  info = research_estate("嘉匯-22114")
"""

import json
import re
import sys
import httpx

sys.path.insert(0, __file__.rsplit("/", 2)[0])


def fetch_28hse_estate_page(slug: str) -> dict | None:
    """Fetch estate page from 28Hse and extract basic info.
    
    Args:
        slug: 28Hse estate slug, e.g. "嘉匯-22114"
    
    Returns:
        {
            "name": str,
            "address": str,
            "developer": str,
            "year": int,
            "total_units": int,
            "blocks": int,
            "area_range": {"min": int, "max": int},
            "block_details": {
                "1": {"type": "high-rise", "floors": int, "units_per_floor": int},
                ...
            }
        }
    """
    url = f"https://www.28hse.com/estate/detail/{slug}"
    try:
        resp = httpx.get(url, timeout=30, follow_redirects=True, headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0"
        })
        resp.raise_for_status()
    except Exception as e:
        print(f"[research] Error fetching 28Hse page: {e}")
        return None

    html = resp.text
    info = {"slug": slug, "source": "28hse"}

    # Extract estate name
    name_match = re.search(r'<h1[^>]*>([^<]+)</h1>', html)
    if name_match:
        info["name"] = name_match.group(1).strip()

    # Extract basic stats from page text
    # Total units
    units_match = re.search(r'(\d+)\s*(?:個單位|伙)', html)
    if units_match:
        info["total_units"] = int(units_match.group(1))

    # Area range
    area_match = re.search(r'實用面積[由從]\s*(\d+)\s*(?:至到)\s*(\d+)\s*(?:平方)?呎', html)
    if area_match:
        info["area_range"] = {
            "min": int(area_match.group(1)),
            "max": int(area_match.group(2)),
        }

    # Developer
    dev_match = re.search(r'發展商[：:]\s*([^\s<]+)', html)
    if dev_match:
        info["developer"] = dev_match.group(1)

    # Year
    year_match = re.search(r'入伙日期[由從]\s*(\d{4})', html)
    if year_match:
        info["year"] = int(year_match.group(1))

    # Count floor plan images to estimate blocks
    fp_urls = re.findall(r'https://i1\.28hse\.com/estate_data/[^"]*FLOOR[^"]*_large\.jpg', html)
    fp_urls = list(dict.fromkeys(fp_urls))  # deduplicate

    # Parse floor plan filenames to get block info
    # Pattern: /BLOCK_FLOOR_..._large.jpg
    block_info = {}
    for fp_url in fp_urls:
        # Extract block and floor info from URL
        # e.g. 22114_20240220150555227967_large.jpg
        # We need to look at the page context to identify blocks
        pass

    info["floor_plan_count"] = len(fp_urls)
    info["floor_plan_urls"] = fp_urls

    return info


def fetch_28hse_floor_plan_details(slug: str) -> dict:
    """Analyze floor plan URLs to extract block/floor structure.
    
    Returns:
        {
            "blocks": {
                "1": {"floors": ["1", "2-36", "37", "38"], "url_count": 4},
                "2": {"floors": ["1", "2-36", "37", "38"], "url_count": 4},
                ...
            }
        }
    """
    url = f"https://www.28hse.com/estate/detail/{slug}"
    try:
        resp = httpx.get(url, timeout=30, follow_redirects=True, headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0"
        })
        resp.raise_for_status()
    except Exception:
        return {}

    html = resp.text

    # Find floor plan sections with block labels
    # Pattern: "X 及 Y座 Z樓 平面圖"
    block_pattern = r'(\d+)\s*及\s*(\d+)座\s*(\d+(?:\s*至\s*\d+)?)(?:樓|层)\s*平面圖'
    blocks = {}

    for match in re.finditer(block_pattern, html):
        block1, block2, floors = match.groups()
        for b in [block1, block2]:
            if b not in blocks:
                blocks[b] = {"floors": [], "type": "unknown"}
            blocks[b]["floors"].append(floors)

    # Also check for single block patterns
    single_pattern = r'(\d+)座\s*(\d+(?:\s*至\s*\d+)?)(?:樓|层)\s*平面圖'
    for match in re.finditer(single_pattern, html):
        block, floors = match.groups()
        if block not in blocks:
            blocks[block] = {"floors": [], "type": "unknown"}
        if floors not in blocks[block]["floors"]:
            blocks[block]["floors"].append(floors)

    # Determine high-rise vs low-rise
    for block, data in blocks.items():
        max_floor = 0
        for f in data["floors"]:
            nums = re.findall(r'\d+', f)
            if nums:
                max_floor = max(max_floor, max(int(n) for n in nums))
        data["max_floor"] = max_floor
        data["type"] = "high-rise" if max_floor > 10 else "low-rise"

    return {"blocks": blocks}


def research_estate(slug: str) -> dict:
    """Full research on an estate before floor plan analysis.
    
    Combines 28Hse page data with floor plan structure analysis.
    
    Returns:
        {
            "name": str,
            "basic_info": dict,    # From fetch_28hse_estate_page
            "block_structure": dict, # From fetch_28hse_floor_plan_details
            "floor_plan_urls": list,
            "reference_layout": dict, # Formatted for AI cross-checking
        }
    """
    print(f"[research] Researching estate: {slug}")

    basic = fetch_28hse_estate_page(slug)
    if not basic:
        return {"error": f"Could not fetch 28Hse page for {slug}"}

    structure = fetch_28hse_floor_plan_details(slug)

    # Build reference layout for AI cross-checking
    reference = {
        "name": basic.get("name", slug),
        "total_units": basic.get("total_units"),
        "area_range": basic.get("area_range"),
        "blocks": {},
    }

    for block_num, block_data in structure.get("blocks", {}).items():
        # Estimate units per floor based on typical HK layouts
        # Will be refined by AI analysis
        reference["blocks"][block_num] = {
            "type": block_data.get("type", "unknown"),
            "max_floor": block_data.get("max_floor"),
            "floors": block_data.get("floors", []),
            "expected_labels": ["A", "B", "C", "D", "E", "F", "G", "H"],  # Default
        }

    result = {
        "name": basic.get("name", slug),
        "basic_info": basic,
        "block_structure": structure,
        "floor_plan_urls": basic.get("floor_plan_urls", []),
        "reference_layout": reference,
    }

    print(f"[research] Found: {basic.get('name', '?')}, "
          f"{basic.get('total_units', '?')} units, "
          f"{len(structure.get('blocks', {}))} blocks, "
          f"{len(basic.get('floor_plan_urls', []))} floor plans")

    return result


if __name__ == "__main__":
    # Test with 嘉匯
    if len(sys.argv) > 1:
        slug = sys.argv[1]
    else:
        slug = "嘉匯-22114"

    result = research_estate(slug)
    print(json.dumps(result, ensure_ascii=False, indent=2))
