import csv
import io

import pytest
from rest_framework.test import APIClient

from scheduler.sample import sample_spec


@pytest.fixture
def client():
    return APIClient()


def tiny_spec():
    return {
        "days": ["Mon", "Tue"],
        "periods": 2,
        "teachers": [{"id": "t1", "name": "Ms A"}],
        "rooms": [{"id": "r1", "name": "Room 1", "type": "classroom", "capacity": 40}],
        "classes": [{"id": "c1", "name": "10A", "size": 30}],
        "lessons": [{"id": "m", "class": "c1", "subject": "Maths", "teacher": "t1", "per_week": 2}],
    }


def test_health(client):
    assert client.get("/api/health/").json() == {"ok": True}


def test_sample_endpoint(client):
    body = client.get("/api/sample/").json()
    assert body == sample_spec()


def test_solve_without_saving(client):
    body = client.post("/api/solve/", {"spec": tiny_spec()}, format="json").json()
    assert body["status"] == "optimal"
    assert len(body["entries"]) == 2
    assert body["issues"] == []


def test_solve_explains_problems(client):
    spec = tiny_spec()
    spec["lessons"][0]["per_week"] = 9
    body = client.post("/api/solve/", {"spec": spec}, format="json").json()
    assert body["status"] == "invalid"
    assert any("only 4 periods" in p for p in body["problems"])


@pytest.mark.parametrize(
    "bad, field",
    [({"days": []}, None), ({"periods": 0}, "periods"), ({"periods": "x"}, "periods"), ({"teachers": "x"}, "teachers")],
)
def test_malformed_specs_are_rejected(client, bad, field):
    spec = {**tiny_spec(), **bad}
    r = client.post("/api/solve/", {"spec": spec}, format="json")
    if field is None:  # empty days is a content problem, explained by the solver
        assert r.json()["status"] == "invalid"
    else:
        assert r.status_code == 400
        assert field in str(r.json())


def test_time_limit_is_capped(client):
    spec = tiny_spec()
    spec["options"] = {"time_limit": 9999}
    body = client.post("/api/solve/", {"spec": spec}, format="json").json()
    assert body["status"] == "optimal"


@pytest.mark.django_db
def test_save_solve_and_export(client):
    created = client.post("/api/timetables/", {"name": "Term 1", "spec": tiny_spec()}, format="json")
    assert created.status_code == 201
    tid = created.json()["id"]
    assert created.json()["status"] == "draft"

    assert client.get(f"/api/timetables/{tid}/export/").status_code == 400  # not generated yet

    solved = client.post(f"/api/timetables/{tid}/solve/").json()
    assert solved["status"] == "optimal" and len(solved["result"]["entries"]) == 2

    r = client.get(f"/api/timetables/{tid}/export/")
    rows = list(csv.reader(io.StringIO(r.content.decode())))
    assert rows[0] == ["Day", "Period", "Class", "Subject", "Teacher", "Room"]
    assert {tuple(row[2:]) for row in rows[1:]} == {("10A", "Maths", "Ms A", "Room 1")}
    assert r["Content-Disposition"] == 'attachment; filename="Term 1.csv"'

    listing = client.get("/api/timetables/").json()["results"]
    assert listing[0] == {"id": tid, "name": "Term 1", "status": "optimal", "updated_at": listing[0]["updated_at"]}


@pytest.mark.django_db
def test_update_and_delete(client):
    tid = client.post("/api/timetables/", {"name": "A", "spec": tiny_spec()}, format="json").json()["id"]
    r = client.patch(f"/api/timetables/{tid}/", {"name": "B"}, format="json")
    assert r.json()["name"] == "B"
    assert client.delete(f"/api/timetables/{tid}/").status_code == 204
