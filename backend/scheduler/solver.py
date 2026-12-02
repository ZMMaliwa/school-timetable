"""
School timetable generation with Google OR-Tools CP-SAT.

Input (a plain dict, usually from JSON):
    days      list of day names, e.g. ["Mon", "Tue", ...]
    periods   number of teaching periods per day
    teachers  [{id, name, unavailable: [[day, period], ...], max_per_day}]
    rooms     [{id, name, type, capacity}]
    classes   [{id, name, size}]
    lessons   [{id?, class, subject, teacher, per_week, room_type, max_per_day}]
    options   {spread_subjects, avoid_last_period, time_limit}

Hard rules (must hold):
    - every lesson gets exactly `per_week` periods
    - a class, a teacher and a room are each in at most one place per period
    - teachers are never booked when unavailable, nor above their daily maximum
    - a lesson is only placed in rooms of the right type that fit the class
    - a subject appears at most `max_per_day` times per day for a class

Soft goals (minimised, weighted):
    - spread a subject across the week (penalise repeats on the same day)
    - avoid the last period of the day
    - keep teachers' days compact (penalise idle gaps between lessons)

Before solving, `diagnose` runs cheap counting checks that explain most impossible
inputs in plain language ("Ms Dlamini has 32 lessons but only 30 free periods").
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from time import perf_counter

from ortools.sat.python import cp_model

DEFAULT_MAX_PER_DAY = 2
WEIGHTS = {"repeat_same_day": 10, "last_period": 3, "teacher_gap": 2}


@dataclass
class SolveResult:
    status: str  # "optimal" | "feasible" | "infeasible" | "invalid" | "timeout"
    entries: list[dict] = field(default_factory=list)
    problems: list[str] = field(default_factory=list)
    stats: dict = field(default_factory=dict)

    def as_dict(self) -> dict:
        return {"status": self.status, "entries": self.entries, "problems": self.problems, "stats": self.stats}


# ---------------------------------------------------------------- validation


def _index(items: list[dict], kind: str, problems: list[str]) -> dict[str, dict]:
    out: dict[str, dict] = {}
    for item in items:
        iid = str(item.get("id", "")).strip()
        if not iid:
            problems.append(f"A {kind} is missing an id.")
        elif iid in out:
            problems.append(f'Two {kind}s share the id "{iid}".')
        else:
            out[iid] = item
    return out


def _name(item: dict) -> str:
    return item.get("name") or item.get("id", "?")


def diagnose(spec: dict) -> list[str]:
    """Plain-language reasons the timetable can't work. Empty list = no obvious problem."""
    problems: list[str] = []
    days = spec.get("days") or []
    periods = int(spec.get("periods") or 0)
    if not days:
        problems.append("Add at least one school day.")
    if periods < 1:
        problems.append("Set at least one period per day.")
    if problems:
        return problems
    slots = len(days) * periods

    teachers = _index(spec.get("teachers", []), "teacher", problems)
    rooms = _index(spec.get("rooms", []), "room", problems)
    classes = _index(spec.get("classes", []), "class", problems)
    lessons = spec.get("lessons", [])
    if not lessons:
        problems.append("Add at least one lesson (a class, subject, teacher and periods per week).")

    lesson_ids = [str(l["id"]) for l in lessons if l.get("id")]
    for dup in sorted({i for i in lesson_ids if lesson_ids.count(i) > 1}):
        problems.append(f'Two lessons share the id "{dup}".')

    class_load: dict[str, int] = defaultdict(int)
    teacher_load: dict[str, int] = defaultdict(int)
    type_load: dict[str, int] = defaultdict(int)

    for i, lesson in enumerate(lessons, start=1):
        label = f'Lesson {i} ({lesson.get("subject") or "no subject"})'
        cid, tid = str(lesson.get("class", "")), str(lesson.get("teacher", ""))
        per_week = int(lesson.get("per_week") or 0)
        max_day = int(lesson.get("max_per_day") or DEFAULT_MAX_PER_DAY)
        rtype = lesson.get("room_type") or "classroom"
        if cid not in classes:
            problems.append(f"{label} uses an unknown class.")
            continue
        if tid not in teachers:
            problems.append(f"{label} uses an unknown teacher.")
            continue
        if per_week < 1:
            problems.append(f"{label} needs at least 1 period per week.")
            continue
        cls = classes[cid]
        label = f'{cls.get("name", cid)} {lesson.get("subject", "")}'.strip()
        if per_week > len(days) * max_day:
            problems.append(
                f"{label} needs {per_week} periods a week, but at most {max_day} per day over "
                f"{len(days)} days allows only {len(days) * max_day}."
            )
        fitting = [
            r for r in rooms.values()
            if (r.get("type") or "classroom") == rtype and int(r.get("capacity") or 10**6) >= int(cls.get("size") or 0)
        ]
        if not fitting:
            problems.append(f'{label} needs a "{rtype}" room for {cls.get("size", "?")} learners, but none fits.')
        class_load[cid] += per_week
        teacher_load[tid] += per_week
        type_load[rtype] += per_week

    for cid, load in class_load.items():
        if load > slots:
            problems.append(f"{_name(classes[cid])} has {load} lessons a week but there are only {slots} periods.")

    for tid, load in teacher_load.items():
        t = teachers[tid]
        blocked = {(d, p) for d, p in (t.get("unavailable") or []) if 0 <= d < len(days) and 0 <= p < periods}
        free = slots - len(blocked)
        if load > free:
            problems.append(f"{_name(t)} has {load} lessons a week but only {free} free periods.")
        cap = t.get("max_per_day")
        if cap and load > int(cap) * len(days):
            problems.append(
                f"{_name(t)} has {load} lessons a week but a limit of {cap} a day allows only {int(cap) * len(days)}."
            )

    rooms_by_type: dict[str, int] = defaultdict(int)
    for r in rooms.values():
        rooms_by_type[r.get("type") or "classroom"] += 1
    for rtype, load in type_load.items():
        capacity = rooms_by_type.get(rtype, 0) * slots
        if rooms_by_type.get(rtype) and load > capacity:
            problems.append(
                f'There are {load} "{rtype}" lessons a week but {rooms_by_type[rtype]} such room(s) '
                f"only offer {capacity} periods."
            )
    return problems


