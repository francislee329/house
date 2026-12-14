import json
import os
import sys
import csv
from datetime import datetime
from collections import defaultdict

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from database.db import init_db, SessionLocal
from database.models import Estate, Listing, Transaction, PriceHistory, PropertyIndex, NewProperty, NewPropertyPriceList, NewPropertyTransaction
from scrapers.centanet import scrape_listings, scrape_transactions, generate_price_history
from scrapers.twenty8hse import scrape as scrape_28hse
from scrapers.centadata import scrape_ccl_index, scrape_cci_index, scrape_new_properties, scrape_district_peer_estates

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "data")
METADATA_PATH = os.path.join(DATA_DIR, "estates_metadata.json")


def seed_estates(db):
    with open(METADATA_PATH, encoding="utf-8") as f:
        estates = json.load(f)
    for e in estates:
        existing = db.query(Estate).filter(Estate.id == e["id"]).first()
        if existing:
            existing.name = e["name"]
            existing.name_en = e["name_en"]
            existing.district = e["district"]
            existing.region = e["region"]
            existing.nearest_mtr = e["nearest_mtr"]
            existing.mtr_walk_minutes = e["mtr_walk_minutes"]
            existing.total_units = e["total_units"]
            existing.building_age_years = e["building_age_years"]
            existing.developer = e["developer"]
            existing.school_net = e["school_net"]
            existing.avg_price_per_sqft = e["avg_price_per_sqft"]
            existing.rent_per_sqft = e.get("rent_per_sqft")
            existing.facilities = json.dumps(e["facilities"])
            existing.unit_layouts = json.dumps(e["unit_layouts"])
            existing.phases = e["phases"]
            existing.lat = e.get("lat")
            existing.lng = e.get("lng")
            existing.is_group = e.get("is_group", e.get("type") == "group")
            existing.member_estates = e.get("member_estates", [])
        else:
            db.add(Estate(
                id=e["id"],
                name=e["name"],
                name_en=e["name_en"],
                district=e["district"],
                region=e["region"],
                nearest_mtr=e["nearest_mtr"],
                mtr_walk_minutes=e["mtr_walk_minutes"],
                total_units=e["total_units"],
                building_age_years=e["building_age_years"],
                developer=e["developer"],
                school_net=e["school_net"],
                avg_price_per_sqft=e["avg_price_per_sqft"],
                rent_per_sqft=e.get("rent_per_sqft"),
                facilities=json.dumps(e["facilities"]),
                unit_layouts=json.dumps(e["unit_layouts"]),
                phases=e["phases"],
                lat=e.get("lat"),
                lng=e.get("lng"),
                is_group=e.get("is_group", e.get("type") == "group"),
                member_estates=e.get("member_estates", []),
            ))
    db.commit()
    print(f"[seed] Upserted {len(estates)} estates")


