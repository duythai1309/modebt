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
import { api } from "./client";
import { useLedger } from "./state";
import { pickAgentImage, agentImageForm } from "./agent-image";
import { shareReminder } from "./share-reminder";
export type { AgentTurn, ActionState } from "./agent-session";
export type AgentValue = {
  turns: AgentTurn[];
  busy: boolean;
  thinking: boolean;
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
const Context = createContext<AgentSession | null>(null);
function ScopedAgent({
  children,
  shop,
  userId,
}: {
  children: ReactNode;
  shop: string;
  userId: string;
}) {
  const ledger = useLedger();
  const { canWrite, refresh } = ledger;
  const [session] = useState(
    () =>
      new AgentSession({
        storage: AsyncStorage,
        key: agentStorageKey(shop, undefined, userId),
        legacyPrefix: `modebt:agent:${shop}`,
        canWrite: () => !!shop && canWrite,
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
  return <Context.Provider value={session}>{children}</Context.Provider>;
}
export function AgentProvider({ children }: { children: ReactNode }) {
  const { data } = useLedger();
  const shop = data?.shop.id ?? "";
  return (
    <ScopedAgent
      key={`${shop}:${data?.me.userId ?? ""}:${data?.me.role ?? ""}`}
      shop={shop}
      userId={data?.me.userId ?? ""}
    >
      {children}
    </ScopedAgent>
  );
}
export function useAgent(): AgentValue {
  const session = useContext(Context);
  if (!session) throw new Error("Thiếu AgentProvider.");
  const { data } = useLedger();
  const state = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  return {
    ...visibleAgentState(state, !!data),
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
