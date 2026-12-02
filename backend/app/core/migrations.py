"""Runs Alembic migrations at startup, so the app always starts on the latest schema.

Databases created before Alembic was added (by the old create_all code) have no alembic_version
table. They are stamped with the revision that matches their schema, then upgraded normally.
"""
import logging

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect

from app.core.config import BACKEND_DIR, settings

logger = logging.getLogger("app.migrations")


def alembic_config() -> Config:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.attributes["configure_logger"] = False  # keep the app's logging setup
    return config


def upgrade_database() -> None:
    config = alembic_config()
    plain_engine = create_engine(settings.DATABASE_URL)
    try:
        inspector = inspect(plain_engine)
        tables = inspector.get_table_names()
        if "users" in tables and "alembic_version" not in tables:
            has_role = "role" in [c["name"] for c in inspector.get_columns("users")]
            revision = "0002_add_user_role" if has_role else "0001_initial"
            logger.info("Existing database without migration history: stamping %s", revision)
            command.stamp(config, revision)
    finally:
        plain_engine.dispose()
    command.upgrade(config, "head")
