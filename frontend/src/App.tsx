import { useEffect, useRef, useState } from "react";
import { Editor } from "./components/Editor";
import { TimetableView } from "./components/TimetableView";
import { api } from "./lib/api";
import { emptySpec, type SavedSummary, type SolveResult, type Spec } from "./lib/types";
import { Icon, More } from "./ui/icons";
import { ThemeToggle, useToast } from "./ui/theme";

const STATUS: Record<SolveResult["status"], { title: string; tone: "good" | "warn" | "bad" }> = {
  optimal: { title: "Done! This is the best timetable possible", tone: "good" },
  feasible: { title: "Done! Here's a clash-free timetable", tone: "good" },
  infeasible: { title: "These rules can't all fit in one week", tone: "bad" },
  invalid: { title: "A few details need fixing first", tone: "warn" },
  timeout: { title: "The solver ran out of time", tone: "warn" },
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
  const [menu, setMenu] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const resultRef = useRef<HTMLDivElement>(null);
  const toast = useToast();

  const refreshSaved = () => api.list().then(setSaved).catch(() => setSaved([]));

  useEffect(() => {
    api.sample().then(setSpec).catch(() => setSpec(emptySpec()));
    refreshSaved();
  }, []);

  useEffect(() => {
    if (busy !== "solve") return;
    setElapsed(0);
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menu]);

  function edit(next: Spec) {
    setSpec(next);
    setDirty(true);
  }

  async function generate() {
    setBusy("solve");
    setError(null);
    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    try {
      if (savedId) {
        await api.update(savedId, name, spec);
        const t = await api.solveSaved(savedId);
        setResult(t.result);
        refreshSaved();
      } else {
        setResult(await api.solve(spec));
      }
      setDirty(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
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
      toast.show("Timetable saved");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setBusy(null);
    }
  }

  async function open(id: number) {
    try {
      const t = await api.get(id);
      setSpec(t.spec);
      setName(t.name);
      setSavedId(t.id);
      setResult(t.result);
      setDirty(false);
      toast.show(`Opened “${t.name}”`);
    } catch {
      setError("Couldn't open that timetable.");
    }
  }

  async function loadSample() {
    setSpec(await api.sample());
    setName("Sample High School · Term 1");
    setSavedId(null);
    setResult(null);
    setDirty(false);
  }

  function startBlank() {
    setSpec(emptySpec());
    setName("New timetable");
    setSavedId(null);
    setResult(null);
    setDirty(false);
  }

  const totalLessons = spec.lessons.reduce((n, l) => n + (l.per_week || 0), 0);
  const status = result ? STATUS[result.status] : null;

  return (
    <>
      <header className="topbar no-print">
        <div className="topbar-inner">
          <a className="brand" href="/">
            <span className="brand-mark"><More.Calendar /></span>
            <span>Timetable<small>Smart school scheduler</small></span>
          </a>
          <div className="topbar-actions">
            <a className="btn btn-ghost btn-sm" href="https://github.com/ZMMaliwa/school-timetable" target="_blank" rel="noreferrer"><Icon.Github /><span className="hide-sm">Source</span></a>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container">
        <section className="hero no-print" style={{ paddingBottom: 12 }}>
          <span className="eyebrow">Google OR-Tools constraint solver</span>
          <h1>Clash-free school timetables in seconds</h1>
          <p>Fill in your teachers, rooms, classes and lessons, or start from the sample school. The solver builds a week with no clashes, and tells you exactly what to change when that&apos;s impossible.</p>
        </section>

        {/* Sticky action bar */}
        <div className="actionbar no-print">
          <div className="card">
            <div className="menu" onClick={(e) => e.stopPropagation()}>
              <button className="btn btn-secondary btn-sm" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
                <More.Folder /> <span className="hide-sm">Timetables</span> <More.ChevronDown />
              </button>
              {menu && (
                <div className="menu-pop" role="menu">
                  <button role="menuitem" onClick={() => { setMenu(false); loadSample(); }}><Icon.Sparkles /> Load the sample school</button>
                  <button role="menuitem" onClick={() => { setMenu(false); startBlank(); }}><More.Plus /> Start a blank timetable</button>
                  {saved.length > 0 && <div className="label-sm">Saved</div>}
                  {saved.slice(0, 8).map((s) => (
                    <button role="menuitem" key={s.id} onClick={() => { setMenu(false); open(s.id); }}>
                      <More.Calendar /> <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</span>
                      <span className={`chip ${s.status === "optimal" || s.status === "feasible" ? "good" : ""}`} style={{ fontSize: 11, padding: "1px 7px" }}>{s.status}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <input className="name-input" value={name} onChange={(e) => { setName(e.target.value); setDirty(true); }} aria-label="Timetable name" maxLength={120} />
            {dirty && savedId && <span className="dirty-dot" title="Unsaved changes" aria-label="Unsaved changes" />}
            <button className="btn btn-ghost btn-sm" onClick={save} disabled={busy !== null}>
              {busy === "save" ? <span className="spinner" /> : <More.Save />} <span className="hide-sm">{savedId ? "Save" : "Save"}</span>
            </button>
            <button className="btn btn-primary" onClick={generate} disabled={busy !== null || !totalLessons}>
              {busy === "solve" ? <><span className="spinner" /> Generating…</> : <><More.Wand /> Generate</>}
            </button>
          </div>
        </div>

        {error && <div className="notice error no-print" role="alert" style={{ marginBottom: 16 }}><Icon.Alert /> {error}</div>}

        <div className="no-print">
          <Editor spec={spec} onChange={edit} onGenerate={generate} canGenerate={!!totalLessons && busy === null} />
        </div>

        <div ref={resultRef} style={{ scrollMarginTop: 140 }} />
        <div className="stack-lg page">
          {busy === "solve" && (
            <section className="card status-banner status-warn no-print fade-in" aria-live="polite">
              <div className="status-icon"><span className="spinner" /></div>
              <div className="stack" style={{ gap: 8, flex: 1 }}>
                <strong>Building your timetable… {elapsed}s</strong>
                <p className="small muted">The solver tries millions of combinations and keeps improving the week until its 10-second limit.</p>
                <div className="meter" style={{ height: 6, borderRadius: 99, background: "var(--surface-2)", overflow: "hidden" }}>
                  <span style={{ display: "block", height: "100%", width: `${Math.min(100, elapsed * 10)}%`, background: "var(--accent)", transition: "width 1s linear" }} />
                </div>
              </div>
            </section>
          )}

          {result && status && busy !== "solve" && (
            <>
              <section className={`card status-banner status-${status.tone} no-print fade-in`} aria-live="polite">
                <div className="status-icon">{status.tone === "good" ? <Icon.Check /> : <Icon.Alert />}</div>
                <div className="stack" style={{ gap: 6, flex: 1 }}>
                  <strong style={{ fontSize: 16 }}>{status.title}</strong>
                  {result.stats?.seconds !== undefined && (
                    <p className="small muted tabular">
                      {result.entries.length} lessons placed in {result.stats.seconds}s
                      {result.stats.variables ? ` · ${result.stats.variables.toLocaleString()} options considered` : ""}
                    </p>
                  )}
                  {dirty && <p className="small" style={{ color: "var(--warn)" }}>You&apos;ve changed the setup since this was generated. Press Generate again to update it.</p>}
                  {result.problems.length > 0 && (
                    <div className="stack" style={{ gap: 6, marginTop: 6 }}>
                      <p className="small" style={{ fontWeight: 600 }}>What to change:</p>
                      <ul className="small" style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4 }}>{result.problems.map((p) => <li key={p}>{p}</li>)}</ul>
                    </div>
                  )}
                  {result.issues && result.issues.length > 0 && (
                    <ul className="small" style={{ margin: 0, paddingLeft: 18, color: "var(--bad)", display: "grid", gap: 4 }}>{result.issues.map((p) => <li key={p}>{p}</li>)}</ul>
                  )}
                </div>
              </section>
              {result.entries.length > 0 && <TimetableView spec={spec} result={result} title={name} />}
            </>
          )}
        </div>
      </main>

      <footer className="footer no-print">
        <div className="container">
          <span>Built by Zukisa Maliwa · Python, Google OR-Tools (CP-SAT), Django REST Framework, React, TypeScript</span>
          <a href="https://github.com/ZMMaliwa/school-timetable">Source on GitHub</a>
        </div>
      </footer>
      {toast.node}
    </>
  );
}
