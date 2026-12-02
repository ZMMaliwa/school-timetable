import { Fragment, useState } from "react";
import { newId, type Lesson, type SchoolClass, type Spec, type Teacher } from "../lib/types";

type Tab = "setup" | "teachers" | "rooms" | "classes" | "lessons";

interface Props {
  spec: Spec;
  onChange: (spec: Spec) => void;
}

const num = (v: string, min = 0) => Math.max(min, Number.parseInt(v || "0", 10) || 0);

export function Editor({ spec, onChange }: Props) {
  const [tab, setTab] = useState<Tab>("lessons");
  const [openTeacher, setOpenTeacher] = useState<string | null>(null);
  const set = (patch: Partial<Spec>) => onChange({ ...spec, ...patch });
  const ids = (list: { id: string }[]) => list.map((i) => i.id);
  const roomTypes = [...new Set(spec.rooms.map((r) => r.type || "classroom"))];
  const lessonCount = (pred: (l: Lesson) => boolean) =>
    spec.lessons.filter(pred).reduce((n, l) => n + (l.per_week || 0), 0);

  const tabs: [Tab, string, number][] = [
    ["setup", "Days & periods", spec.days.length],
    ["teachers", "Teachers", spec.teachers.length],
    ["rooms", "Rooms", spec.rooms.length],
    ["classes", "Classes", spec.classes.length],
    ["lessons", "Lessons", spec.lessons.length],
  ];

  function updateItem<K extends "teachers" | "rooms" | "classes" | "lessons">(
    key: K,
    id: string,
    patch: Partial<Spec[K][number]>,
  ) {
    set({ [key]: (spec[key] as { id: string }[]).map((i) => (i.id === id ? { ...i, ...patch } : i)) } as Partial<Spec>);
  }

  function removeTeacher(t: Teacher) {
    set({ teachers: spec.teachers.filter((x) => x.id !== t.id), lessons: spec.lessons.filter((l) => l.teacher !== t.id) });
  }
  function removeClass(c: SchoolClass) {
    set({ classes: spec.classes.filter((x) => x.id !== c.id), lessons: spec.lessons.filter((l) => l.class !== c.id) });
  }

  function toggleSlot(t: Teacher, d: number, p: number) {
    const un = t.unavailable ?? [];
    const has = un.some(([a, b]) => a === d && b === p);
    updateItem("teachers", t.id, {
      unavailable: has ? un.filter(([a, b]) => !(a === d && b === p)) : [...un, [d, p] as [number, number]],
    });
  }

  return (
    <section className="card editor">
      <nav className="tabs" role="tablist">
        {tabs.map(([key, label, count]) => (
          <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>
            {label} <span className="count">{count}</span>
          </button>
        ))}
      </nav>

      {tab === "setup" && (
        <div className="setup">
          <label>
            School days (comma-separated)
            <input
              value={spec.days.join(", ")}
              onChange={(e) => set({ days: e.target.value.split(",").map((d) => d.trim()).filter(Boolean) })}
            />
          </label>
          <label>
            Periods per day
            <input type="number" min={1} max={12} value={spec.periods} onChange={(e) => set({ periods: num(e.target.value, 1) })} />
          </label>
          <fieldset>
            <legend>Preferences (the solver tries to meet these)</legend>
            {(
              [
                ["spread_subjects", "Spread each subject across the week"],
                ["avoid_last_period", "Keep the last period free where possible"],
                ["compact_teachers", "Avoid idle gaps in teachers' days"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="check">
                <input
                  type="checkbox"
                  checked={spec.options?.[key] ?? true}
                  onChange={(e) => set({ options: { ...spec.options, [key]: e.target.checked } })}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <p className="muted small">
            {spec.days.length * spec.periods} periods per week for each class, teacher and room.
          </p>
        </div>
      )}

      {tab === "teachers" && (
        <table className="grid-edit">
          <thead>
            <tr><th>Name</th><th>Max lessons / day</th><th>Load / week</th><th>Unavailable</th><th /></tr>
          </thead>
          <tbody>
            {spec.teachers.map((t) => (
              <Fragment key={t.id}>
                <tr>
                  <td><input value={t.name} onChange={(e) => updateItem("teachers", t.id, { name: e.target.value })} /></td>
                  <td>
                    <input type="number" min={0} max={spec.periods} value={t.max_per_day ?? ""} placeholder="no limit"
                      onChange={(e) => updateItem("teachers", t.id, { max_per_day: e.target.value ? num(e.target.value, 1) : null })} />
                  </td>
                  <td className="num">{lessonCount((l) => l.teacher === t.id)}</td>
                  <td>
                    <button className="link" onClick={() => setOpenTeacher(openTeacher === t.id ? null : t.id)}>
                      {(t.unavailable ?? []).length} period(s) {openTeacher === t.id ? "▲" : "▼"}
                    </button>
                  </td>
                  <td><button className="icon" aria-label={`Remove ${t.name}`} onClick={() => removeTeacher(t)}>✕</button></td>
                </tr>
                {openTeacher === t.id && (
                  <tr className="sub">
                    <td colSpan={5}>
                      <p className="muted small">Click the periods when {t.name || "this teacher"} can't teach.</p>
                      <table className="avail">
                        <thead><tr><th />{spec.days.map((d) => <th key={d}>{d}</th>)}</tr></thead>
                        <tbody>
                          {Array.from({ length: spec.periods }, (_, p) => (
                            <tr key={p}>
                              <th>P{p + 1}</th>
                              {spec.days.map((d, di) => {
                                const off = (t.unavailable ?? []).some(([a, b]) => a === di && b === p);
                                return (
                                  <td key={d}>
                                    <button className={`slot ${off ? "off" : ""}`} aria-pressed={off}
                                      aria-label={`${d} period ${p + 1} ${off ? "unavailable" : "available"}`}
                                      onClick={() => toggleSlot(t, di, p)}>{off ? "✕" : ""}</button>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={5}>
              <button className="secondary" onClick={() => set({ teachers: [...spec.teachers, { id: newId("t", ids(spec.teachers)), name: "", unavailable: [], max_per_day: null }] })}>
                + Add teacher
              </button>
            </td></tr>
          </tfoot>
        </table>
      )}

      {tab === "rooms" && (
        <table className="grid-edit">
          <thead><tr><th>Name</th><th>Type</th><th>Seats</th><th /></tr></thead>
          <tbody>
            {spec.rooms.map((r) => (
              <tr key={r.id}>
                <td><input value={r.name} onChange={(e) => updateItem("rooms", r.id, { name: e.target.value })} /></td>
                <td><input list="room-types" value={r.type} onChange={(e) => updateItem("rooms", r.id, { type: e.target.value })} /></td>
                <td><input type="number" min={1} value={r.capacity} onChange={(e) => updateItem("rooms", r.id, { capacity: num(e.target.value, 1) })} /></td>
                <td><button className="icon" aria-label={`Remove ${r.name}`} onClick={() => set({ rooms: spec.rooms.filter((x) => x.id !== r.id) })}>✕</button></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={4}>
            <button className="secondary" onClick={() => set({ rooms: [...spec.rooms, { id: newId("r", ids(spec.rooms)), name: `Room ${spec.rooms.length + 1}`, type: "classroom", capacity: 40 }] })}>
              + Add room
            </button>
          </td></tr></tfoot>
        </table>
      )}

      {tab === "classes" && (
        <table className="grid-edit">
          <thead><tr><th>Class</th><th>Learners</th><th>Lessons / week</th><th /></tr></thead>
          <tbody>
            {spec.classes.map((c) => (
              <tr key={c.id}>
                <td><input value={c.name} onChange={(e) => updateItem("classes", c.id, { name: e.target.value })} /></td>
                <td><input type="number" min={1} value={c.size} onChange={(e) => updateItem("classes", c.id, { size: num(e.target.value, 1) })} /></td>
                <td className="num">
                  {lessonCount((l) => l.class === c.id)} / {spec.days.length * spec.periods}
                </td>
                <td><button className="icon" aria-label={`Remove ${c.name}`} onClick={() => removeClass(c)}>✕</button></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={4}>
            <button className="secondary" onClick={() => set({ classes: [...spec.classes, { id: newId("c", ids(spec.classes)), name: "", size: 30 }] })}>
              + Add class
            </button>
          </td></tr></tfoot>
        </table>
      )}

      {tab === "lessons" && (
        <>
          {(spec.classes.length === 0 || spec.teachers.length === 0) && (
            <p className="notice">Add at least one class and one teacher first.</p>
          )}
          <table className="grid-edit">
            <thead>
              <tr><th>Class</th><th>Subject</th><th>Teacher</th><th>Per week</th><th>Max / day</th><th>Room type</th><th /></tr>
            </thead>
            <tbody>
              {spec.lessons.map((l) => (
                <tr key={l.id}>
                  <td>
                    <select value={l.class} onChange={(e) => updateItem("lessons", l.id, { class: e.target.value })}>
                      {spec.classes.map((c) => <option key={c.id} value={c.id}>{c.name || c.id}</option>)}
                    </select>
                  </td>
                  <td><input value={l.subject} onChange={(e) => updateItem("lessons", l.id, { subject: e.target.value })} /></td>
                  <td>
                    <select value={l.teacher} onChange={(e) => updateItem("lessons", l.id, { teacher: e.target.value })}>
                      {spec.teachers.map((t) => <option key={t.id} value={t.id}>{t.name || t.id}</option>)}
                    </select>
                  </td>
                  <td><input type="number" min={1} max={spec.days.length * spec.periods} value={l.per_week} onChange={(e) => updateItem("lessons", l.id, { per_week: num(e.target.value, 1) })} /></td>
                  <td><input type="number" min={1} max={spec.periods} value={l.max_per_day} onChange={(e) => updateItem("lessons", l.id, { max_per_day: num(e.target.value, 1) })} /></td>
                  <td><input list="room-types" value={l.room_type} onChange={(e) => updateItem("lessons", l.id, { room_type: e.target.value })} /></td>
                  <td><button className="icon" aria-label="Remove lesson" onClick={() => set({ lessons: spec.lessons.filter((x) => x.id !== l.id) })}>✕</button></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={7}>
              <button
                className="secondary"
                disabled={!spec.classes.length || !spec.teachers.length}
                onClick={() =>
                  set({
                    lessons: [
                      ...spec.lessons,
                      { id: newId("l", ids(spec.lessons)), class: spec.classes[0]?.id ?? "", subject: "", teacher: spec.teachers[0]?.id ?? "", per_week: 4, max_per_day: 1, room_type: "classroom" },
                    ],
                  })
                }
              >
                + Add lesson
              </button>
            </td></tr></tfoot>
          </table>
        </>
      )}
      <datalist id="room-types">
        {[...new Set([...roomTypes, "classroom", "lab", "computer lab", "hall"])].map((t) => <option key={t} value={t} />)}
      </datalist>
    </section>
  );
}
