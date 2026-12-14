"""
Floor Plan Evaluation Harness

Compares AI-analyzed room data against ground truth to compute accuracy metrics.

Usage:
    uv run python scripts/evaluate_floor_plans.py [--ground-truth path/to/ground-truth.json]
"""

import json
import sqlite3
import sys
from pathlib import Path
from dataclasses import dataclass, asdict

DB_PATH = Path("data/hk_flat_finder.db")
GROUND_TRUTH_PATH = Path("data/ground_truth.json")
REPORT_PATH = Path("data/evaluation_report.json")


@dataclass
class RoomMetrics:
    name: str
    width_mae: float | None  # mean absolute error in mm
    length_mae: float | None
    area_mae: float | None  # in sqft
    position_match: bool | None
    window_side_match: bool | None
    compass_match: bool | None


@dataclass
class UnitMetrics:
    estate_id: int
    block: str
    flat: str
    room_count_match: bool
    rooms_detected: int
    rooms_expected: int
    room_metrics: list[RoomMetrics]
    overall_score: float  # 0-100


def load_ground_truth(path: Path) -> list[dict]:
    """Load ground truth from JSON file."""
    if not path.exists():
        print(f"Ground truth file not found: {path}")
        print("Creating sample ground truth from known data...")
        return create_sample_ground_truth()
    return json.loads(path.read_text())


def create_sample_ground_truth() -> list[dict]:
    """Create sample ground truth from building_layouts.py data."""
    # This would be populated from the actual ground truth fixtures
    return []


def load_room_details(db: sqlite3.Connection, estate_id: int, block: str, flat: str) -> list[dict] | None:
    """Load room_details from database."""
    row = db.execute(
        "SELECT room_details FROM floor_plans WHERE estate_id = ? AND block = ? AND flat = ?",
        (estate_id, block, flat),
    ).fetchone()
    if row and row[0]:
        try:
            return json.loads(row[0])
        except json.JSONDecodeError:
            return None
    return None


def compute_room_metrics(predicted: dict, expected: dict) -> RoomMetrics:
    """Compute accuracy metrics for a single room."""
    # Dimension MAE
    width_mae = None
    length_mae = None
    area_mae = None

    if predicted.get("width_mm") and expected.get("width_mm"):
        width_mae = abs(predicted["width_mm"] - expected["width_mm"])
    if predicted.get("length_mm") and expected.get("length_mm"):
        length_mae = abs(predicted["length_mm"] - expected["length_mm"])

    if predicted.get("area_sqft") and expected.get("area_sqft"):
        area_mae = abs(predicted["area_sqft"] - expected["area_sqft"])

    # Position match
    position_match = None
    if predicted.get("position") and expected.get("position"):
        position_match = predicted["position"] == expected["position"]

    # Window side match
    window_side_match = None
    if predicted.get("window_side") is not None and expected.get("window_side") is not None:
        window_side_match = predicted["window_side"] == expected["window_side"]

    # Compass match
    compass_match = None
    if predicted.get("window_facing") and expected.get("window_facing"):
        compass_match = predicted["window_facing"] == expected["window_facing"]

    return RoomMetrics(
        name=expected.get("name", "unknown"),
        width_mae=width_mae,
        length_mae=length_mae,
        area_mae=area_mae,
        position_match=position_match,
        window_side_match=window_side_match,
        compass_match=compass_match,
    )


def evaluate_unit(predicted_rooms: list[dict], expected_rooms: list[dict]) -> UnitMetrics:
    """Evaluate a single unit's analysis against ground truth."""
    room_count_match = len(predicted_rooms) == len(expected_rooms)

    room_metrics = []
    for expected in expected_rooms:
        # Find matching predicted room by name
        predicted = None
        for p in predicted_rooms:
            if p.get("name") == expected.get("name"):
                predicted = p
                break

        if predicted:
            room_metrics.append(compute_room_metrics(predicted, expected))
        else:
            # Room not detected — all metrics are failures
            room_metrics.append(RoomMetrics(
                name=expected.get("name", "unknown"),
                width_mae=None,
                length_mae=None,
                area_mae=None,
                position_match=False,
                window_side_match=False,
                compass_match=False,
            ))

    # Compute overall score
    score = 100.0
    for rm in room_metrics:
        if rm.width_mae is not None and rm.width_mae > 200:
            score -= 5
        if rm.length_mae is not None and rm.length_mae > 200:
            score -= 5
        if rm.position_match is False:
            score -= 10
        if rm.window_side_match is False:
            score -= 10
        if rm.compass_match is False:
            score -= 5
    if not room_count_match:
        score -= 15

    return UnitMetrics(
        estate_id=0,
        block="",
        flat="",
        room_count_match=room_count_match,
        rooms_detected=len(predicted_rooms),
        rooms_expected=len(expected_rooms),
        room_metrics=room_metrics,
        overall_score=max(0, score),
    )


