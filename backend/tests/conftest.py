"""Shared test setup.

The app reads its settings when it is imported, and main.py runs the migrations at import time.
So the environment is pointed at a throwaway SQLite file *before* anything from app is imported:
the real backend/app.db is never opened. Environment variables take priority over backend/.env.
"""
import os
import shutil
import tempfile
from itertools import count
from pathlib import Path

_TMP_DIR = Path(tempfile.mkdtemp(prefix="pm-tests-"))
TEST_DB = _TMP_DIR / "test.db"

os.environ.update(
    {
        "DATABASE_URL": f"sqlite:///{TEST_DB.as_posix()}",
        "SECRET_KEY": "test-secret-key-that-is-at-least-32-characters-long",
        "ALGORITHM": "HS256",
        "ACCESS_TOKEN_EXPIRE_MINUTES": "60",
        "ADMIN_EMAIL": "admin@example.com",  # must match "superusers" in app/pbac/policies.json
        "ADMIN_PASSWORD": "admin-password-123",
        "ADMIN_NAME": "Admin",
        "CORS_ORIGINS": "http://localhost:5173",
        "LOG_LEVEL": "WARNING",
    }
)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.core.config import settings  # noqa: E402

# Refuse to run against anything but the throwaway database
assert settings.DATABASE_URL == os.environ["DATABASE_URL"], "tests must not use the configured database"
assert "app.db" not in settings.DATABASE_URL

from app.core import security  # noqa: E402
from app.core.database import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402  (creates the schema with the Alembic migrations)
from app.services.auth_service import ensure_admin  # noqa: E402

# bcrypt's default cost makes every registration slow; the lowest cost is enough for tests
security.pwd_context.update(bcrypt__rounds=4)

ADMIN = {"email": "admin@example.com", "password": "admin-password-123"}
PASSWORD = "password123"


def pytest_sessionfinish(session, exitstatus):
    engine.dispose()
    shutil.rmtree(_TMP_DIR, ignore_errors=True)


@pytest.fixture(autouse=True)
def clean_database():
    """Every test starts with only the admin account, and no logged-out tokens."""
    yield
    with engine.begin() as conn:
        for table in ("tasks", "project_members", "projects", "users"):
            conn.execute(text(f"DELETE FROM {table}"))
    with SessionLocal() as db:
        ensure_admin(db)
    security.token_blacklist.clear()


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


class Api:
    """Small helpers over the TestClient, so tests read as steps rather than request plumbing."""

    _ids = count(1)

    def __init__(self, client: TestClient):
        self.client = client

    def register(self, name=None, email=None, password=PASSWORD, **extra):
        n = next(self._ids)
        body = {"name": name or f"User {n}", "email": email or f"user{n}@example.com", "password": password, **extra}
        return self.client.post("/api/auth/register", json=body)

    def login(self, email, password=PASSWORD):
        return self.client.post("/api/auth/login", json={"email": email, "password": password})

    def user(self, name=None, email=None):
        """Registers and logs in a user. Returns {id, name, email, token, headers}."""
        res = self.register(name=name, email=email)
        assert res.status_code == 201, res.text
        user = res.json()
        token = self.login(user["email"]).json()["access_token"]
        return {**user, "token": token, "headers": {"Authorization": f"Bearer {token}"}}

    def admin(self):
        token = self.login(ADMIN["email"], ADMIN["password"]).json()["access_token"]
        return {"email": ADMIN["email"], "token": token, "headers": {"Authorization": f"Bearer {token}"}}

    def project(self, owner, name="Project", description="", members=()):
        res = self.client.post("/api/projects", json={"name": name, "description": description}, headers=owner["headers"])
        assert res.status_code == 201, res.text
        project = res.json()
        for member in members:
            self.add_member(owner, project["id"], user_id=member["id"])
        return project

    def add_member(self, owner, project_id, **body):
        return self.client.post(f"/api/projects/{project_id}/members", json=body, headers=owner["headers"])

    def task(self, user, project_id, **fields):
        res = self.client.post(f"/api/projects/{project_id}/tasks", json={"title": "Task", **fields}, headers=user["headers"])
        assert res.status_code == 201, res.text
        return res.json()

    def update_task(self, user, task, **fields):
        return self.client.put(f"/api/projects/{task['project_id']}/tasks/{task['id']}", json=fields, headers=user["headers"])


@pytest.fixture
def api(client):
    return Api(client)
