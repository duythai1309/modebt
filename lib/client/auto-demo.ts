import { api } from "./api";
import { ledgerChanged } from "./useLedgerLoad";

const pending = new Map<string, Promise<void>>();
const checked = new Set<string>();

export function ensureDevDemo(userId: string): Promise<void> {
  if (process.env.NODE_ENV === "production") return Promise.resolve();
  const running = pending.get(userId);
  if (running) return running;
  const task = (async () => {
    const shop = await api.getShop();
    if (checked.has(shop.id)) return;
    const key = "modebt-dev-demo:" + shop.id;
    const seedIfEmpty = async () => {
      let completed = false;
      try {
        completed = localStorage.getItem(key) === "done";
      } catch {}
      if (completed) {
        ledgerChanged();
        return;
      }
      const [customers, suppliers] = await Promise.all([
        api.listCustomers({ role: "customer" }),
        api.listCustomers({ role: "supplier" }),
      ]);
      if (customers.length || suppliers.length) return;
      try {
        await api.seedDemo();
      } catch (error) {
        if (
          !error ||
          typeof error !== "object" ||
          !("status" in error) ||
          error.status !== 409
        )
          throw error;
      }
      try {
        localStorage.setItem(key, "done");
      } catch {}
      ledgerChanged();
    };
    // Web Locks serialize tabs on localhost. The server's duplicate-insert 409
    // remains the safety net for browsers without Web Locks.
    if (navigator.locks) await navigator.locks.request(key, seedIfEmpty);
    else await seedIfEmpty();
    checked.add(shop.id);
  })().finally(() => pending.delete(userId));
  pending.set(userId, task);
  return task;
}