def aggregate_metrics(units: list[UnitMetrics]) -> dict:
    """Compute aggregate accuracy metrics across all units."""
    if not units:
        return {}

    # Dimension accuracy
    width_errors = []
    length_errors = []
    area_errors = []
    position_correct = 0
    window_correct = 0
    compass_correct = 0
    total_rooms = 0

    for unit in units:
        for rm in unit.room_metrics:
            total_rooms += 1
            if rm.width_mae is not None:
                width_errors.append(rm.width_mae)
            if rm.length_mae is not None:
                length_errors.append(rm.length_mae)
            if rm.area_mae is not None:
                area_errors.append(rm.area_mae)
            if rm.position_match is True:
                position_correct += 1
            if rm.window_side_match is True:
                window_correct += 1
            if rm.compass_match is True:
                compass_correct += 1

    return {
        "total_units": len(units),
        "total_rooms": total_rooms,
        "avg_score": sum(u.overall_score for u in units) / len(units),
        "dimension_accuracy": {
            "width_mae_mm": sum(width_errors) / len(width_errors) if width_errors else None,
            "length_mae_mm": sum(length_errors) / len(length_errors) if length_errors else None,
            "area_mae_sqft": sum(area_errors) / len(area_errors) if area_errors else None,
        },
        "position_accuracy": position_correct / total_rooms if total_rooms > 0 else None,
        "window_side_accuracy": window_correct / total_rooms if total_rooms > 0 else None,
        "compass_accuracy": compass_correct / total_rooms if total_rooms > 0 else None,
        "room_count_accuracy": sum(1 for u in units if u.room_count_match) / len(units),
    }


def main():
    import argparse
    parser = argparse.ArgumentParser(description="Evaluate floor plan analysis accuracy")
    parser.add_argument("--ground-truth", type=Path, default=GROUND_TRUTH_PATH)
    parser.add_argument("--db", type=Path, default=DB_PATH)
    parser.add_argument("--output", type=Path, default=REPORT_PATH)
    args = parser.parse_args()

    # Load data
    gt_data = load_ground_truth(args.ground_truth)
    if not gt_data:
        print("No ground truth data available. Exiting.")
        sys.exit(1)

    db = sqlite3.connect(args.db)

    # Evaluate each unit
    units = []
    for gt in gt_data:
        estate_id = gt["estate_id"]
        block = gt["block"]
        flat = gt["flat"]
        expected_rooms = gt["rooms"]

        predicted_rooms = load_room_details(db, estate_id, block, flat)
        if predicted_rooms is None:
            print(f"  Skipping {estate_id}/{block}/{flat}: no room_details in DB")
            continue

        metrics = evaluate_unit(predicted_rooms, expected_rooms)
        metrics.estate_id = estate_id
        metrics.block = block
        metrics.flat = flat
        units.append(metrics)

        print(f"  {estate_id}/{block}/{flat}: score={metrics.overall_score:.0f}, "
              f"rooms={metrics.rooms_detected}/{metrics.rooms_expected}")

    # Aggregate
    report = {
        "units": [asdict(u) for u in units],
        "aggregate": aggregate_metrics(units),
    }

    # Save
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2, ensure_ascii=False))
    print(f"\nReport saved to {args.output}")

    # Print summary
    agg = report["aggregate"]
    print(f"\n=== Summary ===")
    print(f"Units evaluated: {agg.get('total_units', 0)}")
    print(f"Rooms evaluated: {agg.get('total_rooms', 0)}")
    print(f"Average score: {agg.get('avg_score', 0):.1f}")
    dim = agg.get("dimension_accuracy", {})
    if dim.get("width_mae_mm") is not None:
        print(f"Width MAE: {dim['width_mae_mm']:.0f}mm")
    if dim.get("length_mae_mm") is not None:
        print(f"Length MAE: {dim['length_mae_mm']:.0f}mm")
    if dim.get("area_mae_sqft") is not None:
        print(f"Area MAE: {dim['area_mae_sqft']:.1f} sqft")
    print(f"Position accuracy: {agg.get('position_accuracy', 0):.1%}")
    print(f"Window side accuracy: {agg.get('window_side_accuracy', 0):.1%}")
    print(f"Compass accuracy: {agg.get('compass_accuracy', 0):.1%}")
    print(f"Room count accuracy: {agg.get('room_count_accuracy', 0):.1%}")


if __name__ == "__main__":
    main()
