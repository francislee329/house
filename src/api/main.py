import sys
import os
import json
import re
import logging

import httpx
from bs4 import BeautifulSoup

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from fastapi import FastAPI, Query, Depends, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy import func, desc
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from contextlib import asynccontextmanager

from database.db import SessionLocal, init_db
from database.models import Estate, Listing, Transaction, PriceHistory, FloorPlan, PropertyIndex, NewProperty, NewPropertyPriceList, NewPropertyTransaction
from analysis.scoring import compute_value_score
from analysis.location import load_estates_metadata
from analysis.developers import DEVELOPERS, RATING_COLORS
from analysis.school_nets import get_school_net_info

logger = logging.getLogger(__name__)

MORTGAGE_RATE = 0.035
LTV_RATIO = 0.7
LOAN_TERM_YEARS = 25
UNEMPLOYMENT_MONTHS = 6
AGENT_FEE_RATE = 0.01
STAMP_DUTY_RATE = 0.0225
RATES_ANNUAL = 0.003
GOVT_RENT_ANNUAL = 0.03
PROPERTY_TAX_RATE = 0.15


def _compute_monthly_mortgage(price: float) -> dict:
    loan = price * LTV_RATIO
    monthly_rate = MORTGAGE_RATE / 12
    n = LOAN_TERM_YEARS * 12
    if monthly_rate > 0:
        monthly = loan * monthly_rate / (1 - (1 + monthly_rate) ** (-n))
    else:
        monthly = loan / n
    total_interest = monthly * n - loan
    return {
        "loan_amount": round(loan),
        "monthly_payment": round(monthly),
        "total_interest": round(total_interest),
        "total_cost": round(loan + total_interest),
    }


def _compute_cash_flow(price: float, area_sqft: int, rent_per_sqft: float) -> dict:
    mortgage = _compute_monthly_mortgage(price)
    est_rent = rent_per_sqft * area_sqft
    net = est_rent - mortgage["monthly_payment"]
    annual_yield = (rent_per_sqft * 12) / (price / area_sqft) if price > 0 else 0
    return {
        "estimated_monthly_rent": round(est_rent),
        "monthly_mortgage": mortgage["monthly_payment"],
        "net_monthly_cashflow": round(net),
        "annual_yield_pct": round(annual_yield * 100, 2),
        "mortgage_rate_pct": round(MORTGAGE_RATE * 100, 2),
        "yield_vs_mortgage": round(annual_yield / MORTGAGE_RATE, 2) if MORTGAGE_RATE > 0 else 0,
        "is_positive_cashflow": net >= 0,
    }


def _compute_stress_test(price: float, area_sqft: int, rent_per_sqft: float) -> dict:
    mortgage = _compute_monthly_mortgage(price)
    monthly = mortgage["monthly_payment"]
    savings_needed = monthly * UNEMPLOYMENT_MONTHS
    est_rent = rent_per_sqft * area_sqft
    net = est_rent - monthly
    return {
        "monthly_mortgage": monthly,
        "months_unemployed": UNEMPLOYMENT_MONTHS,
        "savings_needed": round(savings_needed),
        "breakeven_months": round(savings_needed / max(net, 1)),
        "passes_stress_test": savings_needed <= net * UNEMPLOYMENT_MONTHS * 3,
        "rent_covers_mortgage": est_rent >= monthly,
    }


def _compute_transaction_costs(price: float) -> dict:
    stamp_duty = price * STAMP_DUTY_RATE
    agent_fee = price * AGENT_FEE_RATE
    lawyer_fee = 15000
    total_upfront = stamp_duty + agent_fee + lawyer_fee
    return {
        "stamp_duty": round(stamp_duty),
        "agent_fee": round(agent_fee),
        "lawyer_fee": lawyer_fee,
        "total_upfront_cost": round(total_upfront),
        "stamp_duty_pct": STAMP_DUTY_RATE * 100,
    }


def _compute_bank_valuation(price_per_sqft: int, area_sqft: int) -> dict:
    estimated_value = price_per_sqft * area_sqft
    return {
        "estimated_value": estimated_value,
        "lenders_ltv": LTV_RATIO * 100,
        "max_loan": round(estimated_value * LTV_RATIO),
        "min_downpayment": round(estimated_value * (1 - LTV_RATIO)),
    }


def _compute_investment_score(cash_flow: dict, stress: dict, costs: dict, age: int) -> dict:
    score = 50
    if cash_flow["is_positive_cashflow"]:
        score += 20
    if cash_flow["yield_vs_mortgage"] >= 1:
        score += 10
    if stress["passes_stress_test"]:
        score += 10
    if cash_flow["annual_yield_pct"] >= 3.5:
        score += 5
    if age <= 20:
        score += 5
    return {"score": min(score, 100), "verdict": "值得考慮" if score >= 70 else "需要謹慎" if score >= 50 else "不建議"}


