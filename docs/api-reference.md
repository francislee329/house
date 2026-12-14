# API Reference

Base URL: `http://localhost:8000/api`

## GET /estates

List all estates with summary stats.

**Response:**
```json
[
  {
    "id": 1,
    "name": "美孚新邨",
    "name_en": "Mei Foo Sun Chuen",
    "district": "Lai Chi Kok",
    "region": "Kowloon",
    "nearest_mtr": "Mei Foo",
    "mtr_walk_minutes": 2,
    "total_units": 9980,
    "building_age_years": 53,
    "avg_price_per_sqft": 10687,
    "transaction_count_30d": 30,
    "school_net": "62"
  }
]
```

## GET /estates/{id}

Get estate detail with metadata and price history.

**Response:**
```json
{
  "id": 1,
  "name": "美孚新邨",
  "name_en": "Mei Foo Sun Chuen",
  "district": "Lai Chi Kok",
  "region": "Kowloon",
  "nearest_mtr": "Mei Foo",
  "mtr_walk_minutes": 2,
  "total_units": 9980,
  "building_age_years": 53,
  "developer": "New World / Sino Land",
  "school_net": "62",
  "facilities": ["swimming_pool", "gym", "playground"],
  "unit_layouts": ["1房", "2房", "3房"],
  "avg_price_per_sqft": 10687,
  "price_range": {"min": 8897, "max": 13371},
  "price_history": [
    {"month": "2026-07", "avg_price_per_sqft": 10622, "volume": 18}
  ]
}
```

## GET /listings

Search and filter current listings.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| estate_id | int | Filter by estate |
| min_price | int | Minimum price (HKD) |
| max_price | int | Maximum price (HKD) |
| min_area | int | Minimum area (sqft) |
| bedrooms | int | Number of bedrooms (1, 2, 3) |
| sort_by | string | `value_score`, `price_asc`, `price_desc`, `area_desc` |
| limit | int | Results per page (default 50) |
| offset | int | Pagination offset |

**Response:**
```json
{
  "total": 120,
  "listings": [
    {
      "id": 1,
      "estate_id": 1,
      "estate_name": "美孚新邨",
      "phase": "3期",
      "block": "百老匯街52號",
      "floor": "中層",
      "flat": "C",
      "rooms": "3房",
      "area_sqft": 853,
      "price": 10236000,
      "price_per_sqft": 12000,
      "direction": "東南",
      "source": "centanet",
      "value_score": 82.5
    }
  ]
}
```

## GET /ranking

Get all properties ranked by value score.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| min_price | int | Minimum price |
| max_price | int | Maximum price |
| min_area | int | Minimum area |
| bedrooms | int | Number of bedrooms |
| limit | int | Max results (default 20) |

**Response:**
```json
{
  "ranked": [
    {
      "listing_id": 1,
      "estate_name": "嘉湖山莊",
      "address": "嘉湖山莊 樂湖居 13座 低層 G室",
      "rooms": "3房",
      "area_sqft": 548,
      "price": 4168000,
      "price_per_sqft": 7606,
      "value_score": 91.2,
      "score_breakdown": {
        "price_vs_historical": 85,
        "price_vs_peers": 92,
        "rental_yield": 88,
        "location": 75,
        "building_condition": 95,
        "risk_penalty": 80
      }
    }
  ]
}
```

## GET /transactions

Get recent transactions for an estate.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| estate_id | int | Required. Estate ID |
| limit | int | Max results (default 50) |

**Response:**
```json
{
  "transactions": [
    {
      "date": "2026-08-11",
      "phase": "1期",
      "block": "百老匯街23號",
      "floor": "高層",
      "flat": "K",
      "rooms": "1房",
      "area_sqft": 590,
      "price": 5555000,
      "price_per_sqft": 9415,
      "source": "market"
    }
  ]
}
```

## GET /chart/{estate_id}

Get price history data for charts.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| period | string | `1y`, `3y`, `5y`, `all` |

**Response:**
```json
{
  "estate_name": "美孚新邨",
  "period": "3y",
  "data": [
    {"month": "2023-08", "avg_price_per_sqft": 12500, "volume": 18}
  ]
}
```

## GET /compare

Compare 2-3 listings side by side.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| ids | string | Comma-separated listing IDs |

**Response:**
```json
{
  "listings": [
    {
      "id": 1,
      "estate_name": "美孚新邨",
      "price": 10236000,
      "area_sqft": 853,
      "price_per_sqft": 12000,
      "rooms": "3房",
      "floor": "中層",
      "mtr_walk_minutes": 2,
      "value_score": 82.5,
      "monthly_mortgage": 33900,
      "estimated_rent": 22000,
      "rental_yield": 2.6
    }
  ]
}
```

## GET /transactions/by-room

Get transactions grouped by room type across all estates. Returns avg PSF, rental yield, and mortgage estimates per room type.

**Response:**
```json
{
  "room_groups": [
    {
      "rooms": "1房",
      "avg_price_per_sqft": 13500,
      "avg_rent_per_sqft": 38,
      "rental_yield_pct": 3.38,
      "mortgage_rate_pct": 3.5,
      "transaction_count": 450
    }
  ]
}
```

