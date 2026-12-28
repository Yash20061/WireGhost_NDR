import os

os.environ["DATABASE_URL"] = "sqlite://"  # in-memory, before the app is imported
os.environ["SEED_ADMIN_PASSWORD"] = "admin-pw"
os.environ["SEED_ANALYST_PASSWORD"] = "analyst-pw"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture()
def client():
    Base.metadata.drop_all(engine)
    with TestClient(app) as c:  # runs startup: create tables + seed
        yield c


def login(c, who="admin"):
    r = c.post("/api/auth/login", json={"username": who, "password": f"{who}-pw"})
    assert r.status_code == 200, r.text
    return r.json()
