import { Fragment, useState } from "react";
import { newId, type Lesson, type SchoolClass, type Spec, type Teacher } from "../lib/types";
import { Icon, More } from "../ui/icons";

type Step = "week" | "teachers" | "rooms" | "classes" | "lessons";

interface Props {
  spec: Spec;
  onChange: (spec: Spec) => void;
  onGenerate: () => void;
  canGenerate: boolean;
}

const ALL_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const num = (v: string, min = 0) => Math.max(min, Number.parseInt(v || "0", 10) || 0);

export function Editor({ spec, onChange, onGenerate, canGenerate }: Props) {
  const [step, setStep] = useState<Step>("lessons");
  const [openTeacher, setOpenTeacher] = useState<string | null>(null);
  const set = (patch: Partial<Spec>) => onChange({ ...spec, ...patch });
  const ids = (list: { id: string }[]) => list.map((i) => i.id);
  const roomTypes = [...new Set(spec.rooms.map((r) => r.type || "classroom"))];
  const slotsPerWeek = spec.days.length * spec.periods;
  const lessonCount = (pred: (l: Lesson) => boolean) => spec.lessons.filter(pred).reduce((n, l) => n + (l.per_week || 0), 0);
  const totalLessons = lessonCount(() => true);
  const overloaded = spec.classes.filter((c) => lessonCount((l) => l.class === c.id) > slotsPerWeek);

  const steps: { id: Step; label: string; icon: React.ReactNode; count: number | string }[] = [
    { id: "week", label: "School week", icon: <More.Calendar />, count: `${spec.days.length}×${spec.periods}` },
    { id: "teachers", label: "Teachers", icon: <More.Users />, count: spec.teachers.length },
    { id: "rooms", label: "Rooms", icon: <More.Door />, count: spec.rooms.length },
    { id: "classes", label: "Classes", icon: <More.Grad />, count: spec.classes.length },
    { id: "lessons", label: "Lessons", icon: <More.BookOpen />, count: spec.lessons.length },
  ];
  const idx = steps.findIndex((s) => s.id === step);
  const next = steps[idx + 1];

  function updateItem<K extends "teachers" | "rooms" | "classes" | "lessons">(key: K, id: string, patch: Partial<Spec[K][number]>) {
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
    updateItem("teachers", t.id, { unavailable: has ? un.filter(([a, b]) => !(a === d && b === p)) : [...un, [d, p] as [number, number]] });
  }
  function toggleDay(d: string) {
    const known = [...new Set([...ALL_DAYS, ...spec.days])];
    const nextDays = spec.days.includes(d) ? spec.days.filter((x) => x !== d) : known.filter((x) => x === d || spec.days.includes(x));
    if (nextDays.length) set({ days: nextDays });
  }

  const titles: Record<Step, [string, string]> = {
    week: ["School week", "Which days you teach and how many periods each day has."],
    teachers: ["Teachers", "Set daily limits, and click “Unavailable” to block periods a teacher can't teach."],
    rooms: ["Rooms", "Lessons that need a special room (a lab, a hall) only go into rooms of that type."],
    classes: ["Classes", "Each class needs enough periods in the week for all its lessons."],
    lessons: ["Lessons", "What each class learns, who teaches it, and how often."],
  };

  return (
    <div className="stack-lg">
      <div className="stats">
        <div className="stat"><div className="stat-label">Teachers</div><div className="stat-value">{spec.teachers.length}</div></div>
        <div className="stat"><div className="stat-label">Classes</div><div className="stat-value">{spec.classes.length}</div></div>
        <div className="stat"><div className="stat-label">Lessons to place</div><div className="stat-value">{totalLessons}</div><div className="stat-sub">per week</div></div>
        <div className="stat">
          <div className="stat-label">Periods per class</div>
          <div className="stat-value">{slotsPerWeek}</div>
          <div className={`stat-sub ${overloaded.length ? "over" : ""}`}>{overloaded.length ? `${overloaded.length} class${overloaded.length > 1 ? "es have" : " has"} too many lessons` : "Every class fits"}</div>
        </div>
      </div>

      <div className="setup">
        <nav className="card stepper" aria-label="Setup steps">
          {steps.map((s, i) => (
            <button key={s.id} aria-current={step === s.id ? "step" : undefined} onClick={() => setStep(s.id)}>
              {s.icon} <span><span className="faint small hide-sm" style={{ marginRight: 4 }}>{i + 1}.</span>{s.label}</span>
              <span className="count">{s.count}</span>
            </button>
          ))}
        </nav>

        <section className="card" style={{ minWidth: 0 }}>
          <div className="card-head">
            <div>
              <h2 className="card-title" style={{ fontSize: 16 }}>{titles[step][0]}</h2>
              <p className="card-sub">{titles[step][1]}</p>
            </div>
          </div>

          {step === "week" && (
            <div className="card-pad stack-lg">
              <div className="field">
                <span className="label">School days</span>
                <div className="day-chips">
                  {[...new Set([...ALL_DAYS, ...spec.days])].map((d) => (
                    <button key={d} className="day-chip" aria-pressed={spec.days.includes(d)} onClick={() => toggleDay(d)}>{d}</button>
                  ))}
                </div>
              </div>
              <div className="field" style={{ maxWidth: 220 }}>
                <label className="label" htmlFor="periods">Periods per day</label>
                <div className="row" style={{ flexWrap: "nowrap" }}>
                  <button className="btn btn-secondary btn-icon" aria-label="Fewer periods" onClick={() => set({ periods: Math.max(1, spec.periods - 1) })}>−</button>
                  <input id="periods" className="input tabular" style={{ textAlign: "center" }} type="number" min={1} max={12} value={spec.periods} onChange={(e) => set({ periods: Math.min(12, num(e.target.value, 1)) })} />
                  <button className="btn btn-secondary btn-icon" aria-label="More periods" onClick={() => set({ periods: Math.min(12, spec.periods + 1) })}>+</button>
                </div>
              </div>
              <div>
                <p className="label" style={{ marginBottom: 4 }}>Preferences <span className="hint">the solver tries to meet these</span></p>
                {([
                  ["spread_subjects", "Spread each subject across the week", "Avoids Maths three days in a row and nothing on Friday."],
                  ["avoid_last_period", "Keep the last period free where possible", "Useful for sport, clubs and catch-up."],
                  ["compact_teachers", "Avoid idle gaps in teachers' days", "Fewer free periods stranded between lessons."],
                ] as const).map(([key, label, hint]) => (
                  <label key={key} className="switch-row">
                    <span className="switch">
                      <input type="checkbox" checked={spec.options?.[key] ?? true} onChange={(e) => set({ options: { ...spec.options, [key]: e.target.checked } })} />
                      <span />
                    </span>
                    <span><span style={{ fontWeight: 550 }}>{label}</span><br /><span className="small muted">{hint}</span></span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {step === "teachers" && (
            <>
              <div className="table-wrap">
                <table className="edit-table">
                  <thead><tr><th>Name</th><th>Max lessons a day</th><th>Weekly load</th><th>Unavailable</th><th /></tr></thead>
                  <tbody>
                    {spec.teachers.map((t) => (
                      <Fragment key={t.id}>
                        <tr>
                          <td><input className="input" aria-label="Teacher name" placeholder="e.g. Ms Dlamini" value={t.name} onChange={(e) => updateItem("teachers", t.id, { name: e.target.value })} /></td>
                          <td><input className="input" type="number" min={0} max={spec.periods} value={t.max_per_day ?? ""} placeholder="Any" aria-label="Max lessons a day" onChange={(e) => updateItem("teachers", t.id, { max_per_day: e.target.value ? num(e.target.value, 1) : null })} /></td>
                          <td className="num">{lessonCount((l) => l.teacher === t.id)} lessons</td>
                          <td>
                            <button className="btn btn-ghost btn-sm" aria-expanded={openTeacher === t.id} onClick={() => setOpenTeacher(openTeacher === t.id ? null : t.id)}>
                              {(t.unavailable ?? []).length ? `${(t.unavailable ?? []).length} blocked` : "Always available"} <More.ChevronDown />
                            </button>
                          </td>
                          <td><button className="btn btn-ghost btn-icon btn-sm" aria-label={`Remove ${t.name || "teacher"}`} onClick={() => removeTeacher(t)}><More.Trash /></button></td>
                        </tr>
                        {openTeacher === t.id && (
                          <tr>
                            <td colSpan={5} style={{ background: "var(--surface-2)", padding: "14px 22px" }}>
                              <p className="small muted" style={{ marginBottom: 8 }}>Click the periods when {t.name || "this teacher"} can&apos;t teach. Red means blocked.</p>
                              <div className="table-wrap">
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
                                              <button className={`slot ${off ? "off" : ""}`} aria-pressed={off} aria-label={`${d} period ${p + 1}: ${off ? "blocked" : "available"}`} onClick={() => toggleSlot(t, di, p)}>{off && <Icon.X />}</button>
                                            </td>
                                          );
                                        })}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              {!spec.teachers.length && <Empty text="No teachers yet." />}
              <div className="table-foot">
                <button className="btn btn-secondary btn-sm" onClick={() => set({ teachers: [...spec.teachers, { id: newId("t", ids(spec.teachers)), name: "", unavailable: [], max_per_day: null }] })}><More.Plus /> Add teacher</button>
              </div>
            </>
          )}

          {step === "rooms" && (
            <>
              <div className="table-wrap">
                <table className="edit-table">
                  <thead><tr><th>Name</th><th>Type</th><th>Seats</th><th /></tr></thead>
                  <tbody>
                    {spec.rooms.map((r) => (
                      <tr key={r.id}>
                        <td><input className="input" aria-label="Room name" value={r.name} onChange={(e) => updateItem("rooms", r.id, { name: e.target.value })} /></td>
                        <td><input className="input" aria-label="Room type" list="room-types" value={r.type} onChange={(e) => updateItem("rooms", r.id, { type: e.target.value })} /></td>
                        <td><input className="input" aria-label="Seats" type="number" min={1} value={r.capacity} onChange={(e) => updateItem("rooms", r.id, { capacity: num(e.target.value, 1) })} /></td>
                        <td><button className="btn btn-ghost btn-icon btn-sm" aria-label={`Remove ${r.name}`} onClick={() => set({ rooms: spec.rooms.filter((x) => x.id !== r.id) })}><More.Trash /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!spec.rooms.length && <Empty text="No rooms yet." />}
              <div className="table-foot">
                <button className="btn btn-secondary btn-sm" onClick={() => set({ rooms: [...spec.rooms, { id: newId("r", ids(spec.rooms)), name: `Room ${spec.rooms.length + 1}`, type: "classroom", capacity: 40 }] })}><More.Plus /> Add room</button>
              </div>
            </>
          )}

          {step === "classes" && (
            <>
              <div className="table-wrap">
                <table className="edit-table">
                  <thead><tr><th>Class</th><th>Learners</th><th>Lessons a week</th><th /></tr></thead>
                  <tbody>
                    {spec.classes.map((c) => {
                      const n = lessonCount((l) => l.class === c.id);
                      return (
                        <tr key={c.id}>
                          <td><input className="input" aria-label="Class name" placeholder="e.g. Grade 10A" value={c.name} onChange={(e) => updateItem("classes", c.id, { name: e.target.value })} /></td>
                          <td><input className="input" aria-label="Learners" type="number" min={1} value={c.size} onChange={(e) => updateItem("classes", c.id, { size: num(e.target.value, 1) })} /></td>
                          <td className={`num ${n > slotsPerWeek ? "over" : ""}`}>{n} of {slotsPerWeek}{n > slotsPerWeek && " (too many)"}</td>
                          <td><button className="btn btn-ghost btn-icon btn-sm" aria-label={`Remove ${c.name || "class"}`} onClick={() => removeClass(c)}><More.Trash /></button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {!spec.classes.length && <Empty text="No classes yet." />}
              <div className="table-foot">
                <button className="btn btn-secondary btn-sm" onClick={() => set({ classes: [...spec.classes, { id: newId("c", ids(spec.classes)), name: "", size: 30 }] })}><More.Plus /> Add class</button>
              </div>
            </>
          )}

          {step === "lessons" && (
            <>
              {(spec.classes.length === 0 || spec.teachers.length === 0) && (
                <div style={{ padding: "16px 22px 0" }}><div className="notice info"><Icon.Alert /> Add at least one class and one teacher first.</div></div>
              )}
              <div className="table-wrap">
                <table className="edit-table">
                  <thead><tr><th>Class</th><th>Subject</th><th>Teacher</th><th>A week</th><th>Max a day</th><th>Room type</th><th /></tr></thead>
                  <tbody>
                    {spec.lessons.map((l) => (
                      <tr key={l.id}>
                        <td><select className="select" aria-label="Class" value={l.class} onChange={(e) => updateItem("lessons", l.id, { class: e.target.value })}>{spec.classes.map((c) => <option key={c.id} value={c.id}>{c.name || c.id}</option>)}</select></td>
                        <td><input className="input" aria-label="Subject" placeholder="e.g. Maths" value={l.subject} onChange={(e) => updateItem("lessons", l.id, { subject: e.target.value })} /></td>
                        <td><select className="select" aria-label="Teacher" value={l.teacher} onChange={(e) => updateItem("lessons", l.id, { teacher: e.target.value })}>{spec.teachers.map((t) => <option key={t.id} value={t.id}>{t.name || t.id}</option>)}</select></td>
                        <td><input className="input" aria-label="Lessons a week" type="number" min={1} max={slotsPerWeek} value={l.per_week} onChange={(e) => updateItem("lessons", l.id, { per_week: num(e.target.value, 1) })} /></td>
                        <td><input className="input" aria-label="Max a day" type="number" min={1} max={spec.periods} value={l.max_per_day} onChange={(e) => updateItem("lessons", l.id, { max_per_day: num(e.target.value, 1) })} /></td>
                        <td><input className="input" aria-label="Room type" list="room-types" value={l.room_type} onChange={(e) => updateItem("lessons", l.id, { room_type: e.target.value })} /></td>
                        <td><button className="btn btn-ghost btn-icon btn-sm" aria-label="Remove lesson" onClick={() => set({ lessons: spec.lessons.filter((x) => x.id !== l.id) })}><More.Trash /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!spec.lessons.length && <Empty text="No lessons yet." />}
              <div className="table-foot">
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={!spec.classes.length || !spec.teachers.length}
                  onClick={() => set({ lessons: [...spec.lessons, { id: newId("l", ids(spec.lessons)), class: spec.classes[0]?.id ?? "", subject: "", teacher: spec.teachers[0]?.id ?? "", per_week: 4, max_per_day: 1, room_type: "classroom" }] })}
                >
                  <More.Plus /> Add lesson
                </button>
              </div>
            </>
          )}

          <div className="table-foot" style={{ borderTop: "1px solid var(--border)", justifyContent: "flex-end" }}>
            {idx > 0 && <button className="btn btn-ghost" onClick={() => setStep(steps[idx - 1].id)}>Back</button>}
            {next ? (
              <button className="btn btn-secondary" onClick={() => setStep(next.id)}>Next: {next.label} <Icon.Arrow /></button>
            ) : (
              <button className="btn btn-primary" onClick={onGenerate} disabled={!canGenerate}><More.Wand /> Generate timetable</button>
            )}
          </div>
          <datalist id="room-types">{[...new Set([...roomTypes, "classroom", "lab", "computer lab", "hall"])].map((t) => <option key={t} value={t} />)}</datalist>
        </section>
      </div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="muted small" style={{ padding: "20px 22px 0" }}>{text} Add one below, or load the sample school from the Timetables menu.</p>;
}
