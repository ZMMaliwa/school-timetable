import { useMemo, useState } from "react";
import type { Entry, SolveResult, Spec } from "../lib/types";

type View = "class" | "teacher" | "room";

// A calm, colour-blind-friendly palette; each subject keeps its colour across views.
const PALETTE = ["#dbeafe", "#dcfce7", "#fef3c7", "#fce7f3", "#e0e7ff", "#ccfbf1", "#ffedd5", "#ede9fe", "#f1f5f9", "#fee2e2"];

function toCsv(spec: Spec, entries: Entry[], names: Record<string, Record<string, string>>) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [["Day", "Period", "Class", "Subject", "Teacher", "Room"]];
  for (const e of entries) {
    rows.push([spec.days[e.day], String(e.period + 1), names.class[e.class], e.subject, names.teacher[e.teacher], names.room[e.room]]);
  }
  return rows.map((r) => r.map(esc).join(",")).join("\n");
}

export function TimetableView({ spec, result, title }: { spec: Spec; result: SolveResult; title: string }) {
  const [view, setView] = useState<View>("class");
  const names = useMemo(
    () => ({
      class: Object.fromEntries(spec.classes.map((c) => [c.id, c.name || c.id])),
      teacher: Object.fromEntries(spec.teachers.map((t) => [t.id, t.name || t.id])),
      room: Object.fromEntries(spec.rooms.map((r) => [r.id, r.name || r.id])),
    }),
    [spec],
  );
  const options = Object.entries(names[view]);
  const [selected, setSelected] = useState<Record<View, string>>({ class: "", teacher: "", room: "" });
  const current = selected[view] || options[0]?.[0] || "";

  const colour = useMemo(() => {
    const subjects = [...new Set(result.entries.map((e) => e.subject))].sort();
    return Object.fromEntries(subjects.map((s, i) => [s, PALETTE[i % PALETTE.length]]));
  }, [result.entries]);

  const cell = (d: number, p: number) => result.entries.find((e) => e.day === d && e.period === p && e[view] === current);
  const load = result.entries.filter((e) => e[view] === current).length;

  function download() {
    const blob = new Blob([toCsv(spec, result.entries, names)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${title || "timetable"}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <section className="card timetable">
      <div className="tt-head no-print">
        <div className="segmented" role="tablist" aria-label="View timetable by">
          {(["class", "teacher", "room"] as View[]).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} className={view === v ? "active" : ""} onClick={() => setView(v)}>
              By {v}
            </button>
          ))}
        </div>
        <select value={current} onChange={(e) => setSelected({ ...selected, [view]: e.target.value })} aria-label={`Choose ${view}`}>
          {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <span className="muted small">{load} lessons this week</span>
        <span className="spacer" />
        <button className="secondary" onClick={() => window.print()}>Print</button>
        <button className="secondary" onClick={download}>Download CSV</button>
      </div>

      <h2 className="print-only">{title} — {names[view][current]}</h2>
      <div className="tt-scroll">
        <table className="tt">
          <thead>
            <tr>
              <th className="period-col">Period</th>
              {spec.days.map((d) => <th key={d}>{d}</th>)}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: spec.periods }, (_, p) => (
              <tr key={p}>
                <th className="period-col">{p + 1}</th>
                {spec.days.map((d, di) => {
                  const e = cell(di, p);
                  return (
                    <td key={d}>
                      {e ? (
                        <div className="lesson" style={{ background: colour[e.subject] }}>
                          <strong>{e.subject}</strong>
                          <span>{view === "teacher" ? names.class[e.class] : names.teacher[e.teacher]}</span>
                          <span className="muted">{view === "room" ? names.class[e.class] : names.room[e.room]}</span>
                        </div>
                      ) : (
                        <div className="free">Free</div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