## GET /transactions/by-room/{estate_id}

Get transactions grouped by room type for a specific estate.

**Response:** Same format as `/transactions/by-room`, filtered to the given estate.

## GET /chart-by-room/{estate_id}

Get price history data grouped by room type for charts.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| period | string | `1y`, `3y`, `5y`, `all` |

**Response:**
```json
{
  "estate_name": "美孚新邨",
  "period": "3y",
  "data": [
    {
      "month": "2026-08",
      "rooms": "2房",
      "avg_price_per_sqft": 12500,
      "volume": 8
    }
  ]
}
```

## GET /investment-analysis/{estate_id}

Get investment analysis including cash flow projection, stress test, transaction costs, bank valuation, and risk factors.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| price | int | Property price (HKD). Uses estate avg if omitted |
| area | int | Area in sqft. Uses estate avg if omitted |

**Response:**
```json
{
  "estate_name": "嘉湖山莊",
  "cash_flow": {
    "monthly_mortgage": 16500,
    "estimated_monthly_rent": 18000,
    "net_monthly_cash_flow": 1500,
    "annual_yield_pct": 4.2
  },
  "stress_test": {
    "rate_plus_2pct": {"monthly_mortgage": 19200, "net_cash_flow": -1200},
    "rate_plus_1pct": {"monthly_mortgage": 17800, "net_cash_flow": 200}
  },
  "transaction_costs": {
    "stamp_duty": 307000,
    "legal_fees": 50000,
    "agent_commission": 102300,
    "total": 459300
  },
  "bank_valuation": {
    "estimated_value": 4200000,
    "loan_amount": 3360000,
    "loan_to_value_pct": 80
  },
  "investment_score": 72,
  "risk_factors": {
    "market_risk": "medium",
    "liquidity_risk": "low",
    "interest_rate_risk": "medium"
  }
}
```

## GET /property-index

Get CCL/CCI property price index history.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| index_type | string | `CCL` or `CCI` |
| region | string | `overall`, `hong_kong`, `kowloon`, `nt_east`, `nt_west` |
| unit_size | string | `all`, `large`, `medium_small` |
| months | int | Number of months of history (default 52) |

**Response:**
```json
{
  "data": [
    {
      "date": "2026-08-28",
      "index_type": "CCL",
      "value": 131.27,
      "change_week_pct": -0.12,
      "change_month_pct": 0.85,
      "region": "overall",
      "unit_size": "all"
    }
  ]
}
```

## GET /property-index/latest

Get the latest CCL and CCI index values.

**Response:**
```json
{
  "ccl": {
    "value": 131.27,
    "change_week_pct": -0.12,
    "change_month_pct": 0.85,
    "date": "2026-08-28"
  },
  "cci": {
    "value": 128.53,
    "change_week_pct": 0.05,
    "change_month_pct": 1.02,
    "date": "2026-08-28"
  }
}
```

## GET /new-properties

Get new property listings (一手樓) with optional filters.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| district | string | Filter by district (e.g. `啟德`, `紅磡`) |
| status | string | Filter by status (`出售中`, `即將發售`, `已售罄`) |

**Response:**
```json
{
  "properties": [
    {
      "id": 1,
      "name": "柏蔚森",
      "district": "啟德",
      "developer": "新世界",
      "status": "出售中",
      "starting_price": 5000000,
      "price_per_sqft": 18000,
      "price_per_sqft_2room": 16500,
      "unit_count": 520,
      "peer_estates": [
        {"name": "啟德1號", "avg_price_per_sqft": 17200},
        {"name": "龍譽", "avg_price_per_sqft": 16800}
      ]
    }
  ]
}
```

## GET /floor-plans/{estate_id}

Get floor plans for an estate, including AI-analyzed room details.

**Response:**
```json
{
  "floor_plans": [
    {
      "id": 1,
      "block": "1",
      "flat": "E",
      "image_path": "/path/to/plan.jpg",
      "compass_direction": "S",
      "overall_orientation": "S",
      "room_details": {
        "rooms": [
          {
            "name": "客飯廳",
            "type": "living_dining",
            "window_facing": "S",
            "width_mm": 2700,
            "length_mm": 5250,
            "area_sqft": 151
          }
        ]
      }
    }
  ]
}
```

## GET /floor-plans/image/{filename}

Serve floor plan images. Returns the image file directly.

## POST /floor-plans/analyze

AI-analyze a floor plan image.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| estate_id | int | Estate ID |
| block | string | Block name |
| flat | string | Flat letter |
| image_url | string | URL of the floor plan image |

**Response:** Analysis result with room orientations, compass direction, and overall orientation.

## POST /segment

Segment a floor plan image using ResNet-UNet model.

**Body:** `multipart/form-data` with `file` field, or JSON with `floor_plan_id`.

**Response:**
```json
{
  "id": 1,
  "polygons": {...},
  "model": "resnet34-unet"
}
```

## GET /segment/{id}

Get a cached segmentation result by ID.

## POST /seed/property-index

Scrape and seed CCL/CCI property index data. Returns the count of records seeded.

## POST /seed/new-properties

Scrape and seed new property data. Returns the count of records seeded.
