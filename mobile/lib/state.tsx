import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";
import type {
  Shop,
  CustomerSummary,
  Reports,
  Entry,
  EntryKind,
  Item,
  ParseEntryResponse,
} from "../shared/contracts";
import { api, MOCK } from "./client";
import { ensureSession, supabase } from "./session";
import { addDays, today } from "./format";
export type Draft = {
  kind: EntryKind;
  customerId: string;
  customerName: string;
  amountText: string;
  note: string;
  dueDate: string;
  source: "manual" | "voice";
  transcript: string;
  items: Item[];
  confidence: number;
  warnings: string[];
};
export const emptyDraft = (): Draft => ({
  kind: "credit",
  customerId: "",
  customerName: "",
  amountText: "",
  note: "",
  dueDate: addDays(15),
  source: "manual",
  transcript: "",
  items: [],
  confidence: 1,
  warnings: [],
});
type Data = {
  shop: Shop;
  customers: CustomerSummary[];
  suppliers: CustomerSummary[];
  reports: Reports;
  todayPromises: { customer: CustomerSummary; amount: number }[];
};
type State = {
  data: Data | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  draft: Draft;
  setDraft: React.Dispatch<React.SetStateAction<Draft>>;
  acceptParsed: (text: string, result: ParseEntryResponse) => void;
  notify: (text: string, entry?: Entry) => void;
};
const Context = createContext<State | null>(null);
export function LedgerProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [toast, setToast] = useState<{ text: string; entry?: Entry } | null>(
    null,
  );
  const [undoing, setUndoing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refresh = useCallback(async () => {
    setError("");
    try {
      if (!MOCK) await ensureSession();
      const [shop, customers, suppliers, reports] = await Promise.all([
        api.getShop(),
        api.listCustomers({ role: "customer", sort: "risk" }),
        api.listCustomers({ role: "supplier", sort: "due" }),
        api.getReports(),
      ]);
      const details = await Promise.all(
        customers
          .filter((c) => c.balance > 0)
          .map((c) => api.getCustomer(c.id)),
      );
      const todayPromises = details.flatMap((d) =>
        d.promises
          .filter((p) => p.status === "open" && p.dueDate <= today())
          .map((p) => ({ customer: d.customer, amount: p.amount })),
      );
      setData({ shop, customers, suppliers, reports, todayPromises });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa tải được sổ.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    if (MOCK) return;
    let auth;
    try {
      auth = supabase().auth;
    } catch {
      return;
    }
    auth.startAutoRefresh();
    const listener = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        auth.startAutoRefresh();
        void refresh();
      } else auth.stopAutoRefresh();
    });
    return () => {
      listener.remove();
      auth.stopAutoRefresh();
    };
  }, [refresh]);
  const notify = useCallback((text: string, entry?: Entry) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ text, entry });
    timer.current = setTimeout(() => setToast(null), 6000);
  }, []);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  function acceptParsed(text: string, result: ParseEntryResponse) {
    const p = result.parsed;
    const supplier = p.kind === "purchase" || p.kind === "payout";
    const pool = supplier ? data?.suppliers : data?.customers;
    const found =
      pool?.find((c) => c.id === result.candidates[0]?.id) ||
      pool?.find(
        (c) =>
          c.name.toLocaleLowerCase("vi") ===
          p.customerName?.toLocaleLowerCase("vi"),
      );
    setDraft({
      ...emptyDraft(),
      kind: p.kind,
      customerId: found?.id ?? "",
      customerName: found?.name ?? p.customerName ?? "",
      amountText: p.amount ? String(p.amount) : "",
      dueDate: p.dueDate ?? addDays(15),
      source: "voice",
      transcript: text,
      items: p.items,
      confidence: p.confidence,
      warnings: result.warnings,
    });
  }
  async function undo() {
    if (!toast?.entry || undoing) return;
    setUndoing(true);
    if (timer.current) clearTimeout(timer.current);
    try {
      await api.voidEntry(toast.entry.id, { reason: "Hoàn tác" });
      await refresh();
      notify("Đã hoàn tác khoản ghi.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Chưa hoàn tác được.");
    } finally {
      setUndoing(false);
    }
  }
  return (
    <Context.Provider
      value={{
        data,
        loading,
        error,
        refresh,
        draft,
        setDraft,
        acceptParsed,
        notify,
      }}
    >
      {children}
      {toast && (
        <Toast
          text={toast.text}
          undo={toast.entry ? () => void undo() : undefined}
          busy={undoing}
          close={() => setToast(null)}
        />
      )}
    </Context.Provider>
  );
}
import { Toast } from "../components/Toast";
export function useLedger() {
  const c = useContext(Context);
  if (!c) throw new Error("Thiếu LedgerProvider");
  return c;
}
