import {
  createContext,
  useContext,
  useState,
  useSyncExternalStore,
  useEffect,
  type ReactNode,
} from "react";
import { ChatSession } from "./chat";
import { api } from "./client";
import { useLedger } from "./state";
const Context = createContext<ChatSession | null>(null);
export function ChatProvider({ children }: { children: ReactNode }) {
  const { data, setBuy } = useLedger();
  const [session] = useState(
    () => new ChatSession((body, signal) => api.chat(body, signal)),
  );
  const scope = `${data?.shop.id ?? ""}:${data?.me.userId ?? ""}`;
  useEffect(() => {
    session.setScope(scope);
    setBuy(null);
  }, [scope, session, setBuy]);
  useEffect(() => () => session.cancel(), [session]);
  return <Context.Provider value={session}>{children}</Context.Provider>;
}
export function useChat() {
  const session = useContext(Context);
  if (!session) throw new Error("Thiếu phiên hỏi AI.");
  const state = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  return { state, session };
}
