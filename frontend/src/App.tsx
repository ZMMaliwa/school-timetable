import { useEffect, useRef, useState } from "react";
import { Editor } from "./components/Editor";
import { TimetableView } from "./components/TimetableView";
import { api } from "./lib/api";
import { emptySpec, type SavedSummary, type SolveResult, type Spec } from "./lib/types";

const STATUS_TEXT: Record<SolveResult["status"], string> = {
  optimal: "Best possible timetable found",
  feasible: "Valid timetable found (the solver stopped before proving it's the best)",
  infeasible: "No valid timetable exists for these rules",
  invalid: "Some details need fixing first",
  timeout: "The solver ran out of time",
};

export default function App() {
  const [spec, setSpec] = useState<Spec>(emptySpec());
  const [name, setName] = useState("Sample High School · Term 1");
  const [savedId, setSavedId] = useState<number | null>(null);
  const [saved, setSaved] = useState<SavedSummary[]>([]);
  const [result, setResult] = useState<SolveResult | null>(null);
  const [busy, setBusy] = useState<"solve" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  const refreshSaved = () => api.list().then(setSaved).catch(() => setSaved([]));

  useEffect(() => {
    api.sample().then(setSpec).catch(() => setSpec(emptySpec()));
    refreshSaved();
  }, []);

  function edit(next: Spec) {
    setSpec(next);
    setDirty(true);
  }

  async function generate() {
    setBusy("solve");
    setError(null);
    try {
      if (savedId) {
        // Keep the saved copy in step with what was solved.
        await api.update(savedId, name, spec);
        const t = await api.solveSaved(savedId);
        setResult(t.result);
        refreshSaved();
      } else {
        setResult(await api.solve(spec));
      }
      setDirty(false);
      // The lesson list can be long: bring the result into view.
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    setBusy("save");
    setError(null);
    try {
      const t = savedId ? await api.update(savedId, name, spec) : await api.create(name, spec);
      setSavedId(t.id);
      refreshSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(null);
    }
  }

  async function open(id: number) {
    const t = await api.get(id);
    setSpec(t.spec);
    setName(t.name);
    setSavedId(t.id);
    setResult(t.result);
    setDirty(false);
  }

  async function loadSample() {
    setSpec(await api.sample());
    setName("Sample High School · Term 1");
    setSavedId(null);
    setResult(null);
  }

  function startBlank() {
    setSpec(emptySpec());
    setName("New timetable");
    setSavedId(null);
    setResult(null);
  }

  const totalLessons = spec.lessons.reduce((n, l) => n + (l.per_week || 0), 0);

  return (
    <main>
      <header className="no-print">
        <div>
          <h1>Smart School Timetable Generator</h1>
          <p className="muted">
            Describe your teachers, rooms, classes and lessons. A constraint solver (Google OR-Tools) builds a timetable
            with no clashes, and explains what to change when that's impossible.
          </p>
        </div>
      </header>

      <div className="toolbar no-print">
        <input className="name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Timetable name" maxLength={120} />
        <button className="secondary" onClick={loadSample}>Load sample</button>
        <button className="secondary" onClick={startBlank}>Start blank</button>
        <select value={savedId ?? ""} onChange={(e) => e.target.value && open(Number(e.target.value))} aria-label="Open saved timetable">
          <option value="">Open saved…</option>
          {saved.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.status})</option>)}
        </select>
        <span className="spacer" />
        <button className="secondary" onClick={save} disabled={busy !== null}>{busy === "save" ? "Saving…" : savedId ? "Save" : "Save as new"}</button>
        <button className="primary" onClick={generate} disabled={busy !== null || !totalLessons}>
          {busy === "solve" ? "Generating…" : "Generate timetable"}
        </button>
      </div>
      {error && <p className="error no-print">{error}</p>}

      <div className="no-print">
        <Editor spec={spec} onChange={edit} />
      </div>

      {busy === "solve" && <p className="card muted no-print">Solving… this takes up to about 10 seconds (the solver keeps improving the timetable until its time limit).</p>}

      <div ref={resultRef} />
      {result && busy !== "solve" && (
        <>
          <section className={`card status status-${result.status} no-print`} aria-live="polite">
            <strong>{STATUS_TEXT[result.status]}</strong>
            {result.stats?.seconds !== undefined && (
              <span className="muted small">
                {" "}· {result.entries.length} lessons placed in {result.stats.seconds}s
                {result.stats.variables ? ` · ${result.stats.variables.toLocaleString()} decision variables` : ""}
              </span>
            )}
            {dirty && <p className="small">You've changed the setup since this was generated. Generate again to update it.</p>}
            {result.problems.length > 0 && (
              <ul>{result.problems.map((p) => <li key={p}>{p}</li>)}</ul>
            )}
            {result.issues && result.issues.length > 0 && (
              <ul className="error">{result.issues.map((p) => <li key={p}>{p}</li>)}</ul>
            )}
          </section>
          {result.entries.length > 0 && <TimetableView spec={spec} result={result} title={name} />}
        </>
      )}

      <footer className="muted small no-print">
        Built by Zukisa Maliwa with Python, Google OR-Tools (CP-SAT), Django REST Framework, React and TypeScript.{" "}
        <a href="https://github.com/ZMMaliwa/school-timetable">Source on GitHub</a>
      </footer>
    </main>
  );
}
