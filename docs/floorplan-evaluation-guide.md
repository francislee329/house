# Floor Plan Evaluation Guide

## Quick Start

```bash
# Run full evaluation (all estates)
uv run python scripts/evaluate_floorplans.py

# Run evaluation for a single estate
uv run python scripts/evaluate_floorplans.py --estate 204

# Run with verbose output
uv run python scripts/evaluate_floorplans.py --verbose

# Export results to JSON
uv run python scripts/evaluate_floorplans.py --output data/evaluation_report.json
```

## Pipeline Architecture

```
┌───────────────────────────────────────────────────────────────┐
│                    Evaluation Pipeline                         │
│                                                               │
│  ┌──────────┐   ┌──────────┐   ┌──────────┐   ┌──────────┐  │
│  │  1. Load  │──▶│ 2. Load  │──▶│ 3. Load  │──▶│ 4. Run   │  │
│  │  Ground   │   │  AI      │   │  Image   │   │  Heuristic│  │
│  │  Truth    │   │  Output  │   │  Refs    │   │  Checks   │  │
│  └──────────┘   └──────────┘   └──────────┘   └──────────┘  │
│                                                       │       │
│                                                       ▼       │
│                                              ┌──────────┐     │
│                                              │ 5. Score │     │
│                                              │  & Grade │     │
│                                              └──────────┘     │
│                                                       │       │
│                                                       ▼       │
│                                              ┌──────────┐     │
│                                              │ 6. Emit  │     │
│                                              │  Report  │     │
│                                              └──────────┘     │
└───────────────────────────────────────────────────────────────┘
```

### Pipeline Stages

| Stage | Description | Input | Output |
|-------|-------------|-------|--------|
| 1. Load Ground Truth | Read verified unit data from `building_layouts.py` | `KNOWN_LAYOUTS` dict | Per-unit expected values |
| 2. Load AI Output | Read results from `floor_plans` DB table | SQLite query | Per-unit AI-detected values |
| 3. Load Image References | Read downloaded floor plan images | `data/floor_plans/` dir | Image paths for visual check |
| 4. Run Heuristic Checks | Apply 10 validation checks | Ground truth + AI output | Check results per unit |
| 5. Score & Grade | Aggregate check results into scores | Check results | Unit + aggregate scores |
| 6. Emit Report | Write JSON report and optional dashboard | Scores | `evaluation_report.json` |

## Heuristic Validation Checks

Each check has a code, severity level, and description. Severity determines impact on the unit's overall score.

| Code | Check | Severity | Description |
|------|-------|----------|-------------|
| `RC-01` | Room Count Match | CRITICAL | AI-detected room count matches ground truth |
| `RC-02` | Room Name Match | HIGH | Each detected room name matches expected (M.B.R., B.R., etc.) |
| `DM-01` | Dimension Accuracy | HIGH | Room dimensions within ±10% of ground truth |
| `DM-02` | Area Calculation | MEDIUM | Computed area (sqft) matches within ±15% of listed area |
| `PS-01` | Position Consistency | HIGH | Room positions relative to entrance are consistent |
| `WD-01` | Window Side Match | CRITICAL | Each room's window side matches expected exterior wall |
| `CP-01` | Compass Direction | CRITICAL | Room window compass directions match `KNOWN_ORIENTATIONS` |
| `CP-02` | Overall Orientation | HIGH | Unit-level overall orientation matches Centanet listing |
| `BL-01` | Balcony Detection | MEDIUM | Balcony presence/absence matches ground truth |
| `KT-01` | Kitchen Type | LOW | Open vs enclosed kitchen matches expected layout |

### Severity Weights

| Severity | Weight | Description |
|----------|--------|-------------|
| CRITICAL | 1.0 | Must be correct — data integrity issue if wrong |
| HIGH | 0.7 | Should be correct — significantly affects user experience |
| MEDIUM | 0.4 | Nice to have — minor impact on data quality |
| LOW | 0.1 | Cosmetic — minimal impact on functionality |

### Score Calculation

