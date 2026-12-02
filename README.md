# Smart School Timetable Generator

Builds clash-free school timetables with a **constraint solver** (Google OR-Tools CP-SAT). You enter the teachers, rooms, classes and how many lessons each class needs per subject. The app finds a timetable with no clashes, then improves it so that subjects are spread across the week, the last period stays free and teachers have no idle gaps. When no timetable is possible, it explains why in plain language.

**Live demo:** https://school-timetable-lfh7.onrender.com (free hosting, so the first load after a quiet spell can take ~50 seconds)

![Generated timetable](docs/screenshot.png)

## Features

- **No clashes, guaranteed:** a class, teacher or room is never in two places at once, and an independent checker re-verifies every generated timetable
- **Realistic rules:** teacher availability (click the periods they can't teach), teacher daily limits, room types and sizes (labs, computer labs) and a daily limit per subject
- **Good timetables, not just valid ones:** spreads each subject across the week, avoids the last period and avoids idle gaps in teachers' days
- **Explains impossible setups:** for example *"Ms Dlamini has 41 lessons a week but only 35 free periods"* or *"Grade 10A CAT needs a computer lab for 34 learners, but none fits"*
- **Views by class, teacher or room**, with colour-coded subjects, a print layout and CSV export
- **Save and reopen timetables**; comes with a sample South African high school (CAPS-style FET subjects)

## Tech stack

| Layer | Tools |
|---|---|
| Solver | Google OR-Tools CP-SAT (constraint programming) |
| Backend | Python 3.13, Django 6, Django REST Framework |
| Frontend | React 19, TypeScript, Vite |
| Database | SQLite locally, PostgreSQL in production (`DATABASE_URL`) |
| Testing / CI | pytest + pytest-django (25 tests), GitHub Actions |
| Hosting | Render (free plan; Django serves the built React app through WhiteNoise) |

## How the solver works

Each possible placement is a yes/no decision variable:

```
x[lesson, day, period, room] = 1  if that lesson is taught then and there
```

Variables are only created for valid options: rooms of the right type that fit the class, and periods when the teacher is available. The sample school needs about 3,500 of them.

**Hard rules** (must hold):

| Rule | Constraint |
|---|---|
| Every lesson gets its periods | `Σ x[l, ·, ·, ·] = per_week(l)` |
| No class, teacher or room clashes | `AddAtMostOne` over each (class, slot), (teacher, slot) and (room, slot) |
| Subject spread limit | `Σ x[l, d, ·, ·] ≤ max_per_day(l)` for each day |
| Teacher daily limit | `Σ x[lessons of t, d, ·, ·] ≤ max_per_day(t)` |

**Soft goals** (a weighted penalty the solver minimises):
- a subject repeated on the same day (weight 10)
- a lesson in the last period (weight 3)
- a teacher idle gap, meaning a free period with lessons both before and after it that day (weight 2)

**Explaining failures:** before solving, `diagnose()` runs fast counting checks: each class's and teacher's load against the available periods, demand for each room type against its capacity, rooms large enough for each class, and per-week totals against daily limits. These catch most impossible setups and name the exact cause. If the totals add up but the combination is still impossible, the solver proves it infeasible and the app suggests what to relax.

The sample school (4 classes, 8 teachers, 6 rooms, 112 lessons a week) solves to a **proven optimal** timetable in about 1.5 seconds on a laptop, with zero penalty. On the free hosting plan, which has very little CPU, the solver stops at its 10-second limit with a valid, near-optimal timetable.

## API

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/sample/` | Sample school setup |
| `POST` | `/api/solve/` | `{ "spec": {...} }` → status, entries, problems, stats (not saved) |
| `GET/POST` | `/api/timetables/` | List or save timetables |
| `GET/PUT/PATCH/DELETE` | `/api/timetables/{id}/` | Read, update or delete one |
| `POST` | `/api/timetables/{id}/solve/` | Generate and store the result |
| `GET` | `/api/timetables/{id}/export/` | Download as CSV |

Setup format (`spec`):

```json
{
  "days": ["Mon", "Tue", "Wed", "Thu", "Fri"],
  "periods": 7,
  "teachers": [{ "id": "t1", "name": "Ms Dlamini", "unavailable": [[4, 6]], "max_per_day": 6 }],
  "rooms": [{ "id": "r5", "name": "Science Lab", "type": "lab", "capacity": 36 }],
  "classes": [{ "id": "c1", "name": "Grade 10A", "size": 34 }],
  "lessons": [{ "id": "c1-maths", "class": "c1", "subject": "Mathematics", "teacher": "t1",
                "per_week": 5, "max_per_day": 2, "room_type": "classroom" }]
}
```

For public use, the API caps the solver at 20 seconds per request, limits setup sizes, and rate-limits solving per IP address.

## Run it locally

```bash
git clone https://github.com/ZMMaliwa/school-timetable.git
cd school-timetable

python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt -r backend/requirements-dev.txt
cd backend && python manage.py migrate && python manage.py runserver   # API on :8000

cd frontend && npm install && npm run dev                              # UI on :5173
```

Run the tests with `cd backend && python -m pytest`.

## Deploy (Render)

`render.yaml` is a Render Blueprint: **New → Blueprint**, pick this repo. To keep saved timetables across deploys, set `DATABASE_URL` to a PostgreSQL database.

## Ideas for what's next

- Double periods (two lessons back to back, e.g. for practicals)
- Lock lessons in place by hand, then re-solve around them
- Import teachers, classes and lessons from a spreadsheet
- Separate timetables for each grade, with shared teachers
