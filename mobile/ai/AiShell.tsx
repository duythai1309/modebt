import { useLedger } from "../lib/state";
import { AccountAccess } from "./AccountAccess";
// Modebt AI entry: the conversation-first interface lives in AiApp.
import { AiApp } from "./AiApp";
export default function AiShell() {
  const { error, data } = useLedger();
  return error && !data ? <AccountAccess required /> : <AiApp />;
}
