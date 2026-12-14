from sqlalchemy import Column, Integer, String, Float, Text, Boolean, JSON, ForeignKey
from sqlalchemy.orm import relationship
from .db import Base


class Estate(Base):
    __tablename__ = "estates"

    id = Column(Integer, primary_key=True, autoincrement=False)
    name = Column(String, nullable=False)
    name_en = Column(String)
    district = Column(String)
    region = Column(String)
    nearest_mtr = Column(String)
    mtr_walk_minutes = Column(Integer)
    total_units = Column(Integer)
    building_age_years = Column(Integer)
    developer = Column(String)
    school_net = Column(String)
    avg_price_per_sqft = Column(Float)
    rent_per_sqft = Column(Float)
    facilities = Column(Text)  # JSON array
    unit_layouts = Column(Text)  # JSON array
    phases = Column(Integer)
    lat = Column(Float)
    lng = Column(Float)
    is_group = Column(Boolean, default=False)
    member_estates = Column(JSON)  # list of estate IDs

    listings = relationship("Listing", back_populates="estate")
    transactions = relationship("Transaction", back_populates="estate")
    price_history = relationship("PriceHistory", back_populates="estate")


class Listing(Base):
    __tablename__ = "listings"

    id = Column(Integer, primary_key=True, autoincrement=True)
    estate_id = Column(Integer, ForeignKey("estates.id"))
    phase = Column(String)
    block = Column(String)
    floor = Column(String)
    flat = Column(String)
    rooms = Column(String)
    area_sqft = Column(Integer)
    price = Column(Integer)
    price_per_sqft = Column(Float)
    direction = Column(String)
    source = Column(String)
    listing_url = Column(String)
    listed_date = Column(String)
    created_at = Column(String)

    estate = relationship("Estate", back_populates="listings")


class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    estate_id = Column(Integer, ForeignKey("estates.id"))
    date = Column(String)
    phase = Column(String)
    block = Column(String)
    floor = Column(String)
    flat = Column(String)
    rooms = Column(String)
    area_sqft = Column(Integer)
    price = Column(Integer)
    price_per_sqft = Column(Float)
    source = Column(String)

    estate = relationship("Estate", back_populates="transactions")


class PriceHistory(Base):
    __tablename__ = "price_history"

    id = Column(Integer, primary_key=True, autoincrement=True)
    estate_id = Column(Integer, ForeignKey("estates.id"))
    month = Column(String)
    avg_price_per_sqft = Column(Float)
    volume = Column(Integer)

    estate = relationship("Estate", back_populates="price_history")


class FloorPlan(Base):
    __tablename__ = "floor_plans"

    id = Column(Integer, primary_key=True, autoincrement=True)
    estate_id = Column(Integer, ForeignKey("estates.id"))
    block = Column(String)
    flat = Column(String)
    image_path = Column(String)
    compass_found = Column(Boolean, default=False)
    compass_direction = Column(String)
    rooms = Column(Text)  # JSON array of room orientations
    room_details = Column(Text)  # JSON array of detailed room data with dimensions
    overall_orientation = Column(String)
    lighting_advice = Column(String)
    analyzed_at = Column(String)
    min_area = Column(Integer, nullable=True)
    max_area = Column(Integer, nullable=True)
    bedroom_category = Column(String, nullable=True)
    matched_centanet_type = Column(String, nullable=True)
    segmentation_result = Column(Text, nullable=True)  # JSON polygon extraction result
    segmentation_model = Column(String, nullable=True)  # e.g. "resnet34-unet"
    segmented_at = Column(String, nullable=True)  # timestamp of segmentation


class PropertyIndex(Base):
    __tablename__ = "property_index"

    id = Column(Integer, primary_key=True, autoincrement=True)
    date = Column(String, nullable=False)  # YYYY-MM-DD
    index_type = Column(String, nullable=False)  # CCL, CCI
    value = Column(Float, nullable=False)
    change_week_pct = Column(Float)  # % change vs last week
    change_month_pct = Column(Float)  # % change vs last month
    region = Column(String, default="overall")  # overall, hong_kong, kowloon, nt_east, nt_west
    unit_size = Column(String, default="all")  # all, large, medium_small


class NewProperty(Base):
    __tablename__ = "new_properties"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False)
    district = Column(String)
    developer = Column(String)
    status = Column(String)  # 出售中, 即將發售, 已售罄
    first_sale_date = Column(String)  # YYYY-MM-DD
    estimated_completion = Column(String)
    starting_price = Column(Integer)  # in HKD
    price_per_sqft = Column(Float)
    price_per_sqft_2room = Column(Float)  # avg 2-room PSF from transactions
    unit_count = Column(Integer)
    property_url = Column(String)
    peer_estates = Column(JSON)  # [{"name": "...", "avg_price_per_sqft": 12345}]
    last_updated = Column(String)


class NewPropertyPriceList(Base):
    __tablename__ = "new_property_price_lists"

    id = Column(Integer, primary_key=True, autoincrement=True)
    property_id = Column(Integer, nullable=False)
    date = Column(String)  # YYYY-MM-DD
    number = Column(String)  # "1", "2", "1A", "2A"
    pdf_url = Column(String)


class NewPropertyTransaction(Base):
    __tablename__ = "new_property_transactions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    property_id = Column(Integer, nullable=False)
    sale_date = Column(String)  # YYYY-MM-DD
    address = Column(String)  # "2A座 15樓 C室"
    layout = Column(String)  # "2房"
    price = Column(Integer)  # HKD
    area_sqft = Column(Integer)
    price_per_sqft = Column(Integer)