# ---------------------------------------------------------------- solving


def solve(spec: dict) -> SolveResult:
    started = perf_counter()
    problems = diagnose(spec)
    if problems:
        return SolveResult("invalid", problems=problems)

    days = spec["days"]
    D, P = len(days), int(spec["periods"])
    opts = {"spread_subjects": True, "avoid_last_period": True, "compact_teachers": True, "time_limit": 10}
    opts.update(spec.get("options") or {})

    teachers = {str(t["id"]): t for t in spec["teachers"]}
    rooms = {str(r["id"]): r for r in spec["rooms"]}
    classes = {str(c["id"]): c for c in spec["classes"]}
    lessons = []
    for i, lesson in enumerate(spec["lessons"]):
        lessons.append(
            {
                "id": str(lesson.get("id") or f"l{i + 1}"),
                "class": str(lesson["class"]),
                "teacher": str(lesson["teacher"]),
                "subject": lesson.get("subject", ""),
                "per_week": int(lesson["per_week"]),
                "max_per_day": int(lesson.get("max_per_day") or DEFAULT_MAX_PER_DAY),
                "room_type": lesson.get("room_type") or "classroom",
            }
        )

    model = cp_model.CpModel()
    # x[l, d, p, r] = 1 if lesson l is taught on day d, period p, in room r.
    x: dict[tuple[int, int, int, str], cp_model.IntVar] = {}
    for li, l in enumerate(lessons):
        size = int(classes[l["class"]].get("size") or 0)
        blocked = {tuple(s) for s in teachers[l["teacher"]].get("unavailable") or []}
        fitting = [
            rid for rid, r in rooms.items()
            if (r.get("type") or "classroom") == l["room_type"] and int(r.get("capacity") or 10**6) >= size
        ]
        for d in range(D):
            for p in range(P):
                if (d, p) in blocked:
                    continue
                for rid in fitting:
                    x[li, d, p, rid] = model.new_bool_var(f"x_{li}_{d}_{p}_{rid}")

    by_lesson = defaultdict(list)
    by_lesson_day = defaultdict(list)
    by_class_slot = defaultdict(list)
    by_teacher_slot = defaultdict(list)
    by_room_slot = defaultdict(list)
    by_teacher_day = defaultdict(list)
    for (li, d, p, rid), var in x.items():
        l = lessons[li]
        by_lesson[li].append(var)
        by_lesson_day[li, d].append(var)
        by_class_slot[l["class"], d, p].append(var)
        by_teacher_slot[l["teacher"], d, p].append(var)
        by_room_slot[rid, d, p].append(var)
        by_teacher_day[l["teacher"], d].append(var)

    # ---- hard constraints
    for li, l in enumerate(lessons):
        model.add(sum(by_lesson[li]) == l["per_week"])
        for d in range(D):
            model.add(sum(by_lesson_day[li, d]) <= l["max_per_day"])
    for group in (by_class_slot, by_teacher_slot, by_room_slot):
        for vars_ in group.values():
            model.add_at_most_one(vars_)
    for (tid, d), vars_ in by_teacher_day.items():
        cap = teachers[tid].get("max_per_day")
        if cap:
            model.add(sum(vars_) <= int(cap))

    # ---- soft goals
    penalties = []
    if opts["spread_subjects"]:
        for li, l in enumerate(lessons):
            if l["max_per_day"] < 2:
                continue
            for d in range(D):
                extra = model.new_int_var(0, l["max_per_day"], f"rep_{li}_{d}")
                model.add(extra >= sum(by_lesson_day[li, d]) - 1)
                penalties.append(WEIGHTS["repeat_same_day"] * extra)
    if opts["avoid_last_period"] and P > 1:
        last = [var for (li, d, p, rid), var in x.items() if p == P - 1]
        penalties.append(WEIGHTS["last_period"] * sum(last))
    if opts["compact_teachers"] and P > 2:
        # A gap is a free period with a lesson both earlier and later that day.
        for tid in teachers:
            for d in range(D):
                busy = []
                for p in range(P):
                    b = model.new_bool_var(f"busy_{tid}_{d}_{p}")
                    model.add(b == sum(by_teacher_slot.get((tid, d, p), [])))
                    busy.append(b)
                for p in range(1, P - 1):
                    before = model.new_bool_var(f"bef_{tid}_{d}_{p}")
                    after = model.new_bool_var(f"aft_{tid}_{d}_{p}")
                    model.add_max_equality(before, busy[:p])
                    model.add_max_equality(after, busy[p + 1 :])
                    gap = model.new_bool_var(f"gap_{tid}_{d}_{p}")
                    # gap >= before + after - busy - 1
                    model.add(gap >= before + after - busy[p] - 1)
                    penalties.append(WEIGHTS["teacher_gap"] * gap)
    if penalties:
        model.minimize(sum(penalties))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = float(opts["time_limit"])
    solver.parameters.num_workers = 2
    code = solver.solve(model)

    stats = {
        "variables": len(x),
        "seconds": round(perf_counter() - started, 2),
        "penalty": int(solver.objective_value) if code in (cp_model.OPTIMAL, cp_model.FEASIBLE) and penalties else 0,
    }
    if code == cp_model.INFEASIBLE:
        return SolveResult(
            "infeasible",
            problems=[
                "No timetable satisfies every rule. The totals add up, so the clash is in the combination: "
                "try lowering a teacher's unavailable periods or daily limit, adding a room, "
                "or allowing more lessons of a subject per day."
            ],
            stats=stats,
        )
    if code not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return SolveResult(
            "timeout",
            problems=["The solver ran out of time before finding a timetable. Try again or raise the time limit."],
            stats=stats,
        )

    entries = []
    for (li, d, p, rid), var in x.items():
        if solver.value(var):
            l = lessons[li]
            entries.append(
                {
                    "day": d,
                    "period": p,
                    "lesson": l["id"],
                    "class": l["class"],
                    "subject": l["subject"],
                    "teacher": l["teacher"],
                    "room": rid,
                }
            )
    entries.sort(key=lambda e: (e["day"], e["period"], e["class"]))
    return SolveResult("optimal" if code == cp_model.OPTIMAL else "feasible", entries=entries, stats=stats)


