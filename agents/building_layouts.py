"""
Known building layouts for 嘉匯 (Kings Velocity).

Sourced from Centanet listings (ground truth for orientations) and 28Hse floor plans.
This is the GROUND TRUTH — AI analysis should be cross-checked against this.

Usage:
  from agents.building_layouts import KNOWN_LAYOUTS, get_layout
  layout = get_layout(estate_id=204, block="6")
"""

# Estate ID 204 = 嘉匯
# Known unit orientations per block.
# Sourced from Centanet listings (ground truth) + 28Hse floor plans.
# Key: estate_id -> block -> unit -> facing direction
KNOWN_ORIENTATIONS = {
    204: {  # 嘉匯
        "name": "嘉匯",
        "address": "啟德沐寧街7號",
        "blocks": {
            # ─── Only Centanet-confirmed directions ───
            "1": {"E": "S", "F": "S", "G": "S"},
            "2": {"B": "NW", "C": "NW", "F": "SW"},
            "3": {"C": "NW", "F": "SE"},
            "7": {"C": "SE", "D": "NW"},
            "8": {"A": "NW", "B": "NW", "C": "NE", "E": "SE"},
            "9": {"C": "N", "E": "S"},
        },
    },
    5: {  # 昇悅居
        "name": "昇悅居",
        "address": "长沙湾青山道500号",
        "blocks": {
            # ─── No compass rose on Centanet images — directions unknown ───
            "1": {"A": "unknown", "B": "unknown", "C": "unknown"},
            "2": {"A": "unknown", "B": "unknown", "C": "unknown"},
        },
    },
}


def get_orientation(estate_id: int, block: str, unit: str) -> str | None:
    """Get known orientation for a specific unit.
    
    Returns direction (N/S/E/W/NE/NW/SE/SW) or None if not known.
    """
    estate = KNOWN_ORIENTATIONS.get(estate_id)
    if estate:
        block_orientations = estate["blocks"].get(str(block))
        if block_orientations:
            return block_orientations.get(unit)
    return None


