import copy
from collections import Counter

import pytest

from scheduler.sample import sample_spec
from scheduler.solver import diagnose, solve, verify


def tiny(**overrides):
    """A small school that solves in well under a second."""
    spec = {
        "days": ["Mon", "Tue", "Wed"],
        "periods": 3,
        "teachers": [{"id": "t1", "name": "Ms A"}, {"id": "t2", "name": "Mr B"}],
        "rooms": [
            {"id": "r1", "name": "Room 1", "type": "classroom", "capacity": 40},
            {"id": "lab", "name": "Lab", "type": "lab", "capacity": 30},
        ],
        "classes": [{"id": "c1", "name": "10A", "size": 30}, {"id": "c2", "name": "10B", "size": 30}],
        "lessons": [
            {"id": "m1", "class": "c1", "subject": "Maths", "teacher": "t1", "per_week": 3},
            {"id": "m2", "class": "c2", "subject": "Maths", "teacher": "t1", "per_week": 3},
            {"id": "s1", "class": "c1", "subject": "Science", "teacher": "t2", "per_week": 2, "room_type": "lab"},
            {"id": "s2", "class": "c2", "subject": "Science", "teacher": "t2", "per_week": 2, "room_type": "lab"},
        ],
        "options": {"time_limit": 5},
    }
    spec.update(overrides)
    return spec


def test_sample_school_is_solved_without_breaking_any_rule():
    spec = sample_spec()
    result = solve(spec)
    assert result.status in ("optimal", "feasible")
    assert len(result.entries) == sum(l["per_week"] for l in spec["lessons"])
    assert verify(spec, result.entries) == []


def test_sample_school_meets_the_soft_goals():
    result = solve(sample_spec())
    repeats = Counter((e["lesson"], e["day"]) for e in result.entries)
    assert all(n == 1 for n in repeats.values())  # each subject at most once a day
    assert not [e for e in result.entries if e["period"] == 6]  # last period kept free


def test_tiny_school_solves():
    spec = tiny()
    result = solve(spec)
    assert result.status == "optimal"
    assert verify(spec, result.entries) == []


def test_lab_lessons_only_go_in_the_lab():
    result = solve(tiny())
    assert {e["room"] for e in result.entries if e["subject"] == "Science"} == {"lab"}


def test_teacher_unavailability_is_respected():
    spec = tiny()
    spec["teachers"][0]["unavailable"] = [[0, 0], [0, 1], [0, 2]]  # Ms A away on Monday
    result = solve(spec)
    assert result.status == "optimal"
    assert not [e for e in result.entries if e["teacher"] == "t1" and e["day"] == 0]


def test_teacher_daily_limit_is_respected():
    spec = tiny()
    spec["teachers"][0]["max_per_day"] = 2
    result = solve(spec)
    per_day = Counter(e["day"] for e in result.entries if e["teacher"] == "t1")
    assert max(per_day.values()) <= 2


@pytest.mark.parametrize(
    "change, message",
    [
        (lambda s: s["lessons"][0].update(per_week=10), "10A has 12 lessons a week but there are only 9 periods"),
        (lambda s: s["teachers"][0].update(unavailable=[[d, p] for d in range(3) for p in range(3)][:5]),
         "Ms A has 6 lessons a week but only 4 free periods"),
        (lambda s: s["classes"][0].update(size=35), 'needs a "lab" room for 35 learners, but none fits'),
        (lambda s: s["lessons"][0].update(per_week=7, max_per_day=2), "at most 2 per day over 3 days allows only 6"),
        (lambda s: s["lessons"][1].update(id="m1"), 'Two lessons share the id "m1"'),
        (lambda s: s["lessons"][0].update(teacher="nobody"), "unknown teacher"),
    ],
)
def test_impossible_inputs_are_explained(change, message):
    spec = tiny()
    change(spec)
    problems = diagnose(spec)
    assert any(message in p for p in problems), problems
    assert solve(spec).status == "invalid"


def test_combination_clash_is_reported_as_infeasible():
    # Every total adds up, but Maths must be on two different days (max 1 a day)
    # while its teacher is only free on Tuesday.
    spec = tiny(days=["Mon", "Tue"], periods=2)
    spec["teachers"][0]["unavailable"] = [[0, 0], [0, 1]]
    spec["lessons"] = [
        {"id": "m", "class": "c1", "subject": "Maths", "teacher": "t1", "per_week": 2, "max_per_day": 1},
    ]
    assert diagnose(spec) == []
    result = solve(spec)
    assert result.status == "infeasible"
    assert "No timetable satisfies every rule" in result.problems[0]


def test_verify_catches_double_booking():
    spec = tiny()
    entries = copy.deepcopy(solve(spec).entries)
    entries[1].update(day=entries[0]["day"], period=entries[0]["period"], teacher=entries[0]["teacher"])
    assert any("double-booked" in issue for issue in verify(spec, entries))
