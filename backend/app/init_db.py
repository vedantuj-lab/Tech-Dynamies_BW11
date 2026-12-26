"""Database initialization and Alembic migration runner for NIYAMSETU – SITE TRUST."""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Optional

from alembic import command
from alembic.config import Config
from sqlalchemy import Engine

from app.database import create_db_engine, get_database_url
from app.models import Base


def get_alembic_config(database_url: Optional[str] = None) -> Config:
    backend_dir = Path(__file__).resolve().parents[1]
    alembic_ini = backend_dir / "alembic.ini"
    cfg = Config(str(alembic_ini))
    cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    url = get_database_url(database_url)
    cfg.set_main_option("sqlalchemy.url", url)
    return cfg


def upgrade_to_head(database_url: Optional[str] = None) -> None:
    """Apply all Alembic migrations (tables, constraints, indexes, RLS, immutability triggers)."""
    cfg = get_alembic_config(database_url)
    command.upgrade(cfg, "head")


def downgrade_to_base(database_url: Optional[str] = None) -> None:
    """Rollback all Alembic migrations cleanly to base."""
    cfg = get_alembic_config(database_url)
    command.downgrade(cfg, "base")


def init_tables_directly(engine: Engine) -> None:
    """Create all ORM tables directly via SQLAlchemy metadata (for ephemeral test DBs)."""
    Base.metadata.create_all(bind=engine)


def main() -> None:
    parser = argparse.ArgumentParser(description="Initialize NIYAMSETU PostgreSQL database.")
    parser.add_argument(
        "--mode",
        choices=["alembic", "metadata"],
        default="alembic",
        help="Run Alembic migrations (`alembic`) or SQLAlchemy metadata creation (`metadata`).",
    )
    parser.add_argument(
        "--rollback-check",
        action="store_true",
        help="Run upgrade head -> downgrade base -> upgrade head to verify rollback support.",
    )
    args = parser.parse_args()

    if args.mode == "alembic":
        upgrade_to_head()
        if args.rollback_check:
            downgrade_to_base()
            upgrade_to_head()
    else:
        engine = create_db_engine()
        init_tables_directly(engine)


if __name__ == "__main__":
    main()