KNOWN_LAYOUTS = {
    204: {
        "name": "嘉匯",
        "address": "啟德沐寧街7號",
        "developer": "嘉華國際",
        "year": 2018,
        "total_units": 900,
        "blocks": {
            # ─── 高座 (34層) ───
            "1": {
                "type": "high-rise",
                "floors": 34,
                "units_per_floor": 8,
                "unit_labels": ["A", "B", "C", "D", "E", "F", "G", "H"],
                "centanet_upg": {
                    "A": "12443", "B": "12443", "C": "12451", "D": "12445",
                    "E": "12393", "F": "12377", "G": "12379", "H": "12513",
                },
                "unit_sizes_sqft": {
                    "A": {"min": 480, "max": 507, "type": "2房"},
                    "B": {"min": 480, "max": 507, "type": "2房"},
                    "C": {"min": 638, "max": 679, "type": "3房"},
                    "D": {"min": 478, "max": 515, "type": "2房"},
                    "E": {"min": 431, "max": 453, "type": "2房"},
                    "F": {"min": 371, "max": 372, "type": "1房"},
                    "G": {"min": 372, "max": 372, "type": "1房"},
                    "H": {"min": 948, "max": 964, "type": "4房或以上"},
                },
                "has_balcony": {
                    "A": True, "B": True, "C": True, "D": True,
                    "E": True, "F": True, "G": True, "H": True,
                },
                "notes": "Centanet驗證：A/B=2房(UPG12443), C=3房(UPG12451), D=2房(UPG12445), E=2房(UPG12393), F=1房(UPG12377), G=1房(UPG12379), H=4房+(UPG12513)",
            },
            "2": {
                "type": "high-rise",
                "floors": 34,
                "units_per_floor": 8,
                "unit_labels": ["A", "B", "C", "D", "E", "F", "G", "H"],
                "centanet_upg": {
                    "A": "12445", "B": "12243", "C": "12395", "D": "12417",
                    "E": "12443", "F": "12445", "G": "12498", "H": "12513",
                },
                "unit_sizes_sqft": {
                    "A": {"min": 478, "max": 515, "type": "2房"},
                    "B": {"min": 357, "max": 358, "type": "1房"},
                    "C": {"min": 455, "max": 455, "type": "2房"},
                    "D": {"min": 486, "max": 486, "type": "2房"},
                    "E": {"min": 480, "max": 507, "type": "2房"},
                    "F": {"min": 478, "max": 515, "type": "2房"},
                    "G": {"min": 685, "max": 726, "type": "3房"},
                    "H": {"min": 948, "max": 964, "type": "4房或以上"},
                },
                "has_balcony": {
                    "A": True, "B": True, "C": True, "D": True,
                    "E": True, "F": True, "G": True, "H": True,
                },
                "notes": "Centanet驗證：A/F=2房(UPG12445), B=1房(UPG12243), C=2房(UPG12395), D=2房(UPG12417), E=2房(UPG12443), G=3房(UPG12498), H=4房+(UPG12513)",
            },
            "8": {
                "type": "high-rise",
                "floors": 34,
                "units_per_floor": 8,
                "unit_labels": ["A", "B", "C", "D", "E", "F", "G", "H"],
                "centanet_upg": {
                    "A": "12377", "B": "12393", "C": "12445", "D": "12504",
                    "E": "12239", "F": "12503", "G": "12498", "H": "12513",
                },
                "unit_sizes_sqft": {
                    "A": {"min": 371, "max": 372, "type": "1房"},
                    "B": {"min": 431, "max": 453, "type": "2房"},
                    "C": {"min": 478, "max": 515, "type": "2房"},
                    "D": {"min": 797, "max": 797, "type": "3房"},
                    "E": {"min": 348, "max": 356, "type": "1房"},
                    "F": {"min": 793, "max": 793, "type": "3房"},
                    "G": {"min": 685, "max": 726, "type": "3房"},
                    "H": {"min": 948, "max": 964, "type": "4房或以上"},
                },
                "has_balcony": {
                    "A": True, "B": True, "C": True, "D": True,
                    "E": True, "F": True, "G": True, "H": True,
                },
                "notes": "Centanet驗證：A=1房(UPG12377), B=2房(UPG12393), C=2房(UPG12445), D=3房(UPG12504), E=1房(UPG12239), F=3房(UPG12503), G=3房(UPG12498), H=4房+(UPG12513)",
            },
            "9": {
                "type": "high-rise",
                "floors": 34,
                "units_per_floor": 8,
                "unit_labels": ["A", "B", "C", "D", "E", "F", "G", "H"],
                "centanet_upg": {
                    "A": "12513", "B": "12393", "C": "12381", "D": "12234",
                    "E": "12448", "F": "12447", "G": "12498", "H": "12513",
                },
                "unit_sizes_sqft": {
                    "A": {"min": 948, "max": 964, "type": "4房或以上"},
                    "B": {"min": 431, "max": 453, "type": "2房"},
                    "C": {"min": 351, "max": 377, "type": "1房"},
                    "D": {"min": 325, "max": 350, "type": "1房"},
                    "E": {"min": 632, "max": 632, "type": "3房"},
                    "F": {"min": 605, "max": 605, "type": "3房"},
                    "G": {"min": 685, "max": 726, "type": "3房"},
                    "H": {"min": 948, "max": 964, "type": "4房或以上"},
                },
                "has_balcony": {
                    "A": True, "B": True, "C": True, "D": True,
                    "E": True, "F": True, "G": True, "H": True,
                },
                "notes": "Centanet驗證：A=4房+(UPG12513), B=2房(UPG12393), C=1房(UPG12381), D=1房(UPG12234), E=3房(UPG12448), F=3房(UPG12447), G=3房(UPG12498), H=4房+(UPG12513)",
            },
            # ─── 低座 (6層) ───
            "3": {
                "type": "low-rise",
                "floors": 6,
                "units_per_floor": 8,
                "unit_labels": ["A", "B", "C", "D", "E", "F", "G", "H"],
                "centanet_upg": {
                    "A": "12516", "B": "12516", "C": "12229", "D": "12498",
                    "E": "12498", "F": "12239", "G": "12375", "H": "12413",
                },
                "unit_sizes_sqft": {
                    "A": {"min": 1216, "max": 1225, "type": "3房(特色)"},
                    "B": {"min": 1216, "max": 1225, "type": "3房(特色)"},
                    "C": {"min": 334, "max": 337, "type": "1房"},
                    "D": {"min": 685, "max": 726, "type": "3房"},
                    "E": {"min": 685, "max": 726, "type": "3房"},
                    "F": {"min": 348, "max": 356, "type": "1房"},
                    "G": {"min": 358, "max": 363, "type": "1房"},
                    "H": {"min": 475, "max": 480, "type": "2房"},
                },
                "has_balcony": {
                    "A": True, "B": True, "C": True, "D": True,
                    "E": True, "F": True, "G": True, "H": True,
                },
                "notes": "Centanet驗證：A/B=3房特色(UPG12516), C=1房(UPG12229), D/E=3房(UPG12498), F=1房(UPG12239), G=1房(UPG12375), H=2房(UPG12413)",
            },
            "5": {
                "type": "low-rise",
                "floors": 6,
                "units_per_floor": 8,
                "unit_labels": ["A", "B", "C", "D", "E", "F", "G", "H"],
                "centanet_upg": {
                    "A": "12498", "B": "12375", "C": "12402", "D": "12413",
                    "E": "12375", "F": "12498", "G": "12498", "H": "12513",
                },
                "unit_sizes_sqft": {
                    "A": {"min": 685, "max": 726, "type": "3房"},
                    "B": {"min": 358, "max": 363, "type": "1房"},
                    "C": {"min": 446, "max": 472, "type": "2房"},
                    "D": {"min": 475, "max": 480, "type": "2房"},
                    "E": {"min": 358, "max": 363, "type": "1房"},
                    "F": {"min": 685, "max": 726, "type": "3房"},
                    "G": {"min": 685, "max": 726, "type": "3房"},
                    "H": {"min": 948, "max": 964, "type": "4房或以上"},
                },
                "has_balcony": {
                    "A": True, "B": True, "C": True, "D": True,
                    "E": True, "F": True, "G": True, "H": True,
                },
                "notes": "Centanet驗證：A/F/G=3房(UPG12498), B/E=1房(UPG12375), C=2房(UPG12402), D=2房(UPG12413), H=4房+(UPG12513)",
            },
            "6": {
                "type": "low-rise",
                "floors": 6,
                "units_per_floor": 8,
                "unit_labels": ["A", "B", "C", "D", "E", "F", "G", "H"],
                "centanet_upg": {
                    "A": "12402", "B": "12229", "C": "12229", "D": "12498",
                    "E": "12498", "F": "12239", "G": "12498", "H": "12413",
                },
                "unit_sizes_sqft": {
                    "A": {"min": 446, "max": 472, "type": "2房"},
                    "B": {"min": 334, "max": 337, "type": "1房"},
                    "C": {"min": 334, "max": 337, "type": "1房"},
                    "D": {"min": 685, "max": 726, "type": "3房"},
                    "E": {"min": 685, "max": 726, "type": "3房"},
                    "F": {"min": 348, "max": 356, "type": "1房"},
                    "G": {"min": 685, "max": 726, "type": "3房"},
                    "H": {"min": 475, "max": 480, "type": "2房"},
                },
                "has_balcony": {
                    "A": True, "B": True, "C": True, "D": True,
                    "E": True, "F": True, "G": True, "H": True,
                },
                "notes": "Centanet驗證：A=2房(UPG12402), B/C=1房(UPG12229), D/E/G=3房(UPG12498), F=1房(UPG12239), H=2房(UPG12413)",
            },
            "7": {
                "type": "low-rise",
                "floors": 6,
                "units_per_floor": 8,
                "unit_labels": ["A", "B", "C", "D", "E", "F", "G", "H"],
                "centanet_upg": {
                    "A": "12498", "B": "12229", "C": "12402", "D": "12413",
                    "E": "12375", "F": "12498", "G": "12498", "H": "12513",
                },
                "unit_sizes_sqft": {
                    "A": {"min": 685, "max": 726, "type": "3房"},
                    "B": {"min": 334, "max": 337, "type": "1房"},
                    "C": {"min": 446, "max": 472, "type": "2房"},
                    "D": {"min": 475, "max": 480, "type": "2房"},
                    "E": {"min": 358, "max": 363, "type": "1房"},
                    "F": {"min": 685, "max": 726, "type": "3房"},
                    "G": {"min": 685, "max": 726, "type": "3房"},
                    "H": {"min": 948, "max": 964, "type": "4房或以上"},
                },
                "has_balcony": {
                    "A": True, "B": True, "C": True, "D": True,
                    "E": True, "F": True, "G": True, "H": True,
                },
                "notes": "Centanet驗證：A/F/G=3房(UPG12498), B/E=1房(UPG12229/12375), C=2房(UPG12402), D=2房(UPG12413), H=4房+(UPG12513)",
            },
        },
    },
}


