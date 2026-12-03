import { Toast } from "../components/Toast";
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
  ParseEntryResponse,
  Member,
  ScanResponse,
  AskBuyResponse,
} from "../shared/contracts";
import {
  api,
  apiToken,
  MOCK,
  accountIdentity,
  subscribeIdentity,
} from "./client";
import { supabase } from "./session";
import { rememberAgentScope } from "./agent-scope";
import { today } from "./format";
import { draftFromParsed, emptyDraft, type Draft, roleForKind } from "./draft";
export { emptyDraft, type Draft } from "./draft";
type Data = {
  shop: Shop;
  me: Member;
  customers: CustomerSummary[];
  suppliers: CustomerSummary[];
  reports: Reports;
  todayPromises: { customer: CustomerSummary; amount: number }[];
};
type State = {
  data: Data | null;
  canWrite: boolean;
  scan: ScanResponse | null;
  setScan: React.Dispatch<React.SetStateAction<ScanResponse | null>>;
  buyQuestion: string;
  setBuyQuestion: React.Dispatch<React.SetStateAction<string>>;
  buy: AskBuyResponse | null;
  setBuy: React.Dispatch<React.SetStateAction<AskBuyResponse | null>>;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  draft: Draft;
  setDraft: React.Dispatch<React.SetStateAction<Draft>>;
  acceptParsed: (text: string, result: ParseEntryResponse) => Promise<void>;
  notify: (text: string, entry?: Entry) => void;
};
const Context = createContext<State | null>(null);
export function LedgerProvider({ children }: { children: ReactNode }) {
  const [scan, setScan] = useState<ScanResponse | null>(null);
  const [buyQuestion, setBuyQuestion] = useState(
    "Nhập thêm 8 triệu bánh kẹo Tết được không?",
  );
  const [buy, setBuy] = useState<AskBuyResponse | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [toast, setToast] = useState<{ text: string; entry?: Entry } | null>(
    null,
  );
  const [undoing, setUndoing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revision = useRef(0);
  const refresh = useCallback(async () => {
    const current = ++revision.current;
    setError("");
    try {
      if (!MOCK) await apiToken(true);
      const userId = accountIdentity()?.id;
      const [shop, customers, suppliers, reports, membership] =
        await Promise.all([
          api.getShop(),
          api.listCustomers({ role: "customer", sort: "risk" }),
          api.listCustomers({ role: "supplier", sort: "due" }),
          api.getReports(),
          api.getMembers(),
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
      if (
        current !== revision.current ||
        (!MOCK && userId !== accountIdentity()?.id)
      )
        return;
      setData({
        shop,
        customers,
        suppliers,
        reports,
        todayPromises,
        me: membership.me,
      });
      if (userId)
        void rememberAgentScope(userId, {
          shop: shop.id,
          userId: membership.me.userId,
          role: membership.me.role,
        });
    } catch (e) {
      if (current !== revision.current) return;
      setError(e instanceof Error ? e.message : "Chưa tải được sổ.");
    } finally {
      if (current === revision.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    // Load the ledger once on mount; refresh() sets loading/error state by design.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    if (MOCK) return;
    let auth: ReturnType<typeof supabase>["auth"] | undefined;
    try {
      auth = supabase().auth;
    } catch {
      /* Same-origin cookie sessions do not need mobile Supabase config. */
    }
    auth?.startAutoRefresh();
    let alive = true;
    const changed = () => {
      if (alive) {
        setData(null);
        setDraft(emptyDraft);
        void refresh();
      }
    };
    const unsubscribe = subscribeIdentity(changed);
    const authListener = auth?.onAuthStateChange(() => {
      setTimeout(() => {
        if (alive) void refresh();
      }, 0);
    });
    const focus = () => {
      auth?.startAutoRefresh();
      void refresh();
    };
    const listener = AppState.addEventListener("change", (s) => {
      if (s === "active") focus();
      else auth?.stopAutoRefresh();
    });
    if (typeof window !== "undefined") window.addEventListener("focus", focus);
    return () => {
      alive = false;
      unsubscribe();
      listener.remove();
      authListener?.data.subscription.unsubscribe();
      if (typeof window !== "undefined")
        window.removeEventListener("focus", focus);
      auth?.stopAutoRefresh();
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
  async function acceptParsed(text: string, result: ParseEntryResponse) {
    const role = roleForKind(result.parsed.kind);
    const parties = await api.listCustomers({ role });
    setData((current) =>
      current
        ? {
            ...current,
            [role === "supplier" ? "suppliers" : "customers"]: parties,
          }
        : current,
    );
    setDraft(draftFromParsed(text, result, parties));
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
        canWrite: data?.me.role !== "viewer",
        scan,
        setScan,
        buy,
        buyQuestion,
        setBuyQuestion,
        setBuy,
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
export function useLedger() {
  const c = useContext(Context);
  if (!c) throw new Error("Thiếu LedgerProvider");
  return c;
}
