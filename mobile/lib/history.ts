import type {
  AgentHistory,
  HistoryTurn,
  ProposedAction,
} from "../shared/contracts";
export function historyActions(turns: HistoryTurn[]): ProposedAction[] {
  return turns.flatMap((t) =>
    t.role === "assistant"
      ? [
          ...t.response.actions,
          ...t.response.cards.flatMap((c) =>
            c.type === "plan" ? c.plan.items : [],
          ),
        ]
      : [],
  );
}
export function mergeHistory(local: HistoryTurn[], remote: HistoryTurn[]) {
  const map = new Map(remote.map((t) => [t.id, t]));
  for (const t of local) if (!map.has(t.id)) map.set(t.id, t);
  return [...map.values()]
    .sort(
      (a, b) =>
        (Date.parse(a.createdAt ?? "") || 0) -
        (Date.parse(b.createdAt ?? "") || 0),
    )
    .slice(-100);
}
export function durableHistory(turns: HistoryTurn[]): HistoryTurn[] {
  return turns
    .filter(
      (t) =>
        t.role === "user" ||
        (!t.response.actions.some((a) => a.draft) &&
          !t.response.cards.some(
            (c) =>
              (c.type === "document" && c.doc.pending?.length) ||
              (c.type === "plan" && c.plan.items.some((a) => a.draft)),
          )),
    )
    .map((t) =>
      t.role === "user"
        ? {
            id: t.id,
            role: t.role,
            source: t.source,
            text: t.text,
            ...(t.createdAt ? { createdAt: t.createdAt } : {}),
          }
        : t,
    );
}
export function emptyHistory(): AgentHistory {
  return { turns: [], actions: {}, nextCursor: null };
}