def get_layout(estate_id: int, block: str) -> dict | None:
    """Get known layout for a specific block.
    
    First checks hardcoded data, then falls back to estate_research.
    """
    # Check hardcoded data first
    estate = KNOWN_LAYOUTS.get(estate_id)
    if estate:
        layout = estate["blocks"].get(str(block))
        if layout:
            return layout

    # Fall back to dynamic research
    try:
        from agents.estate_research import research_estate
        from src.database.db import SessionLocal
        from src.database.models import Estate

        db = SessionLocal()
        estate_obj = db.query(Estate).filter(Estate.id == estate_id).first()
        db.close()

        if estate_obj:
            # Try to find slug from floor_plan_agent
            from agents.floor_plan_agent import ESTATE_28HSE_SLUGS
            slug = ESTATE_28HSE_SLUGS.get(estate_id)
            if slug:
                research = research_estate(slug)
                if research and not research.get("error"):
                    ref = research.get("reference_layout", {}).get("blocks", {}).get(str(block))
                    if ref:
                        return ref
    except Exception:
        pass

    return None


def get_unit_count(estate_id: int, block: str) -> int | None:
    """Get expected unit count for a block."""
    layout = get_layout(estate_id, block)
    if not layout:
        return None
    return layout["units_per_floor"]


def validate_ai_analysis(estate_id: int, block: str, ai_units: list[dict]) -> dict:
    """Validate AI analysis against known layout.
    
    Returns:
        {
            "match": bool,
            "expected_units": int,
            "actual_units": int,
            "unit_label_match": bool,
            "warnings": list[str],
        }
    """
    layout = get_layout(estate_id, block)
    if not layout:
        return {"match": False, "warnings": ["No known layout for this block"]}

    expected_labels = set(layout["unit_labels"])
    actual_labels = set(u.get("unit", "") for u in ai_units)
    
    warnings = []
    
    # Check unit count
    if len(ai_units) != layout["units_per_floor"]:
        warnings.append(
            f"Unit count mismatch: expected {layout['units_per_floor']}, "
            f"got {len(ai_units)}"
        )
    
    # Check unit labels
    unknown_labels = actual_labels - expected_labels
    if unknown_labels:
        warnings.append(f"Unknown unit labels: {unknown_labels}")
    
    missing_labels = expected_labels - actual_labels
    if missing_labels:
        warnings.append(f"Missing unit labels: {missing_labels}")
    
    return {
        "match": len(warnings) == 0,
        "expected_units": layout["units_per_floor"],
        "actual_units": len(ai_units),
        "expected_labels": sorted(expected_labels),
        "actual_labels": sorted(actual_labels),
        "unit_label_match": len(unknown_labels) == 0,
        "warnings": warnings,
    }
