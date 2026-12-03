import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  AgentSession,
  agentStorageKey,
  visibleAgentState,
  type AgentTurn,
  type ActionState,
} from "./agent-session";
import type { ConfirmAction } from "../shared/contracts";
import { accountIdentity, api, subscribeIdentity } from "./client";
import { readAgentScope, type AgentScope } from "./agent-scope";
import { useLedger } from "./state";
import { pickAgentImage, agentImageForm } from "./agent-image";
import { shareReminder } from "./share-reminder";
export type { AgentTurn, ActionState } from "./agent-session";
export type AgentValue = {
  turns: AgentTurn[];
  busy: boolean;
  thinking: boolean;
  /** Account or saved history still loading and nothing to show yet. */
  loading: boolean;
  error: string | null;
  send(text: string, source?: "text" | "voice"): Promise<void>;
  sendImage(uri: string, text?: string): Promise<void>;
  pickImage(source: "camera" | "library"): Promise<string | null>;
  actionState(id: string): ActionState;
  edit(id: string, patch: Partial<ConfirmAction>): void;
  confirm(id: string): Promise<void>;
  cancel(id: string): Promise<void>;
  undo(id: string): Promise<void>;
  reset(): void;
  syncHistory(): Promise<void>;
  importLocalHistory(): Promise<void>;
};
const Context = createContext<{ session: AgentSession; ready: boolean } | null>(null);
function ScopedAgent({
  children,
  shop,
  userId,
  role,
  ready,
}: {
  children: ReactNode;
  shop: string;
  userId: string;
  role: string;
  ready: boolean;
}) {
  const { refresh } = useLedger();
  const [session] = useState(
    () =>
      new AgentSession({
        storage: AsyncStorage,
        key: agentStorageKey(shop, undefined, userId),
        legacyPrefix: `modebt:agent:${shop}`,
        // Same rule as the ledger's canWrite; role is fixed per instance (it is part of the provider key).
        canWrite: () => !!shop && role !== "viewer",
        ready: () => !!shop,
        refresh,
        getHistory: (options) =>
          api.getHistory({ ...options, scope: { shopId: shop, userId } }),
        appendHistory: (body) =>
          api.appendHistory({ ...body, scope: { shopId: shop, userId } }),
        agent: (req, signal) => api.agent(req, signal),
        agentImage: (form, signal, onEvent) =>
          api.agentImage(form, signal, onEvent),
        prepareImage: agentImageForm,
        pickImage: pickAgentImage,
        confirmAction: (id, body) => api.confirmAction(id, body),
        cancelAction: (id) => api.cancelAction(id),
        voidEntry: (id, body) => api.voidEntry(id, body),
        share: shareReminder,
      }),
  );
  useEffect(() => {
    if (shop) void session.load();
    const focus = () => {
      if (shop) void session.syncHistory();
    };
    const visible = () => {
      if (document.visibilityState === "visible") focus();
    };
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") focus();
    });
    if (typeof window !== "undefined") {
      window.addEventListener("focus", focus);
      window.addEventListener("online", focus);
      document.addEventListener("visibilitychange", visible);
    }
    return () => {
      listener.remove();
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", focus);
        window.removeEventListener("online", focus);
        document.removeEventListener("visibilitychange", visible);
      }
      session.dispose();
    };
  }, [session, shop]);
  return (
    <Context.Provider value={{ session, ready }}>{children}</Context.Provider>
  );
}
export function AgentProvider({ children }: { children: ReactNode }) {
  const { data } = useLedger();
  const accountId = useSyncExternalStore(
    subscribeIdentity,
    () => accountIdentity()?.id ?? "",
    () => "",
  );
  const [remembered, setRemembered] = useState<
    (AgentScope & { accountId: string }) | null
  >(null);
  useEffect(() => {
    if (data || !accountId) return;
    let alive = true;
    void readAgentScope(accountId).then((scope) => {
      if (alive && scope) setRemembered({ ...scope, accountId });
    });
    return () => {
      alive = false;
    };
  }, [accountId, data]);
  // Until the ledger loads, reopen the conversation this server-verified account last used on this device.
  const scope: AgentScope | null = data
    ? { shop: data.shop.id, userId: data.me.userId, role: data.me.role }
    : remembered && remembered.accountId === accountId
      ? remembered
      : null;
  const shop = scope?.shop ?? "";
  return (
    <ScopedAgent
      key={`${shop}:${scope?.userId ?? ""}:${scope?.role ?? ""}`}
      shop={shop}
      userId={scope?.userId ?? ""}
      role={scope?.role ?? ""}
      ready={!!scope}
    >
      {children}
    </ScopedAgent>
  );
}
export function useAgent(): AgentValue {
  const context = useContext(Context);
  if (!context) throw new Error("Thiếu AgentProvider.");
  const { session, ready } = context;
  const state = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  return {
    ...visibleAgentState(state, ready),
    error: state.error,
    send: session.send,
    sendImage: session.sendImage,
    pickImage: session.pickImage,
    actionState: session.actionState,
    edit: session.edit,
    confirm: session.confirm,
    cancel: session.cancel,
    undo: session.undo,
    reset: session.reset,
    syncHistory: session.syncHistory,
    importLocalHistory: session.importLocalHistory,
  };
}
