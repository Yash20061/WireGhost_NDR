from .conftest import login


def test_requires_login(client):
    assert client.get("/api/overview").status_code == 401


def test_wrong_password(client):
    r = client.post("/api/auth/login", json={"username": "admin", "password": "nope"})
    assert r.status_code == 401


def test_login_sets_httponly_cookie(client):
    r = client.post("/api/auth/login", json={"username": "analyst", "password": "analyst-pw"})
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    assert client.get("/api/auth/me").json()["role"] == "analyst"


def test_overview_matches_scenario(client):
    login(client)
    o = client.get("/api/overview").json()
    assert o["decision"]["code"] == "INC-0042"
    assert o["decision"]["score"] == 120
    assert o["kpis"]["open_incidents"] == 3
    assert o["kpis"]["hosts_reporting"] == 5
    assert 330 <= o["kpis"]["detection_delay_median_s"] <= 470
    assert [i["severity"] for i in o["incidents"]] == ["HIGH", "MED", "LOW"]


def test_incident_detail_score_adds_up(client):
    login(client)
    d = client.get("/api/incidents/INC-0042").json()
    assert sum(a["points"] for a in d["alerts"]) == d["score"] == 120
    assert [a["rule"] for a in d["alerts"]] == ["port_scan", "unexpected_path", "large_internal_transfer", "external_upload"]
    assert any(x["relation"] == "external" and x["ip"] == "203.0.113.50" for x in d["affected"])


def test_alert_filters(client):
    login(client)
    assert len(client.get("/api/alerts?state=dismissed").json()) == 2
    high = client.get("/api/alerts?state=all&severity=HIGH").json()
    assert high and all(a["severity"] == "HIGH" for a in high)


def web_id(client):
    return next(h["id"] for h in client.get("/api/hosts").json() if h["name"] == "web-01")


def test_analyst_cannot_isolate(client):
    login(client, "analyst")
    r = client.post("/api/incidents/INC-0042/isolate", json={"host_id": web_id(client), "reason": "test", "acknowledged": True})
    assert r.status_code == 403


def test_isolate_requires_acknowledgement(client):
    login(client)
    r = client.post("/api/incidents/INC-0042/isolate", json={"host_id": web_id(client), "reason": "test", "acknowledged": False})
    assert r.status_code == 422


def test_isolate_and_restore_round_trip(client):
    login(client)
    hid = web_id(client)
    r = client.post("/api/incidents/INC-0042/isolate", json={"host_id": hid, "reason": "upload in progress", "acknowledged": True})
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "contained"
    web = next(h for h in client.get("/api/hosts").json() if h["id"] == hid)
    assert web["status"] == "isolated" and web["sg_ids"] == ["sg-quarantine"]
    # double isolation is refused
    again = client.post("/api/incidents/INC-0042/isolate", json={"host_id": hid, "reason": "again", "acknowledged": True})
    assert again.status_code == 409
    r = client.post("/api/incidents/INC-0042/restore", json={"host_id": hid})
    assert r.status_code == 200 and r.json()["status"] == "open"
    web = next(h for h in client.get("/api/hosts").json() if h["id"] == hid)
    assert web["sg_ids"] == ["sg-web", "sg-common"]
    actions = [e["action"] for e in r.json()["activity"]]
    assert actions[:2] == ["restored", "isolated"]


def test_cannot_isolate_host_outside_incident(client):
    login(client)
    admin_host = next(h["id"] for h in client.get("/api/hosts").json() if h["name"] == "admin-01")
    r = client.post("/api/incidents/INC-0042/isolate", json={"host_id": admin_host, "reason": "x" * 5, "acknowledged": True})
    assert r.status_code == 404


def test_dismiss_alerts(client):
    login(client, "analyst")
    open_ids = [a["id"] for a in client.get("/api/alerts?state=open").json()][:2]
    r = client.post("/api/alerts/dismiss", json={"ids": open_ids, "reason": "scheduled test"})
    assert r.status_code == 200 and all(a["status"] == "dismissed" for a in r.json())
    assert client.get("/api/audit").json()[0]["action"] == "alerts_dismissed"


def test_timestamps_are_utc_with_offset(client):
    """Naive datetimes are read by browsers as local time; every timestamp must carry an offset."""
    from datetime import datetime, timezone
    login(client)
    inc = client.get("/api/incidents/INC-0042").json()
    opened = datetime.fromisoformat(inc["opened_at"])
    assert opened.tzinfo is not None
    minutes = (datetime.now(timezone.utc) - opened).total_seconds() / 60
    assert 25 <= minutes <= 30  # seeded 27 minutes ago


def test_username_ignores_case_and_spaces(client):
    r = client.post("/api/auth/login", json={"username": " Admin ", "password": "admin-pw"})
    assert r.status_code == 200
