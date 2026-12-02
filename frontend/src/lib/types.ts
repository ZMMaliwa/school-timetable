export interface Teacher {
  id: string;
  name: string;
  unavailable?: [number, number][];
  max_per_day?: number | null;
}

export interface Room {
  id: string;
  name: string;
  type: string;
  capacity: number;
}

export interface SchoolClass {
  id: string;
  name: string;
  size: number;
}

export interface Lesson {
  id: string;
  class: string;
  subject: string;
  teacher: string;
  per_week: number;
  room_type: string;
  max_per_day: number;
}

export interface Spec {
  days: string[];
  periods: number;
  teachers: Teacher[];
  rooms: Room[];
  classes: SchoolClass[];
  lessons: Lesson[];
  options?: { spread_subjects?: boolean; avoid_last_period?: boolean; compact_teachers?: boolean; time_limit?: number };
}

export interface Entry {
  day: number;
  period: number;
  lesson: string;
  class: string;
  subject: string;
  teacher: string;
  room: string;
}

export interface SolveResult {
  status: "optimal" | "feasible" | "infeasible" | "invalid" | "timeout";
  entries: Entry[];
  problems: string[];
  issues?: string[];
  stats: { variables?: number; seconds?: number; penalty?: number };
}

export interface SavedSummary {
  id: number;
  name: string;
  status: string;
  updated_at: string;
}

export interface Saved extends SavedSummary {
  spec: Spec;
  result: SolveResult | null;
}

export function emptySpec(): Spec {
  return {
    days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
    periods: 7,
    teachers: [],
    rooms: [{ id: "r1", name: "Room 1", type: "classroom", capacity: 40 }],
    classes: [],
    lessons: [],
    options: { spread_subjects: true, avoid_last_period: true, compact_teachers: true, time_limit: 15 },
  };
}

/** Short unique id with a readable prefix, e.g. "t-4f2a". */
export function newId(prefix: string, taken: string[]): string {
  let id = "";
  do id = `${prefix}-${Math.random().toString(36).slice(2, 6)}`;
  while (taken.includes(id));
  return id;
}