def verify(spec: dict, entries: list[dict]) -> list[str]:
    """Independent check of a finished timetable against the hard rules (used by tests and the API)."""
    issues = []
    seen = defaultdict(set)
    count = defaultdict(int)
    per_day = defaultdict(int)
    teachers = {str(t["id"]): t for t in spec["teachers"]}
    for e in entries:
        slot = (e["day"], e["period"])
        for kind in ("class", "teacher", "room"):
            key = (kind, e[kind])
            if slot in seen[key]:
                issues.append(f"{kind} {e[kind]} is double-booked on day {slot[0]} period {slot[1]}")
            seen[key].add(slot)
        if list(slot) in (teachers[e["teacher"]].get("unavailable") or []):
            issues.append(f"teacher {e['teacher']} is booked while unavailable")
        count[e["lesson"]] += 1
        per_day[e["lesson"], e["day"]] += 1
    for i, lesson in enumerate(spec["lessons"]):
        lid = str(lesson.get("id") or f"l{i + 1}")
        if count[lid] != int(lesson["per_week"]):
            issues.append(f"lesson {lid} has {count[lid]} periods instead of {lesson['per_week']}")
        cap = int(lesson.get("max_per_day") or DEFAULT_MAX_PER_DAY)
        for d in range(len(spec["days"])):
            if per_day[lid, d] > cap:
                issues.append(f"lesson {lid} appears {per_day[lid, d]} times on day {d}")
    return issues
