import os
import sqlite3
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "..", "data", "hk_flat_finder.db")
# Fallback to backup if main DB has WAL artifacts we can't remove
if os.path.exists(DB_PATH + "-shm"):
    backup = os.path.join(os.path.dirname(__file__), "..", "..", "data", "hk_flat_finder_backup.db")
    if os.path.exists(backup):
        DB_PATH = backup
DATABASE_URL = f"sqlite:///{os.path.abspath(DB_PATH)}"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    pool_pre_ping=True,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _migrate_floor_plans():
    """Add new columns to floor_plans table if they don't exist."""
    conn = sqlite3.connect(os.path.abspath(DB_PATH))
    cursor = conn.cursor()

    # Get existing columns
    cursor.execute("PRAGMA table_info(floor_plans)")
    existing = {row[1] for row in cursor.fetchall()}

    # Add new columns if missing
    new_columns = [
        ("segmentation_result", "TEXT"),
        ("segmentation_model", "TEXT"),
        ("segmented_at", "TEXT"),
    ]
    for col_name, col_type in new_columns:
        if col_name not in existing:
            cursor.execute(f"ALTER TABLE floor_plans ADD COLUMN {col_name} {col_type}")
            print(f"  Added column: {col_name}")

    conn.commit()
    conn.close()


def _migrate_new_properties():
    """Add new columns to new_properties table if they don't exist."""
    conn = sqlite3.connect(os.path.abspath(DB_PATH))
    cursor = conn.cursor()

    cursor.execute("PRAGMA table_info(new_properties)")
    existing = {row[1] for row in cursor.fetchall()}

    new_columns = [
        ("peer_estates", "TEXT"),
        ("first_price_list_date", "TEXT"),
    ]
    for col_name, col_type in new_columns:
        if col_name not in existing:
            cursor.execute(f"ALTER TABLE new_properties ADD COLUMN {col_name} {col_type}")
            print(f"  Added column: {col_name}")

    conn.commit()
    conn.close()


def init_db():
    os.makedirs(os.path.dirname(os.path.abspath(DB_PATH)), exist_ok=True)
    Base.metadata.create_all(bind=engine)
    _migrate_floor_plans()
    _migrate_new_properties()
