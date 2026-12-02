"""A realistic sample school (CAPS-style FET phase) used for the demo and tests."""

DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"]


def sample_spec() -> dict:
    teachers = [
        {"id": "t1", "name": "Ms Dlamini", "unavailable": [], "max_per_day": 6},
        {"id": "t2", "name": "Mr Ndlovu", "unavailable": [[4, 5], [4, 6]], "max_per_day": 6},  # Fri afternoon off
        {"id": "t3", "name": "Ms Jacobs", "unavailable": [], "max_per_day": 6},
        {"id": "t4", "name": "Mr Mokoena", "unavailable": [[0, 0], [1, 0]], "max_per_day": 6},  # late Mon/Tue
        {"id": "t5", "name": "Ms Pillay", "unavailable": [], "max_per_day": 6},
        {"id": "t6", "name": "Mr Botha", "unavailable": [[2, 0], [2, 1], [2, 2]], "max_per_day": 6},  # Wed mornings
        {"id": "t7", "name": "Ms Mahlangu", "unavailable": [], "max_per_day": 6},
        {"id": "t8", "name": "Mr Khumalo", "unavailable": [], "max_per_day": 6},
    ]
    rooms = [
        {"id": "r1", "name": "Room 1", "type": "classroom", "capacity": 40},
        {"id": "r2", "name": "Room 2", "type": "classroom", "capacity": 40},
        {"id": "r3", "name": "Room 3", "type": "classroom", "capacity": 40},
        {"id": "r4", "name": "Room 4", "type": "classroom", "capacity": 40},
        {"id": "r5", "name": "Science Lab", "type": "lab", "capacity": 36},
        {"id": "r6", "name": "Computer Lab", "type": "computer lab", "capacity": 36},
    ]
    classes = [
        {"id": "c1", "name": "Grade 10A", "size": 34},
        {"id": "c2", "name": "Grade 10B", "size": 32},
        {"id": "c3", "name": "Grade 11A", "size": 30},
        {"id": "c4", "name": "Grade 11B", "size": 31},
    ]
    # (subject, teacher per class c1..c4, periods/week, room type, max per day)
    plan = [
        ("Mathematics", ["t1", "t1", "t2", "t2"], 5, "classroom", 2),
        ("English HL", ["t3", "t3", "t3", "t8"], 4, "classroom", 1),
        ("isiXhosa FAL", ["t7", "t7", "t7", "t7"], 4, "classroom", 1),
        ("Physical Sciences", ["t4", "t4", "t4", "t4"], 4, "lab", 2),
        ("Life Sciences", ["t5", "t5", "t5", "t5"], 3, "classroom", 1),
        ("Geography", ["t6", "t6", "t6", "t6"], 3, "classroom", 1),
        ("Life Orientation", ["t8", "t8", "t8", "t8"], 2, "classroom", 1),
        ("CAT", ["t2", "t2", "t1", "t1"], 3, "computer lab", 2),
    ]
    lessons = []
    for subject, teacher_ids, per_week, room_type, max_day in plan:
        for cls, tid in zip(classes, teacher_ids):
            lessons.append(
                {
                    "id": f"{cls['id']}-{subject.lower().replace(' ', '-')}",
                    "class": cls["id"],
                    "subject": subject,
                    "teacher": tid,
                    "per_week": per_week,
                    "room_type": room_type,
                    "max_per_day": max_day,
                }
            )
    return {
        "days": DAYS,
        "periods": 7,
        "teachers": teachers,
        "rooms": rooms,
        "classes": classes,
        "lessons": lessons,
        "options": {"spread_subjects": True, "avoid_last_period": True, "compact_teachers": True, "time_limit": 15},
    }
