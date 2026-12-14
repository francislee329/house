#!/usr/bin/env python3
"""
Batch analyze all 嘉匯 block-level floor plans.
Uses MiMo vision model to extract room data with dimensions.
"""
import sys
sys.path.insert(0, "/workspace/House")

import json
from datetime import datetime
from pathlib import Path
from sqlalchemy.orm import Session

from src.database.db import get_db
from src.database.models import FloorPlan
from agents.floor_plan_agent import analyze_single_unit
from agents.building_layouts import KNOWN_ORIENTATIONS


# Centanet confirmed directions
CONFIRMED_DIRECTIONS = {
    "1/E": "S", "1/F": "S", "1/G": "S",
    "2/B": "NW", "2/C": "NW", "2/F": "SW",
    "3/C": "NW", "3/F": "SE",
    "7/C": "SE", "7/D": "NW",
    "8/A": "NW", "8/B": "NW", "8/C": "NE", "8/E": "SE",
    "9/C": "N", "9/E": "S",
}

MM_TO_FT = 0.00328084
SQMM_TO_SQFT = 1 / 92903.04


def get_overall_facing(block: str, flat: str) -> str | None:
    """Get confirmed orientation for a unit."""
    key = f"{block}/{flat}"
    return CONFIRMED_DIRECTIONS.get(key)


def analyze_unit(db: Session, fp: FloorPlan, dry_run: bool = False) -> dict | None:
    """Analyze a single floor plan and return results."""
    if not fp.image_path or not Path(fp.image_path).exists():
        print(f"  [SKIP] Image not found: {fp.image_path}")
        return None

    # Get confirmed orientation if available
    overall_facing = get_overall_facing(fp.block, fp.flat)
    
    print(f"  Analyzing {fp.block}/{fp.flat} (facing={overall_facing or 'unknown'})...")
    
    # Run MiMo analysis
    result = analyze_single_unit(fp.image_path, overall_facing=overall_facing)
    
    if not result:
        print(f"  [ERROR] Analysis failed for {fp.block}/{fp.flat}")
        return None
    
    # Print summary
    rooms = result.get("room_details", [])
    print(f"  Found {len(rooms)} rooms:")
    for r in rooms:
        dims = ""
        if r.get("width_mm") and r.get("length_mm"):
            dims = f" ({r['width_mm']}x{r['length_mm']}mm = {r.get('area_sqft', '?')}sqft)"
        print(f"    {r['name']} [{r['type']}]: {r['window_facing']}{dims}")
    
    if not dry_run:
        # Update database
        fp.compass_found = result["compass_found"]
        fp.compass_direction = result["compass_direction"]
        fp.rooms = json.dumps(result["room_windows"], ensure_ascii=False)
        fp.room_details = json.dumps(result["room_details"], ensure_ascii=False)
        fp.overall_orientation = result["overall_orientation"]
        fp.analyzed_at = datetime.now().isoformat()
        
        # Calculate min/max area from room_details
        areas = [r["area_sqft"] for r in rooms if r.get("area_sqft")]
        if areas:
            fp.min_area = min(areas)
            fp.max_area = max(areas)
        
        db.commit()
        print(f"  [OK] Saved to database")
    
    return result


def main():
    import argparse
    parser = argparse.ArgumentParser(description="Analyze 嘉匯 floor plans")
    parser.add_argument("--dry-run", action="store_true", help="Don't save to database")
    parser.add_argument("--unit", help="Analyze specific unit (e.g., 1/E)")
    parser.add_argument("--block", help="Analyze all units in a block (e.g., 1)")
    args = parser.parse_args()

    db = next(get_db())
    
    # Get floor plans to analyze
    query = db.query(FloorPlan).filter(
        FloorPlan.estate_id == 204,
        FloorPlan.block.in_(["1", "2", "3", "5", "6", "7", "8", "9"]),
        FloorPlan.flat.in_(["A", "B", "C", "D", "E", "F", "G", "H"]),
    )
    
    if args.unit:
        block, flat = args.unit.split("/")
        query = query.filter(FloorPlan.block == block, FloorPlan.flat == flat)
    elif args.block:
        query = query.filter(FloorPlan.block == args.block)
    
    floor_plans = query.order_by(FloorPlan.block, FloorPlan.flat).all()
    
    print(f"Found {len(floor_plans)} floor plans to analyze")
    print("=" * 60)
    
    success = 0
    failed = 0
    
    for fp in floor_plans:
        result = analyze_unit(db, fp, dry_run=args.dry_run)
        if result:
            success += 1
        else:
            failed += 1
        print()
    
    print("=" * 60)
    print(f"Completed: {success} success, {failed} failed")


if __name__ == "__main__":
    main()
