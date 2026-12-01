export type TodoMark = "done" | "later";
export type TodoMarks = Record<string, TodoMark>;
export const todoProgressKey = (shop: string, date: string) =>
  `modebt:todos:${shop}:${date}`;
export function parseTodoMarks(raw: string | null): TodoMarks {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter(
        ([id, v]) => id.length <= 200 && (v === "done" || v === "later"),
      ),
    ) as TodoMarks;
  } catch {
    return {};
  }
}
type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
};
export class TodoProgress {
  private state: { ready: boolean; marks: TodoMarks; error: string } = {
    ready: false,
    marks: {},
    error: "",
  };
  private listeners = new Set<() => void>();
  private generation = 0;
  private writes: Promise<unknown> = Promise.resolve();
  constructor(
    private storage: Storage,
    readonly key: string,
  ) {}
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getSnapshot = () => this.state;
  private publish(next: Partial<typeof this.state>) {
    this.state = { ...this.state, ...next };
    this.listeners.forEach((fn) => fn());
  }
  cancel() {
    this.generation++;
  }
  async load() {
    const generation = ++this.generation;
    try {
      const raw = await this.storage.getItem(this.key);
      if (generation === this.generation)
        this.publish({ ready: true, marks: parseTodoMarks(raw), error: "" });
    } catch {
      if (generation === this.generation)
        this.publish({ error: "Chưa đọc được tiến độ. Bạn thử lại nhé." });
    }
  }
  mark(id: string, value: TodoMark | null) {
    if (!this.state.ready) return false;
    const marks = { ...this.state.marks };
    if (value) marks[id] = value;
    else delete marks[id];
    this.publish({ marks });
    this.save();
    return true;
  }
  save() {
    const value = JSON.stringify(this.state.marks),
      generation = this.generation;
    this.writes = this.writes
      .catch(() => {})
      .then(() => this.storage.setItem(this.key, value))
      .then(() => {
        if (generation === this.generation) this.publish({ error: "" });
      })
      .catch(() => {
        if (generation === this.generation)
          this.publish({
            error: "Chưa lưu được tiến độ trên máy. Bạn thử lưu lại nhé.",
          });
      });
    return this.writes;
  }
}
export function todoLink(
  href: string,
): "/customers" | "/suppliers" | "/drawer" | "/incoming" | "/reports" | null {
  const routes = {
    "/so#ov-list-title": "/customers",
    "/reports#dong-tien": "/drawer",
    "/so#incoming": "/incoming",
    "/customers": "/customers",
    "/suppliers": "/suppliers",
    "/cashflow": "/drawer",
    "/reports": "/reports",
  } as const;
  return Object.hasOwn(routes, href)
    ? routes[href as keyof typeof routes]
    : null;
}