def _compute_price_stats(txns: list) -> dict:
    """Compute price statistics from transactions, filtering outliers."""
    prices = [t.price_per_sqft for t in txns if t.price_per_sqft and t.price_per_sqft > 0]
    if not prices:
        return {"min": 0, "max": 0, "median": 0, "avg": 0, "count": 0}

    prices_sorted = sorted(prices)
    n = len(prices_sorted)

    # Median
    if n % 2 == 0:
        median = (prices_sorted[n // 2 - 1] + prices_sorted[n // 2]) / 2
    else:
        median = prices_sorted[n // 2]

    # Filter outliers: remove values outside 1.5x IQR
    q1 = prices_sorted[n // 4]
    q3 = prices_sorted[(n * 3) // 4]
    iqr = q3 - q1
    lower_bound = q1 - 1.5 * iqr
    upper_bound = q3 + 1.5 * iqr
    filtered = [p for p in prices if lower_bound <= p <= upper_bound]

    if not filtered:
        filtered = prices  # fallback

    return {
        "min": min(filtered),
        "max": max(filtered),
        "median": round(median),
        "avg": round(sum(filtered) / len(filtered)),
        "count": n,
        "outlier_count": n - len(filtered),
    }


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield

app = FastAPI(title="HK Flat Value Finder", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

estates_meta = {e["id"]: e for e in load_estates_metadata()}


def _get_peer_avg(db: Session) -> float:
    result = db.query(func.avg(Estate.avg_price_per_sqft)).scalar()
    return result or 10000


def _compute_score(db: Session, listing: Listing, estate: Estate) -> float:
    meta = estates_meta.get(listing.estate_id, {})
    rent_psf = meta.get("rent_per_sqft", 30)
    risk_factors = meta.get("risk_factors", {})
    peer_avg = _get_peer_avg(db)
    hist_avg = estate.avg_price_per_sqft or peer_avg
    score = compute_value_score(
        price_per_sqft=listing.price_per_sqft,
        avg_historical_psf=hist_avg,
        peer_avg_psf=peer_avg,
        rent_per_sqft=rent_psf,
        mtr_walk_minutes=estate.mtr_walk_minutes or 5,
        building_age_years=estate.building_age_years or 40,
        risk_factors=risk_factors,
    )
    return score


def _estate_to_dict(e: Estate) -> dict:
    meta = estates_meta.get(e.id, {})
    dev_name = e.developer or "Unknown"
    dev_info = DEVELOPERS.get(dev_name, DEVELOPERS["Unknown"])
    school_net_info = get_school_net_info(e.school_net or "")
    return {
        "id": e.id,
        "name": e.name,
        "name_en": e.name_en,
        "district": e.district,
        "region": e.region,
        "nearest_mtr": e.nearest_mtr,
        "mtr_walk_minutes": e.mtr_walk_minutes,
        "total_units": e.total_units,
        "building_age_years": e.building_age_years,
        "developer": e.developer,
        "developer_info": dev_info,
        "school_net": e.school_net,
        "school_net_info": school_net_info,
        "avg_price_per_sqft": e.avg_price_per_sqft,
        "facilities": eval(e.facilities) if e.facilities else [],
        "unit_layouts": eval(e.unit_layouts) if e.unit_layouts else [],
        "phases": e.phases,
        "is_group": meta.get("is_group", meta.get("type") == "group"),
        "member_estates": meta.get("member_estates", []),
        "pros": meta.get("pros", []),
        "cons": meta.get("cons", []),
        "user_complaints": meta.get("user_complaints", []),
        "risk_factors": meta.get("risk_factors", {}),
    }


def _listing_to_dict(l: Listing, value_score: float = 0, floor_plan: FloorPlan = None) -> dict:
    d = {
        "id": l.id,
        "estate_id": l.estate_id,
        "phase": l.phase,
        "block": l.block,
        "floor": l.floor,
        "flat": l.flat,
        "rooms": l.rooms,
        "area_sqft": l.area_sqft,
        "price": l.price,
        "price_per_sqft": l.price_per_sqft,
        "direction": l.direction,
        "source": l.source,
        "listing_url": l.listing_url,
        "listed_date": l.listed_date,
        "value_score": value_score,
    }
    if floor_plan:
        d["overall_orientation"] = floor_plan.overall_orientation or "unknown"
        rooms = []
        if floor_plan.rooms:
            try:
                rooms = json.loads(floor_plan.rooms) if isinstance(floor_plan.rooms, str) else floor_plan.rooms
            except (json.JSONDecodeError, TypeError):
                pass
        d["room_windows"] = rooms
    else:
        d["overall_orientation"] = "unknown"
        d["room_windows"] = []
    return d


@app.get("/api/estates")
def list_estates(db: Session = Depends(get_db)):
    thirty_days_ago = (datetime.now() - timedelta(days=30)).strftime("%Y-%m-%d")
    three_months_ago = (datetime.now() - timedelta(days=90)).strftime("%Y-%m-%d")
    estates = db.query(Estate).all()
    results = []
    for e in estates:
        d = _estate_to_dict(e)
        tx_count = db.query(Transaction).filter(
            Transaction.estate_id == e.id,
            Transaction.date >= thirty_days_ago,
        ).count()
        d["transaction_count_30d"] = tx_count

        # Calculate price stats from last 3 months of transactions
        txns = db.query(Transaction).filter(
            Transaction.estate_id == e.id,
            Transaction.date >= three_months_ago,
        ).all()
        # Filter outliers: PSF below 60% of estate average
        if e.avg_price_per_sqft > 0:
            txns = [t for t in txns if t.price_per_sqft and t.price_per_sqft >= e.avg_price_per_sqft * 0.6]
        d["price_range"] = _compute_price_stats(txns)

        results.append(d)
    return results


@app.get("/api/estates/{estate_id}")
def get_estate(estate_id: int, db: Session = Depends(get_db)):
    estate = db.query(Estate).filter(Estate.id == estate_id).first()
    if not estate:
        return {"error": "Estate not found"}
    d = _estate_to_dict(estate)

    if d.get("is_group") and d.get("member_estates"):
        member_ids = d["member_estates"]
        three_months_ago = (datetime.now() - timedelta(days=90)).strftime("%Y-%m-%d")

        # Only use last 3 months of transactions for price_range
        all_txns = db.query(Transaction).filter(
            Transaction.estate_id.in_(member_ids),
            Transaction.date >= three_months_ago,
        ).all()
        # Filter outliers per member estate
        member_estates = {e.id: e for e in db.query(Estate).filter(Estate.id.in_(member_ids)).all()}
        filtered_txns = []
        for t in all_txns:
            me = member_estates.get(t.estate_id)
            if me and me.avg_price_per_sqft > 0 and t.price_per_sqft and t.price_per_sqft < me.avg_price_per_sqft * 0.6:
                continue
            filtered_txns.append(t)
        all_txns = filtered_txns
        all_history = db.query(PriceHistory).filter(PriceHistory.estate_id.in_(member_ids))\
            .order_by(PriceHistory.month).all()

        # Calculate price stats from recent transactions
        d["price_range"] = _compute_price_stats(all_txns)

        monthly = {}
        for h in all_history:
            if h.month not in monthly:
                monthly[h.month] = {"prices": [], "volume": 0}
            monthly[h.month]["prices"].append(h.avg_price_per_sqft)
            monthly[h.month]["volume"] += h.volume
        d["price_history"] = [
            {"month": m, "avg_price_per_sqft": round(sum(v["prices"]) / len(v["prices"])),
             "volume": v["volume"]}
            for m, v in sorted(monthly.items())
        ]

        members = []
        for mid in member_ids:
            me = db.query(Estate).filter(Estate.id == mid).first()
            if me:
                md = _estate_to_dict(me)
                # Only use last 3 months of transactions for each member
                m_txns = db.query(Transaction).filter(
                    Transaction.estate_id == mid,
                    Transaction.date >= three_months_ago,
                ).all()
                md["price_range"] = _compute_price_stats(m_txns)
                md["listing_count"] = len(db.query(Listing).filter(Listing.estate_id == mid).all())
                md["transaction_count_30d"] = len(m_txns)
                members.append(md)
        d["members"] = members
    else:
        listings = db.query(Listing).filter(Listing.estate_id == estate_id).all()
        # Calculate price_range from transactions, filtering outliers
        txns = db.query(Transaction).filter(Transaction.estate_id == estate_id).all()
        estate = db.query(Estate).filter(Estate.id == estate_id).first()
        estate_avg = estate.avg_price_per_sqft if estate else 0
        prices = [t.price_per_sqft for t in txns if t.price_per_sqft and t.price_per_sqft > 0]
        if prices and estate_avg > 0:
            filtered = [p for p in prices if p >= estate_avg * 0.6]
            if not filtered:
                filtered = prices
            d["price_range"] = {"min": min(filtered), "max": max(filtered)}
        else:
            d["price_range"] = {"min": min(prices) if prices else 0, "max": max(prices) if prices else 0}

        history = db.query(PriceHistory).filter(PriceHistory.estate_id == estate_id)\
            .order_by(PriceHistory.month).all()
        d["price_history"] = [{"month": h.month, "avg_price_per_sqft": h.avg_price_per_sqft, "volume": h.volume} for h in history]

    return d


@app.get("/api/listings")
def list_listings(
    estate_id: int = Query(None),
    min_price: int = Query(None),
    max_price: int = Query(None),
    min_area: int = Query(None),
    bedrooms: int = Query(None),
    sort_by: str = Query("value_score"),
    limit: int = Query(50, le=200),
    offset: int = Query(0),
    db: Session = Depends(get_db),
):
    q = db.query(Listing)
    if estate_id:
        q = q.filter(Listing.estate_id == estate_id)
    if min_price:
        q = q.filter(Listing.price >= min_price)
    if max_price:
        q = q.filter(Listing.price <= max_price)
    if min_area:
        q = q.filter(Listing.area_sqft >= min_area)
    if bedrooms:
        room_map = {1: "1房", 2: "2房", 3: "3房"}
        q = q.filter(Listing.rooms == room_map.get(bedrooms, f"{bedrooms}房"))

    all_listings = q.all()
    results = []
    for l in all_listings:
        estate = db.query(Estate).filter(Estate.id == l.estate_id).first()
        score = _compute_score(db, l, estate) if estate else 0
        # Fetch floor plan for room window facing data
        floor_plan = db.query(FloorPlan).filter(
            FloorPlan.estate_id == l.estate_id,
            FloorPlan.block == l.block,
            FloorPlan.flat == l.flat,
        ).first()
        d = _listing_to_dict(l, score.total if hasattr(score, 'total') else score, floor_plan)
        d["estate_name"] = estate.name if estate else ""
        results.append(d)

    sort_keys = {
        "value_score": lambda x: -x["value_score"],
        "price_asc": lambda x: x["price"],
        "price_desc": lambda x: -x["price"],
        "area_desc": lambda x: -x["area_sqft"],
        "price_per_sqft": lambda x: x["price_per_sqft"],
    }
    results.sort(key=sort_keys.get(sort_by, sort_keys["value_score"]))
    total = len(results)
    return {"total": total, "listings": results[offset:offset + limit]}


@app.get("/api/ranking")
def ranking(
    min_price: int = Query(None),
    max_price: int = Query(None),
    min_area: int = Query(None),
    bedrooms: int = Query(None),
    limit: int = Query(20, le=100),
    db: Session = Depends(get_db),
):
    q = db.query(Listing)
    if min_price:
        q = q.filter(Listing.price >= min_price)
    if max_price:
        q = q.filter(Listing.price <= max_price)
    if min_area:
        q = q.filter(Listing.area_sqft >= min_area)
    if bedrooms:
        room_map = {1: "1房", 2: "2房", 3: "3房"}
        q = q.filter(Listing.rooms == room_map.get(bedrooms, f"{bedrooms}房"))

    all_listings = q.all()
    results = []
    for l in all_listings:
        estate = db.query(Estate).filter(Estate.id == l.estate_id).first()
        if not estate:
            continue
        score = _compute_score(db, l, estate)
        # Fetch floor plan for room window facing data
        floor_plan = db.query(FloorPlan).filter(
            FloorPlan.estate_id == l.estate_id,
            FloorPlan.block == l.block,
            FloorPlan.flat == l.flat,
        ).first()
        rooms_data = []
        if floor_plan and floor_plan.rooms:
            try:
                rooms_data = json.loads(floor_plan.rooms) if isinstance(floor_plan.rooms, str) else floor_plan.rooms
            except (json.JSONDecodeError, TypeError):
                pass
        results.append({
            "listing_id": l.id,
            "estate_name": estate.name,
            "address": f"{estate.name} {l.phase} {l.block} {l.floor} {l.flat}室",
            "rooms": l.rooms,
            "area_sqft": l.area_sqft,
            "price": l.price,
            "price_per_sqft": l.price_per_sqft,
            "value_score": score.total,
            "overall_orientation": floor_plan.overall_orientation if floor_plan else "unknown",
            "room_windows": rooms_data,
            "score_breakdown": {
                "price_vs_historical": score.price_vs_historical,
                "price_vs_peers": score.price_vs_peers,
                "rental_yield": score.rental_yield,
                "location": score.location,
                "building_condition": score.building_condition,
                "risk_penalty": score.risk_penalty,
            },
        })

    results.sort(key=lambda x: -x["value_score"])
    return {"ranked": results[:limit]}


@app.get("/api/transactions")
def list_transactions(estate_id: int = Query(...), limit: int = Query(50, le=200), db: Session = Depends(get_db)):
    estate = db.query(Estate).filter(Estate.id == estate_id).first()
    estate_avg = estate.avg_price_per_sqft if estate else 0
    txns = db.query(Transaction).filter(Transaction.estate_id == estate_id)\
        .order_by(desc(Transaction.date)).limit(limit * 3).all()  # fetch extra to account for filtering
    # Filter outliers: PSF below 60% of estate average
    if estate_avg > 0:
        txns = [t for t in txns if t.price_per_sqft and t.price_per_sqft >= estate_avg * 0.6]
    return {
        "transactions": [
            {
                "date": t.date,
                "phase": t.phase,
                "block": t.block,
                "floor": t.floor,
                "flat": t.flat,
                "rooms": t.rooms,
                "area_sqft": t.area_sqft,
                "price": t.price,
                "price_per_sqft": t.price_per_sqft,
                "source": t.source,
            }
            for t in txns[:limit]
        ]
    }


@app.get("/api/transactions/by-room/{estate_id}")
def transactions_by_room_estate(estate_id: int, db: Session = Depends(get_db)):
    from collections import defaultdict

    estate = db.query(Estate).filter(Estate.id == estate_id).first()
    if not estate:
        return {"error": "Estate not found"}

    meta = estates_meta.get(estate_id, {})
    base_rent_psf = meta.get("rent_per_sqft", 30)

    if meta.get("is_group") and meta.get("member_estates"):
        member_ids = meta["member_estates"]
        txns = db.query(Transaction).filter(Transaction.estate_id.in_(member_ids))\
            .order_by(desc(Transaction.date)).all()
    else:
        txns = db.query(Transaction).filter(Transaction.estate_id == estate_id)\
            .order_by(desc(Transaction.date)).all()

    # Filter outliers: PSF below 60% of estate average
    estate_avg = estate.avg_price_per_sqft if estate else 0
    if estate_avg > 0:
        txns = [t for t in txns if t.price_per_sqft and t.price_per_sqft >= estate_avg * 0.6]

    room_groups = defaultdict(list)
    for t in txns:
        rooms = t.rooms or ""
        if rooms in ("1房", "2房", "3房"):
            room_groups[rooms].append(t)

    room_rent_factors = {"1房": 1.1, "2房": 1.0, "3房": 0.9}

    result = {}
    for room_type in ("1房", "2房", "3房"):
        group = room_groups.get(room_type, [])
        monthly = defaultdict(list)
        for t in group:
            month = t.date[:7] if t.date else ""
            if month:
                monthly[month].append(t.price_per_sqft)

        months = sorted(monthly.keys())
        data = []
        for m in months:
            prices = monthly[m]
            data.append({
                "month": m,
                "avg_price_per_sqft": round(sum(prices) / len(prices)),
                "volume": len(prices),
            })

        all_prices = [t.price_per_sqft for t in group if t.price_per_sqft]
        avg_psf = round(sum(all_prices) / len(all_prices)) if all_prices else 0

        rent_factor = room_rent_factors.get(room_type, 1.0)
        avg_rent_psf = round(base_rent_psf * rent_factor)

        annual_yield = (avg_rent_psf * 12) / avg_psf if avg_psf > 0 else 0
        yield_pct = round(annual_yield * 100, 2)
        mortgage_pct = round(MORTGAGE_RATE * 100, 2)
        ratio = round(annual_yield / MORTGAGE_RATE, 2) if MORTGAGE_RATE > 0 else 0

        result[room_type] = {
            "data": data,
            "avg_price_per_sqft": avg_psf,
            "avg_rent_per_sqft": avg_rent_psf,
            "rental_yield_pct": yield_pct,
            "mortgage_rate_pct": mortgage_pct,
            "yield_to_mortgage_ratio": ratio,
            "count": len(group),
        }

    return {"estate_name": estate.name, "rooms": result}


@app.get("/api/transactions/by-room")
def transactions_by_room(db: Session = Depends(get_db)):
    from collections import defaultdict

    txns = db.query(Transaction).order_by(desc(Transaction.date)).all()

    # Load estate averages for outlier filtering
    estate_avgs = {e.id: e.avg_price_per_sqft for e in db.query(Estate).all()}

    # Filter outliers per estate
    filtered_txns = []
    for t in txns:
        avg = estate_avgs.get(t.estate_id, 0)
        if avg > 0 and t.price_per_sqft and t.price_per_sqft < avg * 0.6:
            continue
        filtered_txns.append(t)
    txns = filtered_txns

    room_groups = defaultdict(list)
    for t in txns:
        rooms = t.rooms or ""
        if rooms in ("1房", "2房", "3房"):
            room_groups[rooms].append(t)

    estate_rents = {}
    for eid, meta in estates_meta.items():
        estate_rents[eid] = meta.get("rent_per_sqft", 30)

    result = {}
    for room_type in ("1房", "2房", "3房"):
        group = room_groups.get(room_type, [])
        monthly = defaultdict(list)
        for t in group:
            month = t.date[:7] if t.date else ""
            if month:
                monthly[month].append(t.price_per_sqft)

        months = sorted(monthly.keys())
        data = []
        for m in months:
            prices = monthly[m]
            data.append({
                "month": m,
                "avg_price_per_sqft": round(sum(prices) / len(prices)),
                "volume": len(prices),
            })

        all_prices = [t.price_per_sqft for t in group if t.price_per_sqft]
        avg_psf = round(sum(all_prices) / len(all_prices)) if all_prices else 0

        rents = [estate_rents.get(t.estate_id, 30) for t in group]
        avg_rent_psf = round(sum(rents) / len(rents)) if rents else 30

        annual_yield = (avg_rent_psf * 12) / avg_psf if avg_psf > 0 else 0
        yield_pct = round(annual_yield * 100, 2)
        mortgage_pct = round(MORTGAGE_RATE * 100, 2)
        ratio = round(annual_yield / MORTGAGE_RATE, 2) if MORTGAGE_RATE > 0 else 0

        result[room_type] = {
            "data": data,
            "avg_price_per_sqft": avg_psf,
            "avg_rent_per_sqft": avg_rent_psf,
            "rental_yield_pct": yield_pct,
            "mortgage_rate_pct": mortgage_pct,
            "yield_to_mortgage_ratio": ratio,
            "count": len(group),
        }

    return result


@app.get("/api/chart/{estate_id}")
def chart_data(estate_id: int, period: str = Query("3y"), db: Session = Depends(get_db)):
    months_map = {"3m": 3, "1y": 12, "3y": 36, "5y": 60, "all": 999}
    months = months_map.get(period, 36)
    cutoff = (datetime.now() - timedelta(days=months * 30)).strftime("%Y-%m")
    history = db.query(PriceHistory).filter(
        PriceHistory.estate_id == estate_id,
        PriceHistory.month >= cutoff,
    ).order_by(PriceHistory.month).all()
    estate = db.query(Estate).filter(Estate.id == estate_id).first()

    txns = db.query(Transaction).filter(
        Transaction.estate_id == estate_id,
        Transaction.date >= cutoff,
        Transaction.rooms.in_(["1房", "2房", "3房"]),
    ).all()
    room_monthly: dict = {}
    for t in txns:
        month = t.date[:7]
        if month not in room_monthly:
            room_monthly[month] = {"1房": [], "2房": [], "3房": []}
        if t.rooms in room_monthly[month]:
            room_monthly[month][t.rooms].append(t.price_per_sqft)

    room_map: dict = {}
    for room_type in ["1房", "2房", "3房"]:
        room_map[room_type] = {}
        for month, prices in room_monthly.items():
            if prices[room_type]:
                room_map[room_type][month] = round(sum(prices[room_type]) / len(prices[room_type]))

    data = []
    for h in history:
        row: dict = {"month": h.month, "avg_price_per_sqft": h.avg_price_per_sqft, "volume": h.volume}
        for room_type in ["1房", "2房", "3房"]:
            row[f"avg_psf_{room_type}"] = room_map.get(room_type, {}).get(h.month)
        data.append(row)

    return {
        "estate_name": estate.name if estate else "",
        "period": period,
        "data": data,
    }


@app.get("/api/chart-by-room/{estate_id}")
def chart_data_by_room(estate_id: int, period: str = Query("3y"), db: Session = Depends(get_db)):
    months_map = {"3m": 3, "1y": 12, "3y": 36, "5y": 60, "all": 999}
    months = months_map.get(period, 36)
    cutoff = (datetime.now() - timedelta(days=months * 30)).strftime("%Y-%m")

    txns = db.query(Transaction).filter(
        Transaction.estate_id == estate_id,
        Transaction.date >= cutoff,
        Transaction.rooms.in_(["1房", "2房", "3房"]),
    ).all()

    monthly = {}
    for t in txns:
        month = t.date[:7]
        if month not in monthly:
            monthly[month] = {"1房": [], "2房": [], "3房": []}
        if t.rooms in monthly[month]:
            monthly[month][t.rooms].append(t.price_per_sqft)

    data = []
    for month in sorted(monthly.keys()):
        row = {"month": month}
        for room_type in ["1房", "2房", "3房"]:
            prices = monthly[month][room_type]
            row[f"avg_psf_{room_type}"] = round(sum(prices) / len(prices)) if prices else None
        data.append(row)

    return {"estate_id": estate_id, "period": period, "data": data}


@app.get("/api/investment-analysis/{estate_id}")
def investment_analysis(estate_id: int, price: int = Query(None), area: int = Query(None), db: Session = Depends(get_db)):
    estate = db.query(Estate).filter(Estate.id == estate_id).first()
    if not estate:
        return {"error": "Estate not found"}
    meta = estates_meta.get(estate_id, {})
    rent_psf = meta.get("rent_per_sqft", 30)
    
    if price and area:
        cash_flow = _compute_cash_flow(price, area, rent_psf)
        stress = _compute_stress_test(price, area, rent_psf)
        costs = _compute_transaction_costs(price)
        valuation = _compute_bank_valuation(price // area if area > 0 else 0, area)
        invest_score = _compute_investment_score(cash_flow, stress, costs, estate.building_age_years)
    else:
        cash_flow = None
        stress = None
        costs = None
        valuation = None
        invest_score = None
    
    return {
        "estate_id": estate_id,
        "estate_name": estate.name,
        "rent_per_sqft": rent_psf,
        "cash_flow": cash_flow,
        "stress_test": stress,
        "transaction_costs": costs,
        "bank_valuation": valuation,
        "investment_score": invest_score,
        "pros": meta.get("pros", []),
        "cons": meta.get("cons", []),
        "risk_factors": meta.get("risk_factors", {}),
    }


@app.get("/api/compare")
def compare(ids: str = Query(...), db: Session = Depends(get_db)):
    id_list = [int(x.strip()) for x in ids.split(",") if x.strip()]
    if len(id_list) < 2 or len(id_list) > 3:
        return {"error": "Please provide 2-3 listing IDs"}
    results = []
    for lid in id_list:
        listing = db.query(Listing).filter(Listing.id == lid).first()
        if not listing:
            continue
        estate = db.query(Estate).filter(Estate.id == listing.estate_id).first()
        meta = estates_meta.get(listing.estate_id, {})
        score = _compute_score(db, listing, estate)
        rent_psf = meta.get("rent_per_sqft", 30)

        cash_flow = _compute_cash_flow(listing.price, listing.area_sqft, rent_psf)
        stress = _compute_stress_test(listing.price, listing.area_sqft, rent_psf)
        costs = _compute_transaction_costs(listing.price)
        valuation = _compute_bank_valuation(listing.price_per_sqft, listing.area_sqft)
        invest_score = _compute_investment_score(cash_flow, stress, costs, estate.building_age_years if estate else 30)

        results.append({
            "id": listing.id,
            "estate_name": estate.name if estate else "",
            "phase": listing.phase,
            "block": listing.block,
            "floor": listing.floor,
            "flat": listing.flat,
            "rooms": listing.rooms,
            "area_sqft": listing.area_sqft,
            "price": listing.price,
            "price_per_sqft": listing.price_per_sqft,
            "mtr_walk_minutes": estate.mtr_walk_minutes if estate else 0,
            "value_score": score.total if hasattr(score, 'total') else score,
            "cash_flow": cash_flow,
            "stress_test": stress,
            "transaction_costs": costs,
            "bank_valuation": valuation,
            "investment_score": invest_score,
            "estate_pros": meta.get("pros", []),
            "estate_cons": meta.get("cons", []),
            "risk_factors": meta.get("risk_factors", {}),
            "developer": estate.developer if estate else "",
            "developer_info": DEVELOPERS.get(estate.developer if estate else "Unknown", DEVELOPERS["Unknown"]),
        })
    return {"listings": results}


@app.get("/api/floor-plans/{estate_id}")
def get_floor_plans(estate_id: int, db: Session = Depends(get_db)):
    """Get floor plan analysis results for an estate."""
    from src.database.models import FloorPlan
    
    plans = db.query(FloorPlan).filter(FloorPlan.estate_id == estate_id).all()
    results = []
    for p in plans:
        rooms_list = []
        if p.rooms:
            try:
                import json as _j
                rooms_list = _j.loads(p.rooms)
            except Exception:
                rooms_list = []
        # Compute image_url from image_path
        image_url = None
        if p.image_path:
            import os as _os
            fname = _os.path.basename(p.image_path)
            image_url = f"/api/floor-plans/image/{fname}"
        results.append({
            "id": p.id,
            "estate_id": p.estate_id,
            "block": p.block,
            "flat": p.flat,
            "image_path": p.image_path,
            "image_url": image_url,
            "compass_found": p.compass_found,
            "compass_direction": p.compass_direction,
            "rooms": rooms_list,
            "room_details": json.loads(p.room_details) if p.room_details else None,
            "overall_orientation": p.overall_orientation,
            "lighting_advice": p.lighting_advice,
            "analyzed_at": str(p.analyzed_at) if p.analyzed_at else None,
            "min_area": p.min_area,
            "max_area": p.max_area,
            "bedroom_category": p.bedroom_category,
            "matched_centanet_type": p.matched_centanet_type,
        })
    return {"floor_plans": results}


@app.get("/api/floor-plans/image/{filename}")
def serve_floor_plan_image(filename: str):
    """Serve a floor plan image file."""
    import os
    base_dir = os.path.join(os.path.dirname(__file__), "..", "..", "data", "floor_plans")
    file_path = os.path.normpath(os.path.join(base_dir, filename))
    # Security: ensure the resolved path is within the floor_plans directory
    if not file_path.startswith(os.path.normpath(base_dir)):
        return {"error": "Invalid path"}
    if not os.path.isfile(file_path):
        return {"error": "File not found"}
    ext = os.path.splitext(filename)[1].lower()
    media_types = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif"}
    return FileResponse(file_path, media_type=media_types.get(ext, "application/octet-stream"))


@app.post("/api/floor-plans/analyze")
async def analyze_floor_plan(
    estate_id: int = Query(...),
    block: str = Query(...),
    flat: str = Query(...),
    image_url: str = Query(...),
    db: Session = Depends(get_db)
):
    """Analyze a floor plan image and store results."""
    import base64
    import io
    import re
    import time
    from PIL import Image
    from src.database.models import FloorPlan
    
    # Download image
    try:
        resp = httpx.get(image_url, timeout=30, follow_redirects=True)
        resp.raise_for_status()
    except Exception as e:
        return {"error": f"Failed to download image: {str(e)}"}
    
    # Compress image for Ollama
    try:
        img = Image.open(io.BytesIO(resp.content))
        img.thumbnail((600, 600), Image.LANCZOS)
        if img.mode == 'RGBA':
            img = img.convert('RGB')
        buf = io.BytesIO()
        img.save(buf, format='JPEG', quality=75)
        image_b64 = base64.b64encode(buf.getvalue()).decode()
    except Exception as e:
        return {"error": f"Failed to process image: {str(e)}"}
    
    # Analyze with Ollama (simple prompt that works with LLaVA 7B)
    prompt = """This is a Hong Kong apartment floor plan.

Return ONLY a JSON object, no markdown fences:
{"facing": "南", "rooms": ["客廳", "主人房", "睡房", "廚房", "廁所"], "has_balcony": true}"""
    
    payload = {
        "model": "llava:7b",
        "prompt": prompt,
        "images": [image_b64],
        "stream": True,
        "options": {"temperature": 0.0, "num_predict": 200}
    }
    
    t0 = time.time()
    try:
        resp = httpx.post(f"{OLLAMA_URL}/api/generate", json=payload, timeout=600)
        resp.raise_for_status()
        
        # Parse streaming response
        result = ""
        for line in resp.text.strip().split("\n"):
            if not line:
                continue
            try:
                data = json.loads(line)
                if not data.get("done"):
                    result += data.get("response", "")
            except json.JSONDecodeError:
                continue
        
        # Strip markdown fences
        clean = result.strip()
        if clean.startswith("```"):
            clean = re.sub(r'^```\w*\n?', '', clean)
            clean = re.sub(r'\n?```$', '', clean)
        
        analysis = json.loads(clean.strip())
        
        # Normalize to our schema
        analysis = {
            "compass_found": True,
            "compass_direction": analysis.get("facing", ""),
            "rooms": analysis.get("rooms", []),
            "has_balcony": analysis.get("has_balcony", False),
            "overall_orientation": analysis.get("facing", ""),
        }
    except Exception as e:
        return {"error": f"Analysis failed: {str(e)}"}
    
    from datetime import datetime
    # Store in database
    existing = db.query(FloorPlan).filter(
        FloorPlan.estate_id == estate_id,
        FloorPlan.block == block,
        FloorPlan.flat == flat,
    ).first()
    
    if existing:
        existing.image_path = image_url
        existing.compass_direction = analysis.get("compass_direction", "")
        existing.rooms = json.dumps(analysis.get("rooms", []))
        existing.overall_orientation = analysis.get("overall_orientation", "")
        existing.compass_found = analysis.get("compass_found", False)
        existing.analyzed_at = datetime.now()
    else:
        db.add(FloorPlan(
            estate_id=estate_id,
            block=block,
            flat=flat,
            image_path=image_url,
            compass_direction=analysis.get("compass_direction", ""),
            rooms=json.dumps(analysis.get("rooms", [])),
            overall_orientation=analysis.get("overall_orientation", ""),
            compass_found=analysis.get("compass_found", False),
            analyzed_at=datetime.now(),
        ))
    
    db.commit()
    
    return {"success": True, "analysis": analysis}


# ── Segmentation endpoints ──────────────────────────────────────────────────

from pathlib import Path as _Path

FLOOR_PLANS_DIR = _Path(__file__).parent.parent.parent / "data" / "floor_plans"
SEGMENTATION_WEIGHTS = _Path(__file__).parent.parent.parent / "weights" / "best.safetensors"


@app.post("/api/segment")
async def segment_floor_plan(
    floor_plan_id: int | None = None,
    file: UploadFile | None = None,
    db: Session = Depends(get_db),
):
    """Segment a floor plan image into wall/door/window polygons.

    Accepts either:
    - floor_plan_id: segment an existing floor plan from the database
    - file: upload a new image file directly
    """
    import json as _json
    import tempfile

    # Determine the image path
    image_path = None
    if floor_plan_id is not None:
        fp = db.query(FloorPlan).filter(FloorPlan.id == floor_plan_id).first()
        if not fp:
            return {"error": f"Floor plan {floor_plan_id} not found"}
        image_path = _Path(fp.image_path) if fp.image_path else None
        if not image_path or not image_path.exists():
            return {"error": "Floor plan image not found on disk"}
    elif file is not None:
        # Save uploaded file to temp location
        suffix = _Path(file.filename).suffix if file.filename else ".png"
        tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
        content = await file.read()
        tmp.write(content)
        tmp.close()
        image_path = _Path(tmp.name)
    else:
        return {"error": "Provide floor_plan_id or upload a file"}

    # Check if weights exist
    if not SEGMENTATION_WEIGHTS.exists():
        return {
            "error": "Segmentation model weights not found",
            "weights_path": str(SEGMENTATION_WEIGHTS),
            "hint": "Download from HuggingFace: curl -L -o weights/best.safetensors https://huggingface.co/Yytsi/floorplan-to-3d-walls/resolve/main/best.safetensors",
        }

    # Run segmentation
    try:
        from src.segmentation.predict import SegmentPredictor

        predictor = SegmentPredictor(
            weights_path=SEGMENTATION_WEIGHTS,
            device="cpu",
        )
        result = predictor.extract(image_path)
    except ImportError as e:
        return {"error": f"Segmentation dependencies not installed: {e}"}
    except Exception as e:
        return {"error": f"Segmentation failed: {str(e)}"}

    # Save result to database if floor_plan_id was provided
    if floor_plan_id is not None:
        fp = db.query(FloorPlan).filter(FloorPlan.id == floor_plan_id).first()
        if fp:
            fp.segmentation_result = _json.dumps(result, ensure_ascii=False)
            fp.segmentation_model = "resnet34-unet"
            fp.segmented_at = datetime.now().isoformat()
            db.commit()

    # Cleanup temp file
    if file is not None and image_path.exists():
        image_path.unlink(missing_ok=True)

    return {
        "success": True,
        "floor_plan_id": floor_plan_id,
        "canvas_size": result["canvas_size"],
        "content_rect": result["content_rect"],
        "polygons": result["polygons"],
        "class_counts": {k: len(v) for k, v in result["polygons"].items()},
    }


@app.get("/api/segment/{floor_plan_id}")
async def get_segmentation_result(
    floor_plan_id: int,
    db: Session = Depends(get_db),
):
    """Get cached segmentation result for a floor plan."""
    import json as _json

    fp = db.query(FloorPlan).filter(FloorPlan.id == floor_plan_id).first()
    if not fp:
        return {"error": f"Floor plan {floor_plan_id} not found"}

    if not fp.segmentation_result:
        return {"error": "No segmentation result available. Run POST /api/segment first."}

    result = _json.loads(fp.segmentation_result)
    return {
        "floor_plan_id": floor_plan_id,
        "model": fp.segmentation_model,
        "segmented_at": fp.segmented_at,
        "canvas_size": result["canvas_size"],
        "content_rect": result["content_rect"],
        "polygons": result["polygons"],
        "class_counts": {k: len(v) for k, v in result["polygons"].items()},
    }


def _scrape_district_peer_estates(district_cn: str) -> list[dict]:
    """Scrape top 3 estates by avg PSF from Centanet listing page for a district."""
    from urllib.parse import quote
    
    _HEADERS = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8",
    }
    
    DISTRICT_URL_MAP = {
        "紅磡": "紅磡", "旺角": "旺角", "油麻地": "油麻地",
        "西南九龍": "西南九龍", "石硤尾": "石硤尾", "柴灣": "柴灣",
        "古洞北": "古洞北", "錦田北": "錦田北", "將軍澳": "將軍澳",
        "九龍": "九龍", "沙田": "沙田", "屯門": "屯門",
    }
    
    district_slug = DISTRICT_URL_MAP.get(district_cn, district_cn)
    url = f"https://hk.centanet.com/findproperty/list/buy/{quote(district_slug)}"
    
    try:
        resp = httpx.get(url, headers=_HEADERS, timeout=20, follow_redirects=True)
        if resp.status_code != 200:
            return []
        soup = BeautifulSoup(resp.text, "html.parser")
        
        # Each listing card is an <a class="property-text">
        cards = soup.select("a.property-text")
        estate_psf: dict[str, list[int]] = {}
        
        for card in cards:
            # Get PSF from .area-price element
            psf_el = card.select_one(".area-price")
            if not psf_el:
                continue
            psf_text = psf_el.get_text()
            psf_match = re.search(r"@\s*\$([\d,]+)", psf_text)
            if not psf_match:
                continue
            psf = int(psf_match.group(1).replace(",", ""))
            
            # Get estate name: text after last "到價提示", before block/floor info
            card_text = card.get_text(" ", strip=True)
            after_prompt = card_text.split("到價提示")[-1] if "到價提示" in card_text else card_text
            
            # Estate name: Chinese name before block/floor/room info
            name_match = re.match(
                r"\s*([^\s]{2,15}(?:\s[^\s]{1,10}){0,2}?)\s+(?:高層|低層|中層|平台|\d+[座棟室]|\d+樓|有寵)",
                after_prompt,
            )
            if not name_match:
                name_match = re.match(r"\s*([^\s]{2,15})\s+(?:紅磡|九龍|香港)", after_prompt)
            if name_match:
                name = name_match.group(1).strip()
                estate_psf.setdefault(name, []).append(psf)
        
        # Compute avg PSF per estate, sort descending, take top 3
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


@app.get("/api/property-index")
async def get_property_index(
    index_type: str = Query(None, description="CCL or CCI"),
    region: str = Query(None, description="overall, hong_kong, kowloon, nt_east, nt_west"),
    unit_size: str = Query(None, description="all, large, medium_small"),
    months: int = Query(12, description="Number of months to return"),
    db: Session = Depends(get_db),
):
    """Return property price index history (CCL/CCI)."""
    query = db.query(PropertyIndex)
    if index_type:
        query = query.filter(PropertyIndex.index_type == index_type.upper())
    if region:
        query = query.filter(PropertyIndex.region == region)
    if unit_size:
        query = query.filter(PropertyIndex.unit_size == unit_size)
    
    records = query.order_by(PropertyIndex.date.desc()).limit(months * 20).all()
    
    return [
        {
            "date": r.date,
            "index_type": r.index_type,
            "value": r.value,
            "change_week_pct": r.change_week_pct,
            "change_month_pct": r.change_month_pct,
            "region": r.region,
            "unit_size": r.unit_size,
        }
        for r in reversed(records)
    ]


@app.get("/api/property-index/latest")
async def get_property_index_latest(
    db: Session = Depends(get_db),
):
    """Return latest CCL and CCI values."""
    results = {}
    for index_type in ["CCL", "CCI"]:
        latest = (
            db.query(PropertyIndex)
            .filter(
                PropertyIndex.index_type == index_type,
                PropertyIndex.region == "overall",
                PropertyIndex.unit_size == "all",
            )
            .order_by(PropertyIndex.date.desc())
            .first()
        )
        if latest:
            results[index_type] = {
                "date": latest.date,
                "value": latest.value,
                "change_week_pct": latest.change_week_pct,
                "change_month_pct": latest.change_month_pct,
            }
    return results


@app.get("/api/new-properties")
async def get_new_properties(
    district: str = Query(None, description="Filter by district"),
    status: str = Query(None, description="Filter by status (出售中, 即將發售, 已售罄)"),
    db: Session = Depends(get_db),
):
    """Return new property listings (一手樓)."""
    query = db.query(NewProperty)
    if district:
        query = query.filter(NewProperty.district.contains(district))
    if status:
        query = query.filter(NewProperty.status == status)
    
    properties = query.order_by(NewProperty.first_sale_date.asc().nullslast()).all()
    
    return [
        {
            "id": p.id,
            "name": p.name,
            "district": p.district,
            "developer": p.developer,
            "status": p.status,
            "first_sale_date": p.first_sale_date,
            "first_price_list_date": p.first_price_list_date if hasattr(p, "first_price_list_date") else None,
            "estimated_completion": p.estimated_completion,
            "starting_price": p.starting_price,
            "price_per_sqft": p.price_per_sqft,
            "price_per_sqft_2room": p.price_per_sqft_2room,
            "unit_count": p.unit_count,
            "property_url": p.property_url,
            "peer_estates": p.peer_estates or [],
        }
        for p in properties
    ]


@app.get("/api/new-properties/{property_id}/price-lists")
async def get_new_property_price_lists(
    property_id: int,
    db: Session = Depends(get_db),
):
    """Return price list history for a new property."""
    lists = (
        db.query(NewPropertyPriceList)
        .filter(NewPropertyPriceList.property_id == property_id)
        .order_by(NewPropertyPriceList.date.desc())
        .all()
    )
    return [
        {
            "id": pl.id,
            "date": pl.date,
            "number": pl.number,
            "pdf_url": pl.pdf_url,
        }
        for pl in lists
    ]


@app.get("/api/new-properties/{property_id}/transactions")
async def get_new_property_transactions(
    property_id: int,
    db: Session = Depends(get_db),
):
    """Return transaction history for a new property."""
    txns = (
        db.query(NewPropertyTransaction)
        .filter(NewPropertyTransaction.property_id == property_id)
        .order_by(NewPropertyTransaction.sale_date.desc())
        .all()
    )
    return [
        {
            "id": tx.id,
            "sale_date": tx.sale_date,
            "address": tx.address,
            "layout": tx.layout,
            "price": tx.price,
            "area_sqft": tx.area_sqft,
            "price_per_sqft": tx.price_per_sqft,
        }
        for tx in txns
    ]


@app.post("/api/seed/property-index")
async def seed_property_index(db: Session = Depends(get_db)):
    """Scrape and seed property index data from Centaline."""
    from scrapers.centadata import scrape_ccl_index, scrape_cci_index
    
    all_records = scrape_ccl_index() + scrape_cci_index()
    added = 0
    for record in all_records:
        existing = (
            db.query(PropertyIndex)
            .filter(
                PropertyIndex.date == record["date"],
                PropertyIndex.index_type == record["index_type"],
                PropertyIndex.region == record["region"],
                PropertyIndex.unit_size == record["unit_size"],
            )
            .first()
        )
        if not existing:
            db.add(PropertyIndex(**record))
            added += 1
    db.commit()
    return {"added": added, "total": len(all_records)}


@app.post("/api/seed/new-properties")
async def seed_new_properties(db: Session = Depends(get_db)):
    """Scrape and seed new property listings from Centaline."""
    from scrapers.seed_data import seed_new_properties as _seed
    added = _seed(db)
    return {"added": added}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
