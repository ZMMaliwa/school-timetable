import type { Saved, SavedSummary, SolveResult, Spec } from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data.detail ??
      Object.entries(data)
        .map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`)
        .join("; ");
    throw new Error(msg || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  sample: () => request<Spec>("/api/sample/"),
  solve: (spec: Spec) => request<SolveResult>("/api/solve/", { method: "POST", body: JSON.stringify({ spec }) }),
  list: () => request<{ results: SavedSummary[] }>("/api/timetables/").then((d) => d.results),
  get: (id: number) => request<Saved>(`/api/timetables/${id}/`),
  create: (name: string, spec: Spec) =>
    request<Saved>("/api/timetables/", { method: "POST", body: JSON.stringify({ name, spec }) }),
  update: (id: number, name: string, spec: Spec) =>
    request<Saved>(`/api/timetables/${id}/`, { method: "PUT", body: JSON.stringify({ name, spec }) }),
  solveSaved: (id: number) => request<Saved>(`/api/timetables/${id}/solve/`, { method: "POST" }),
  remove: (id: number) => request<void>(`/api/timetables/${id}/`, { method: "DELETE" }),
};