def seed_transactions_from_csv(db, csv_path: str) -> int:
    if not os.path.exists(csv_path):
        print(f"[seed] {csv_path} not found, skipping")
        return 0

    existing = set()
    for t in db.query(Transaction.estate_id, Transaction.block, Transaction.flat, Transaction.price, Transaction.area_sqft).all():
        existing.add((t.estate_id, t.block, t.flat, t.price, t.area_sqft))

    count = 0
    skipped = 0
    with open(csv_path, encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            try:
                estate_id = int(float(row.get("estate_id", 0)))
                date = row.get("date", "")
                block = row.get("block", "")
                floor = row.get("floor", "")
                flat = row.get("flat", "")
                price = int(float(row.get("price", 0)))
                area = int(float(row.get("area_sqft", 0)))

                dedup_key = (estate_id, block, flat, price, area)
                if dedup_key in existing:
                    skipped += 1
                    continue

                psf = float(row.get("price_per_sqft", 0))
                if psf == 0 and price > 0 and area > 0:
                    psf = round(price / area)

                db.add(Transaction(
                    estate_id=estate_id,
                    date=date,
                    phase=row.get("phase", ""),
                    block=block,
                    floor=floor,
                    flat=flat,
                    rooms=row.get("rooms", ""),
                    area_sqft=area,
                    price=price,
                    price_per_sqft=psf,
                    source=row.get("source", "28hse"),
                ))
                existing.add(dedup_key)
                count += 1
            except (ValueError, TypeError):
                continue
    db.commit()
    print(f"[seed] Inserted {count} new transactions (skipped {skipped} duplicates)")
    return count


def generate_price_history_from_transactions(db):
    txns = db.query(Transaction).all()
    monthly = defaultdict(lambda: defaultdict(list))
    for t in txns:
        if t.date and t.price_per_sqft:
            month = t.date[:7]
            monthly[t.estate_id][month].append(t.price_per_sqft)

    # Load estate averages for outlier filtering
    estates = {e.id: e.avg_price_per_sqft for e in db.query(Estate).all()}

    db.query(PriceHistory).delete()
    records = []
    for estate_id, months in monthly.items():
        estate_avg = estates.get(estate_id, 0)
        if estate_avg <= 0:
            continue
        outlier_threshold = estate_avg * 0.6  # PSF below 60% of estate avg = outlier

        for month, prices in sorted(months.items()):
            filtered = [p for p in prices if p >= outlier_threshold]
            if not filtered:
                filtered = prices  # fallback: keep all if filter removes everything
            records.append(PriceHistory(
                estate_id=estate_id,
                month=month,
                avg_price_per_sqft=round(sum(filtered) / len(filtered)),
                volume=len(filtered),
            ))
            db.add(records[-1])
    db.commit()
    print(f"[seed] Regenerated {len(records)} price history records")
    return records


def seed_listings(db):
    """Scrape and seed current listings from Centanet."""
    from scrapers.centanet import CENTANET_LISTING_URLS

    # Clear existing listings
    db.query(Listing).delete()
    db.commit()

    total = 0
    for estate_id in CENTANET_LISTING_URLS:
        listings = scrape_listings(estate_id)
        for l in listings:
            db.add(Listing(
                estate_id=l.get("estate_id", estate_id),
                block=l.get("block"),
                flat=l.get("flat"),
                floor=l.get("floor"),
                rooms=l.get("rooms"),
                area_sqft=l.get("area_sqft"),
                price=l.get("price"),
                price_per_sqft=l.get("price_per_sqft"),
                direction=l.get("direction"),
                source=l.get("source", "centanet"),
                listing_url=l.get("listing_url"),
            ))
            total += 1
    db.commit()
    print(f"[seed] Inserted {total} listings from Centanet")


def seed_property_index(db):
    """Scrape and seed CCL/CCI property index data from Centaline."""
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
    print(f"[seed] Inserted {added} new property index records (total: {len(all_records)})")
    return added


def seed_new_properties(db):
    """Scrape and seed new property listings (一手樓) from Centaline."""
    properties = scrape_new_properties()
    added = 0
    for prop in properties:
        # Pop nested data before creating/updating the property
        price_lists = prop.pop("price_lists", [])
        transactions = prop.pop("transactions", [])
        first_price_list_date = prop.pop("first_price_list_date", None)

        existing = (
            db.query(NewProperty)
            .filter(NewProperty.name == prop["name"])
            .first()
        )
        if not existing:
            prop["first_price_list_date"] = first_price_list_date
            db.add(NewProperty(**prop))
            db.flush()
            new_id = prop.get("id") or db.execute(
                __import__("sqlalchemy").text("SELECT last_insert_rowid()")
            ).scalar()
        else:
            existing.status = prop["status"]
            existing.starting_price = prop["starting_price"]
            existing.price_per_sqft_2room = prop.get("price_per_sqft_2room")
            if first_price_list_date:
                existing.first_price_list_date = first_price_list_date
            new_id = existing.id

        # Seed price lists
        if price_lists:
            # Delete old price lists for this property
            db.query(NewPropertyPriceList).filter(
                NewPropertyPriceList.property_id == new_id
            ).delete()
            for pl in price_lists:
                db.add(NewPropertyPriceList(
                    property_id=new_id,
                    date=pl["date"],
                    number=pl["number"],
                    pdf_url=pl.get("pdf_url", ""),
                ))

        # Seed transactions
        if transactions:
            # Delete old transactions for this property
            db.query(NewPropertyTransaction).filter(
                NewPropertyTransaction.property_id == new_id
            ).delete()
            for tx in transactions:
                db.add(NewPropertyTransaction(
                    property_id=new_id,
                    sale_date=tx["sale_date"],
                    address=tx["address"],
                    layout=tx["layout"],
                    price=tx["price"],
                    area_sqft=tx["area_sqft"],
                    price_per_sqft=tx["price_per_sqft"],
                ))

        added += 1
    db.commit()
    print(f"[seed] Inserted/updated {added} new properties (total: {len(properties)})")
    return added


def seed_peer_estates(db):
    """Scrape and cache district peer estates for each unique district in new_properties."""
    properties = db.query(NewProperty).all()
    districts = sorted(set(p.district for p in properties if p.district))
    
    updated = 0
    for district in districts:
        # Check if all properties in this district already have peer_estates cached
        district_props = [p for p in properties if p.district == district]
        if all(p.peer_estates for p in district_props):
            continue
        
        # Scrape peer estates for this district
        peers = scrape_district_peer_estates(district)
        for p in district_props:
            p.peer_estates = peers
        updated += len(district_props)
        print(f"[seed] Peer estates for {district}: {len(peers)} estates")
    
    db.commit()
    print(f"[seed] Updated peer_estates for {updated} properties across {len(districts)} districts")
    return updated


def main():
    update_mode = "--update" in sys.argv
    estate_ids = None
    if "--estates" in sys.argv:
        idx = sys.argv.index("--estates")
        estate_ids = [int(x) for x in sys.argv[idx + 1].split(",") if x.strip()]

    print(f"=== HK Flat Value Finder: {'Update' if update_mode else 'Full Seed'} ===")
    init_db()
    db = SessionLocal()

    try:
        seed_estates(db)

        scrape_28hse(full=not update_mode, estate_ids=estate_ids)
        hse_path = os.path.join(DATA_DIR, "28hse_listings.csv")
        seed_transactions_from_csv(db, hse_path)

        generate_price_history_from_transactions(db)
        seed_listings(db)
        seed_property_index(db)
        seed_new_properties(db)
        seed_peer_estates(db)

        print(f"\n=== Done! ===")
        print(f"Estates: {db.query(Estate).count()}")
        print(f"Transactions: {db.query(Transaction).count()}")
        print(f"Listings: {db.query(Listing).count()}")
        print(f"Price history: {db.query(PriceHistory).count()}")
        print(f"Property index: {db.query(PropertyIndex).count()}")
        print(f"New properties: {db.query(NewProperty).count()}")

    finally:
        db.close()


if __name__ == "__main__":
    main()
