import { useAgent } from "../lib/agent-state";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Check, ClipboardList } from "lucide-react-native";
import type { AgentPlan, PlanResult } from "../shared/contracts";
import { T } from "../components/ui";
import { api } from "../lib/client";
import { useLedger } from "../lib/state";
import { A, vnd, shortDate } from "./theme";
const names: Record<AgentPlan["skill"], string> = {
  collect_priority: "Ưu tiên thu",
  supplier_payment_plan: "Kế hoạch trả NCC",
  end_of_day_close: "Chốt sổ",
  reconcile_party: "Đối chiếu",
  business_advice: "Tư vấn kinh doanh",
  ledger_cleanup: "Dọn sổ",
  custom: "Kế hoạch",
};
export function PlanCard({ plan }: { plan: AgentPlan }) {
  const { canWrite, refresh } = useLedger();
  const agent = useAgent();
  const truth = plan.items.map((a) => ({
    id: a.id,
    ...agent.actionState(a.id),
  }));
  const [checked, setChecked] = useState(
    () => new Set(plan.items.filter((a) => a.checked).map((a) => a.id)),
  );
  const [localResult, setResult] = useState<PlanResult | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [skipped, setSkipped] = useState(false),
    [localUndone, setUndone] = useState(false);
  const known = truth.flatMap((s) => (s.result ? [s.result] : []));
  const results = [
    ...known,
    ...(localResult?.results ?? []).filter(
      (r) => !known.some((k) => k.actionId === r.actionId),
    ),
  ];
  const result =
    localResult || known.length
      ? {
          results,
          failed: localResult?.failed ?? [],
          undo: {
            entryIds: [
              ...new Set(
                results.flatMap((r) => (r.undo ? [r.undo.entryId] : [])),
              ),
            ],
          },
        }
      : null;
  const undone =
    localUndone ||
    (known.length > 0 &&
      truth.filter((s) => s.result).every((s) => s.status === "cancelled"));
  const flight = useRef(false);
  const selected = plan.items.filter(
    (a) =>
      !["cancelled", "expired", "unavailable"].includes(
        agent.actionState(a.id).status,
      ) &&
      checked.has(a.id) &&
      !undone &&
      !result?.results.some((r) => r.actionId === a.id),
  );
  const total = selected.reduce(
    (n, a) => n + (a.entry?.amount ?? a.promise?.amount ?? 0),
    0,
  );
  const [expired, setExpired] = useState(
    () => Date.parse(plan.expiresAt) <= Date.now(),
  );
  useEffect(() => {
    const update = () => setExpired(Date.parse(plan.expiresAt) <= Date.now());
    const current = setTimeout(update, 0);
    const deadline = setTimeout(
      update,
      Math.max(0, Date.parse(plan.expiresAt) - Date.now()) + 1,
    );
    return () => {
      clearTimeout(current);
      clearTimeout(deadline);
    };
  }, [plan.expiresAt]);
  async function run(work: () => Promise<void>) {
    if (flight.current || !canWrite || agent.busy) return;
    flight.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
      await refresh();
      await agent.syncHistory();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Chưa xử lý được, bạn thử lại nhé.",
      );
    } finally {
      flight.current = false;
      setBusy(false);
    }
  }
  return (
    <View
      testID="plan-card"
      style={{
        backgroundColor: A.surface,
        borderColor: A.line,
        borderWidth: 1,
        borderRadius: 20,
        padding: 16,
        gap: 12,
      }}
    >
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <ClipboardList size={20} color={A.brand} />
        <T weight="bold" style={{ fontSize: 17, flex: 1 }}>
          {plan.title}
        </T>
      </View>
      <T style={{ fontSize: 13, color: A.muted }}>
        Kỹ năng: {names[plan.skill]}
      </T>
      <T style={{ color: A.muted, fontSize: 13 }}>
        Chỉ các mục được tích mới được xác nhận. Bạn có thể bỏ mục chưa muốn
        làm.
      </T>
      {plan.items.map((a) => {
        const done = result?.results.find((r) => r.actionId === a.id),
          failed = result?.failed.find((r) => r.itemId === a.id);
        return (
          <View key={a.id} style={{ gap: 4 }}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={a.title}
              accessibilityState={{
                checked: checked.has(a.id),
                disabled:
                  !!done ||
                  busy ||
                  agent.busy ||
                  skipped ||
                  undone ||
                  !canWrite ||
                  expired ||
                  ["cancelled", "expired", "unavailable"].includes(
                    agent.actionState(a.id).status,
                  ),
              }}
              disabled={
                !!done ||
                busy ||
                agent.busy ||
                skipped ||
                undone ||
                !canWrite ||
                expired ||
                ["cancelled", "expired", "unavailable"].includes(
                  agent.actionState(a.id).status,
                )
              }
              onPress={() =>
                setChecked((prev) => {
                  const n = new Set(prev);
                  if (n.has(a.id)) n.delete(a.id);
                  else n.add(a.id);
                  return n;
                })
              }
              style={{
                minHeight: 48,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingVertical: 8,
              }}
            >
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderColor: A.brand,
                  backgroundColor: checked.has(a.id) ? A.brand : A.surface,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {checked.has(a.id) ? <Check size={18} color="white" /> : null}
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <T
                  weight="medium"
                  style={{
                    fontSize: 15,
                    color: a.entry?.role === "supplier" ? A.out : A.in,
                  }}
                >
                  {a.title}
                </T>
                {a.lines.map((line, i) => (
                  <T key={`line-${i}`} style={{ fontSize: 12, color: A.muted }}>
                    {line.label}:{" "}
                    {/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(line.value)
                      ? shortDate(line.value)
                      : line.value}
                  </T>
                ))}
                {a.note ? (
                  <T style={{ fontSize: 12, color: A.muted }}>{a.note}</T>
                ) : null}
                {a.warnings.map((w, i) => (
                  <T key={i} style={{ fontSize: 12, color: A.danger }}>
                    {w}
                  </T>
                ))}
              </View>
            </Pressable>
            {done ? (
              <T
                accessibilityLiveRegion="polite"
                style={{ fontSize: 14, color: A.in }}
              >
                {undone && done.undo ? "Đã hoàn tác khoản ghi" : done.summary}
              </T>
            ) : null}
            {failed ? (
              <T
                accessibilityRole="alert"
                style={{ fontSize: 14, color: A.danger }}
              >
                {failed.error}
              </T>
            ) : null}
          </View>
        );
      })}
      {plan.totals &&
      (plan.totals.available > 0 || plan.totals.shortfall > 0) ? (
        <T style={{ fontSize: 14, color: A.muted }}>
          {[
            plan.totals.available > 0
              ? `Có thể dùng ${vnd(plan.totals.available)}`
              : "",
            plan.totals.shortfall > 0
              ? `Còn thiếu ${vnd(plan.totals.shortfall)} để trả hết`
              : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </T>
      ) : null}
      {!result?.results.length ? (
        <T style={{ fontSize: 13, color: A.muted }}>
          Chưa có thay đổi nào được ghi vào sổ.
        </T>
      ) : null}
      {skipped ? (
        <T>Đã bỏ qua kế hoạch.</T>
      ) : (
        <>
          <T weight="bold" style={{ fontSize: 17 }}>
            {selected.length
              ? total > 0
                ? `Tổng đang chọn: ${vnd(total)}`
                : `Đã chọn ${selected.length} mục`
              : result?.results.length
                ? `Đã xác nhận ${result.results.length} mục`
                : "Chưa chọn mục nào"}
          </T>
          {selected.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Xác nhận ${selected.length} mục`}
              disabled={busy || agent.busy || !canWrite || expired}
              onPress={() =>
                void run(async () => {
                  const next = await api.confirmPlan(plan.id, {
                    itemIds: selected.map((a) => a.id),
                  });
                  setResult((prev) => ({
                    ...next,
                    results: [
                      ...(prev?.results ?? []),
                      ...next.results.filter(
                        (r) =>
                          !prev?.results.some((p) => p.actionId === r.actionId),
                      ),
                    ],
                  }));
                })
              }
              style={{
                minHeight: 48,
                borderRadius: 24,
                backgroundColor:
                  busy || !canWrite || expired ? A.line : A.brand,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 12,
              }}
            >
              <T weight="bold" style={{ color: "white", fontSize: 16 }}>
                {busy ? "Đang xác nhận…" : `Xác nhận ${selected.length} mục`}
              </T>
            </Pressable>
          ) : null}
          {!result?.results.length ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Bỏ qua kế hoạch"
              disabled={busy || !canWrite}
              onPress={() =>
                void run(async () => {
                  for (const a of plan.items) await api.cancelAction(a.id);
                  setSkipped(true);
                })
              }
              style={{
                minHeight: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <T style={{ color: A.muted }}>Bỏ qua</T>
            </Pressable>
          ) : null}
        </>
      )}
      {result?.undo.entryIds.length && !undone ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hoàn tác cả lô"
          disabled={busy || !canWrite}
          onPress={() =>
            void run(async () => {
              const r = await api.undoPlan(plan.id);
              if (r.failed.length)
                throw new Error(
                  "Một số khoản chưa hoàn tác được, bạn thử lại nhé.",
                );
              setUndone(true);
            })
          }
          style={{
            minHeight: 48,
            borderRadius: 24,
            borderWidth: 1,
            borderColor: A.brand,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <T weight="bold" style={{ color: A.brand }}>
            Hoàn tác cả lô
          </T>
        </Pressable>
      ) : null}
      {result?.results.some((r) => !r.undo) ? (
        <T style={{ fontSize: 12, color: A.muted }}>
          Hoàn tác lô chỉ áp dụng khoản ghi được tạo. Lời hẹn, tiền mặt và các
          thay đổi khác cần kiểm tra riêng.
        </T>
      ) : null}
      {undone ? (
        <T accessibilityLiveRegion="polite">Đã hoàn tác cả lô.</T>
      ) : null}
      {expired ? (
        <T style={{ color: A.danger }}>
          Kế hoạch đã hết hạn. Bạn yêu cầu lập lại nhé.
        </T>
      ) : null}
      {!canWrite ? <T>Bạn chỉ có quyền xem sổ.</T> : null}
      {error ? (
        <T accessibilityRole="alert" style={{ color: A.danger }}>
          {error}
        </T>
      ) : null}
    </View>
  );
}