```
unit_score = 100 × (Σ check_weight × pass) / (Σ check_weight)
```

Where `check_weight = severity_weight × check_count`.

### Grade Thresholds

| Grade | Score Range | Description |
|-------|-------------|-------------|
| A | 90–100 | All critical checks pass, most high checks pass |
| B | 75–89 | All critical checks pass, some medium checks fail |
| C | 60–74 | At most 1 critical check fails |
| D | 40–59 | Multiple critical checks fail |
| F | 0–39 | Most checks fail, data unreliable |

## Ground Truth Format

Ground truth is defined in `agents/building_layouts.py` as `KNOWN_LAYOUTS`:

```python
KNOWN_LAYOUTS = {
    204: {  # estate_id
        "name": "嘉匯",
        "blocks": {
            "1": {  # block number
                "type": "high-rise",
                "floors": 34,
                "units_per_floor": 8,
                "unit_labels": ["A", "B", "C", "D", "E", "F", "G", "H"],
                "unit_sizes_sqft": {
                    "A": {"min": 480, "max": 507, "type": "2房"},
                    "B": {"min": 480, "max": 507, "type": "2房"},
                    # ...
                },
                "has_balcony": {
                    "A": True, "B": True, "C": True, "D": True,
                    "E": True, "F": True, "G": True, "H": True,
                },
            }
        }
    }
}
```

### Per-Unit Ground Truth Fields

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `unit_labels` | list[str] | Yes | Expected unit labels (A, B, C, ...) |
| `units_per_floor` | int | Yes | Expected number of units per floor |
| `unit_sizes_sqft.{label}.min` | int | Yes | Minimum area in sqft |
| `unit_sizes_sqft.{label}.max` | int | Yes | Maximum area in sqft |
| `unit_sizes_sqft.{label}.type` | str | Yes | Room type (1房, 2房, 3房, etc.) |
| `has_balcony.{label}` | bool | No | Whether unit has a balcony |

### Orientation Ground Truth

Orientations are in `KNOWN_ORIENTATIONS`:

```python
KNOWN_ORIENTATIONS = {
    204: {
        "blocks": {
            "1": {"E": "S", "F": "S", "G": "S"},
            "2": {"B": "NW", "C": "NW", "F": "SW"},
            # ...
        }
    }
}
```

Only Centanet-confirmed directions are included. Units without entries have `None` orientation.

### Extending Ground Truth

To add a new estate:

1. Add estate data to `KNOWN_LAYOUTS` in `agents/building_layouts.py`
2. Add Centanet-confirmed orientations to `KNOWN_ORIENTATIONS`
3. Run scraper to populate floor plan images:
   ```bash
   uv run python agents/floor_plan_agent.py --source centanet <estate_id>
   ```
4. Run evaluation to verify accuracy:
   ```bash
   uv run python scripts/evaluate_floorplans.py --estate <estate_id>
   ```

## Python Harness Usage

### Programmatic Access

```python
from scripts.evaluate_floorplans import FloorPlanEvaluator

evaluator = FloorPlanEvaluator(estate_ids=[204])
results = evaluator.run()

# Access aggregate scores
print(results["aggregate"])
# {
#   "total_units": 64,
#   "avg_score": 82.5,
#   "grade_distribution": {"A": 30, "B": 25, "C": 8, "D": 1, "F": 0}
# }

# Access per-unit results
for unit in results["units"]:
    print(f"{unit['block']}/{unit['flat']}: {unit['overall_score']:.0f} ({unit['grade']})")
```

### Running Individual Checks

```python
from scripts.evaluate_floorplans import run_check

result = run_check(
    check_code="CP-01",
    ai_output={"window_facing": "S", "room_name": "客飯廳"},
    ground_truth={"window_facing": "S", "room_name": "客飯廳"},
)
print(result)  # {"code": "CP-01", "passed": True, "severity": "CRITICAL"}
```

### Comparing Two Analysis Runs

