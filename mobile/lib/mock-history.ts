import type { AgentHistory, HistoryTurn, ConfirmResult } from "../shared/contracts";
import { mergeHistory } from "./history";
export function mockHistory(scope: () => Promise<string>) {
  let rows: HistoryTurn[] = [];
  const key = async () => `modebt:mock-history:${await scope()}`;
  const remote = () =>
    typeof window !== "undefined" &&
    ["localhost", "127.0.0.1"].includes(window.location.hostname) &&
    window.localStorage.getItem("modebt:mock-history-test-scope");
  return {
    async recordAction(id: string, result: ConfirmResult) {
      if (!remote()) return;
      const response = await fetch(`/__mock/ai-actions/${encodeURIComponent(id)}?scope=${encodeURIComponent(remote() + ":" + await scope())}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(result),
      });
      if (!response.ok) throw new Error("Mock action unavailable");
    },
    async getHistory(): Promise<AgentHistory> {
      const shared = remote();
      if (shared) {
        const response = await fetch(
          `/__mock/ai-history?scope=${encodeURIComponent(shared + ":" + (await scope()))}`,
        );
        if (!response.ok) throw new Error("Mock history unavailable");
        return response.json();
      }
      if (typeof window !== "undefined") {
        try {
          rows = JSON.parse(window.localStorage.getItem(await key()) ?? "[]");
        } catch {
          rows = [];
        }
      }
      return { turns: rows.slice(-50), actions: {}, nextCursor: null };
    },
    async appendHistory(body: {
      turns: HistoryTurn[];
      scope?: { shopId: string; userId: string };
    }) {
      const shared = remote();
      if (shared) {
        const response = await fetch(
          `/__mock/ai-history?scope=${encodeURIComponent(shared + ":" + (await scope()))}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          },
        );
        if (!response.ok) throw new Error("Mock history unavailable");
        return response.json() as Promise<{ ok: true; turns?: HistoryTurn[] }>;
      }
      rows = mergeHistory(rows, body.turns);
      if (typeof window !== "undefined")
        window.localStorage.setItem(await key(), JSON.stringify(rows));
      return { ok: true as const };
    },
  };
}
