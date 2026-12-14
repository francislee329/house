# How to Find Unit Orientations

## Method: Scrape Centanet Listings

Centanet (中原地產) is the authoritative source for unit orientations in Hong Kong.

### URL Pattern
```
https://hk.centanet.com/findproperty/list/buy/{ESTATE_NAME}_{TYPECODE}
```

### What to Scrape
Each listing shows:
- Block (座): `嘉匯 1座 ...`
- Flat (室): `E室 ...`
- Direction (坐向): `向南`, `向西北`, etc.

### Example: 嘉匯 (204)
```python
from src.scrapers.centanet import scrape_listings

listings = scrape_listings(204)
# Returns: [{"block": "1", "flat": "E", "direction": "S", ...}, ...]
```

### Scraping All Pages
```python
import httpx
from bs4 import BeautifulSoup
import re
from collections import Counter

def scrape_all_orientations(estate_id: int) -> dict[tuple[str,str], str]:
    """Scrape all pages, return most common direction per block/flat."""
    url = CENTANET_LISTING_URLS[estate_id]
    headers = {"User-Agent": "Mozilla/5.0 ..."}
    
    all_dirs = {}
    with httpx.Client(headers=headers, follow_redirects=True) as client:
        for page in range(1, 20):
            resp = client.get(f"{url}?p={page}")
            soup = BeautifulSoup(resp.text, "html.parser")
            listings = soup.find_all("a", class_="property-text")
            if not listings:
                break
            
            for link in listings:
                block = extract_block(link)
                flat = extract_flat(link)
                direction = extract_direction(link)
                if block and flat and direction:
                    key = (block, flat)
                    all_dirs.setdefault(key, []).append(direction)
    
    # Return most common direction per block/flat
    return {k: Counter(v).most_common(1)[0][0] for k, v in all_dirs.items()}
```

### Direction Parsing Fix
The `_parse_direction` function must check compound directions FIRST:
```python
def _parse_direction(text: str) -> str:
    directions = {
        "向東南": "SE", "向西南": "SW", "向東北": "NE", "向西北": "NW",  # Long first
        "向南": "S", "向北": "N", "向東": "E", "向西": "W",              # Short last
    }
    for zh, en in directions.items():
        if zh in text:
            return en
    return "unknown"
```

### Updating Database
```python
from src.database.db import get_db
from src.database.models import FloorPlan

db = next(get_db())
for (block, flat), direction in orientations.items():
    fp = db.query(FloorPlan).filter_by(
        estate_id=204, block=block, flat=flat
    ).first()
    if fp:
        fp.compass_direction = direction
db.commit()
```

### Updating KNOWN_ORIENTATIONS
Update `agents/building_layouts.py` with confirmed values only:
```python
KNOWN_ORIENTATIONS = {
    204: {
        "blocks": {
            "1": {"E": "S", "F": "S", "G": "S"},
            "2": {"B": "NW", "C": "NW", "F": "SW"},
            # Only include confirmed directions
        },
    },
}
```

## Other Sources (Limited)

| Source | Has Orientations? | Coverage |
|--------|------------------|----------|
| **Centanet** | Yes (per listing) | Only units for sale |
| **28Hse** | Yes (per listing) | Only units for sale |
| **Midland** | No | N/A |

**Note:** These sources only show units currently for sale, not all units in the estate.

## Clearing Unconfirmed Data

Set `compass_direction = None` for units without Centanet confirmation:
```python
for block in blocks:
    for flat in flats:
        key = f"{block}/{flat}"
        if key not in confirmed_orientations:
            fp.compass_direction = None
```

Frontend handles `None` with fallback colors (text-white/40).