```python
from scripts.evaluate_floorplans import compare_runs

diff = compare_runs(
    run_a="data/evaluation_report.json",
    run_b="data/evaluation_report_v2.json"
)
print(diff["improved"])   # Units that improved score
print(diff["regressed"])  # Units that regressed
```

## Known Limitations

### Data Coverage

- **Only 1 estate with full ground truth**: Currently only 嘉匯 (estate_id 204) has complete `KNOWN_LAYOUTS` data
- **Partial orientations**: Only units with Centanet-confirmed directions have compass ground truth
- **No multi-estate evaluation**: Cannot cross-validate across different building types

### AI Model Limitations

- **No compass from images**: AI cannot read compass roses from Centanet images (they lack compass roses)
- **Room label detection**: Abbreviated labels (M.B.R., B.R.) may be misread in low-resolution images
- **Dimension extraction**: Numbers near walls may be confused with floor numbers or unit prices
- **Balcony detection**: Small balconies may be missed, especially in 28Hse building-level plans

### Evaluation Pipeline Limitations

- **Static ground truth**: `KNOWN_LAYOUTS` must be manually updated when new unit types are confirmed
- **No cross-validation**: Cannot verify ground truth against building department records
- **Single-point scoring**: Each unit is scored independently — no correlation check between units in the same block
- **No temporal evaluation**: Cannot track accuracy over time across analysis runs

### Image Quality Issues

- **28Hse images**: Building-level plans are lower resolution, harder to detect individual units
- **Centanet API auth**: Session cookies expire, requiring re-authentication for batch runs
- **Image compression**: Images are compressed for API calls, losing fine detail

## Extension Instructions

### Adding a New Check

1. Define the check function in `scripts/evaluate_floorplans.py`:

```python
def check_NEW_CODE(ai_output: dict, ground_truth: dict) -> dict:
    """Check [description]."""
    passed = <condition>
    return {
        "code": "NW-01",
        "passed": passed,
        "severity": "MEDIUM",
        "message": "Details about what failed" if not passed else None,
    }
```

2. Register it in the checks registry:

```python
HEURISTIC_CHECKS = {
    # ... existing checks ...
    "NW-01": check_NEW_CODE,
}
```

3. Update severity weights if needed:

```python
SEVERITY_WEIGHTS = {
    "CRITICAL": 1.0,
    "HIGH": 0.7,
    "MEDIUM": 0.4,
    "NEW_LEVEL": 0.3,  # Add new severity
}
```

### Adding a New Estate to Evaluation

1. Add ground truth to `agents/building_layouts.py`:

```python
KNOWN_LAYOUTS = {
    # ... existing estates ...
    NEW_ESTATE_ID: {
        "name": " Estate Name",
        "blocks": { ... },
    }
}
```

2. Add Centanet orientations (if available):

```python
KNOWN_ORIENTATIONS = {
    # ... existing estates ...
    NEW_ESTATE_ID: {
        "blocks": {
            "1": {"A": "S", "B": "S"},
        }
    }
}
```

3. Run evaluation:

```bash
uv run python scripts/evaluate_floorplans.py --estate NEW_ESTATE_ID
```

### Custom Scoring Weights

Override default severity weights via CLI:

```bash
uv run python scripts/evaluate_floorplans.py \
  --weight CRITICAL=1.5 \
  --weight HIGH=0.8 \
  --weight MEDIUM=0.5 \
  --weight LOW=0.2
```

Or programmatically:

```python
evaluator = FloorPlanEvaluator(
    severity_weights={"CRITICAL": 1.5, "HIGH": 0.8, "MEDIUM": 0.5, "LOW": 0.2}
)
```

### Generating Dashboards

```bash
# Generate HTML dashboard from evaluation report
uv run python -c "
from scripts.evaluate_floorplans import generate_dashboard
generate_dashboard('data/evaluation_report.json', 'data/evaluation_dashboard.html')
"
```

Dashboard includes:
- Per-unit score cards with pass/fail check details
- Aggregate score distribution chart
- Check-level pass rates across all units
- Severity-weighted score breakdown
