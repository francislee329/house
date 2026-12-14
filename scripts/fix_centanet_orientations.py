"""
One-time script to fix 嘉匯 orientations from Centanet listings.
Scrapes all listings, extracts direction per block/flat, updates DB + KNOWN_ORIENTATIONS.
"""
import sys
sys.path.insert(0, "/workspace/House")

from collections import Counter
from src.scrapers.centanet import scrape_listings
from src.database.db import get_db
from src.database.models import FloorPlan


def main():
    # 1. Scrape all listings
    listings = scrape_listings(204)
    print(f"Scraped {len(listings)} listings")

    # 2. Group by block/flat → list of directions
    dir_map: dict[tuple[str, str], list[str]] = {}
    for l in listings:
        key = (l["block"], l["flat"])
        dir_map.setdefault(key, []).append(l["direction"])

    # 3. Pick most common direction per block/flat
    updates = {}
    for (block, flat), dirs in sorted(dir_map.items()):
        most_common = Counter(dirs).most_common(1)[0][0]
        updates[(block, flat)] = most_common
        print(f"  {block}/{flat}: {dirs} → {most_common}")

    # 4. Update DB
    db = next(get_db())
    updated = 0
    for (block, flat), direction in updates.items():
        fp = db.query(FloorPlan).filter(
            FloorPlan.estate_id == 204,
            FloorPlan.block == block,
            FloorPlan.flat == flat,
        ).first()
        if fp:
            old = fp.compass_direction
            if old != direction:
                fp.compass_direction = direction
                updated += 1
                print(f"  DB: {block}/{flat}: {old} → {direction}")
    db.commit()
    print(f"\nUpdated {updated} floor plans in DB")

    # 5. Print new KNOWN_ORIENTATIONS for building_layouts.py
    print("\n--- NEW KNOWN_ORIENTATIONS for building_layouts.py ---")
    # Collect all block/flat/directions (including ones not in listings)
    all_units = {}
    for fp in db.query(FloorPlan).filter(
        FloorPlan.estate_id == 204,
        FloorPlan.block.in_(["1","2","3","5","6","7","8","9"]),
    ).all():
        if fp.block not in all_units:
            all_units[fp.block] = {}
        all_units[fp.block][fp.flat] = fp.compass_direction

    for block in ["1","2","3","5","6","7","8","9"]:
        units = all_units.get(block, {})
        parts = ", ".join(f'"{u}": "{d}"' for u, d in sorted(units.items()))
        print(f'            "{block}": {{{parts}}},')


if __name__ == "__main__":
    main()
