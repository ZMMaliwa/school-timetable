import { useMemo, useState } from "react";
import type { Entry, SolveResult, Spec } from "../lib/types";
import { More } from "../ui/icons";

type View = "class" | "teacher" | "room";

// Hues spread around the colour wheel; each subject keeps its colour across views and themes.
const HUES = [212, 152, 38, 330, 262, 178, 18, 280, 196, 0, 95, 50];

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
    return Object.fromEntries(subjects.map((s, i) => [s, HUES[i % HUES.length]]));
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

  const total = options.length;
  return (
    <section className="card fade-in">
      <div className="card-head no-print" style={{ flexWrap: "wrap" }}>
        <div className="segmented" role="tablist" aria-label="View timetable by">
          {(["class", "teacher", "room"] as View[]).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}>
              By {v}
            </button>
          ))}
        </div>
        <label className="sr-only" htmlFor="tt-pick">Choose {view}</label>
        <select id="tt-pick" className="select" style={{ width: "auto", minWidth: 180, height: 38 }} value={current} onChange={(e) => setSelected({ ...selected, [view]: e.target.value })}>
          {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <span className="small faint tabular hide-sm">{load} lessons · 1 of {total} {view}{total === 1 ? "" : view === "class" ? "es" : "s"}</span>
        <span className="spacer" />
        <button className="btn btn-ghost btn-sm" onClick={() => window.print()}><More.Printer /> <span className="hide-sm">Print</span></button>
        <button className="btn btn-secondary btn-sm" onClick={download}><More.Download /> CSV</button>
      </div>

      <h2 className="print-only">{title} · {names[view][current]}</h2>
      <div className="tt-scroll" style={{ padding: "8px 10px 4px" }}>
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
                        <div className="lesson" style={{ ["--h" as string]: colour[e.subject] }} title={`${e.subject} · ${names.teacher[e.teacher]} · ${names.class[e.class]} · ${names.room[e.room]}`}>
                          <strong>{e.subject}</strong>
                          <span>{view === "teacher" ? names.class[e.class] : names.teacher[e.teacher]}</span>
                          <span>{view === "room" ? names.class[e.class] : names.room[e.room]}</span>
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
      <div className="legend" style={{ padding: "8px 22px 18px" }}>
        {Object.entries(colour).map(([s, h]) => <span key={s}><i style={{ ["--h" as string]: h }} /> {s}</span>)}
      </div>
    </section>
  );
}
