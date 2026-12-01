import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AppState, Pressable, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import {
  Bell,
  CalendarCheck,
  Check,
  ClipboardCheck,
  Clock3,
  Coins,
  ListChecks,
  Mic,
  Sparkles,
  Truck,
  Wallet,
} from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Btn, Card, C, ErrorNote, T } from "./ui";
import { ResourceState, useResource } from "./r3";
import { useLedger, emptyDraft } from "../lib/state";
import { api } from "../lib/client";
import { today } from "../lib/format";
import { TodoProgress, todoProgressKey, todoLink } from "../lib/todo-progress";
import type { TodoItem } from "../shared/contracts";
const icons = {
  collect: Coins,
  remind: Bell,
  promise: CalendarCheck,
  pay: Truck,
  cash: Wallet,
  reconcile: ClipboardCheck,
  review: ListChecks,
};
const actionLabels = {
  remind: "Nhắc khách",
  payment: "Nhận tiền",
  promise: "Ghi lời hẹn",
  payout: "Đã trả",
};
function DailyTodos({ shopId, date }: { shopId: string; date: string }) {
  const { data, canWrite, setDraft } = useLedger();
  const load = useResource(
    useCallback(() => api.getTodos(), []),
    data,
  );
  const [progress] = useState(
    () => new TodoProgress(AsyncStorage, todoProgressKey(shopId, date)),
  );
  const state = useSyncExternalStore(
    progress.subscribe,
    progress.getSnapshot,
    progress.getSnapshot,
  );
  const [history, setHistory] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [actionError, setActionError] = useState("");
  useEffect(() => {
    void progress.load();
    return () => progress.cancel();
  }, [progress]);
  const tasks = load.value?.items.slice(0, 5) ?? [];
  const active = tasks.filter((t) => !state.marks[t.id]);
  const done = tasks.filter((t) => state.marks[t.id] === "done").length;
  function perform(item: TodoItem) {
    setActionError("");
    const a = item.action;
    if (a.type === "link") {
      const path = todoLink(a.href);
      if (path) router.push(path);
      else
        setActionError(
          "Chưa mở được mục này trên ứng dụng. Bạn xem trong sổ nhé.",
        );
      return;
    }
    if (!canWrite) return;
    const id = a.type === "payout" ? a.supplierId : a.customerId;
    const party = (
      a.type === "payout" ? data?.suppliers : data?.customers
    )?.find((p) => p.id === id);
    if (!party || party.balance <= 0) {
      setActionError("Số dư đã thay đổi. Bạn cập nhật lại danh sách nhé.");
      load.reload();
      return;
    }
    if (a.type === "remind")
      router.push({ pathname: "/remind", params: { id } });
    else if (a.type === "promise")
      router.push({ pathname: "/promise", params: { id } });
    else {
      setDraft({
        ...emptyDraft(),
        customerId: id,
        customerName: party.name,
        kind: a.type === "payment" ? "payment" : "payout",
        dueDate: "",
        amountText: String(
          Math.min(item.amount ?? party.balance, party.balance),
        ),
      });
      router.push("/manual");
    }
  }
  const shown = expanded ? active : active.slice(0, 3);
  return (
    <View testID="todo-panel" style={{ gap: 10 }}>
      <LinearGradient
        colors={["#5A0A3B", "#A50064"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: 22, padding: 16, gap: 10 }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Sparkles size={18} color="#FFD6EB" />
          <T
            weight="bold"
            style={{ color: "#FFD6EB", fontSize: 13, letterSpacing: 0.6 }}
          >
            {load.value?.usedAi ? "AI GỢI Ý HÔM NAY" : "GỢI Ý HÔM NAY"}
          </T>
          {load.value && (
            <T
              weight="bold"
              testID="todo-progress"
              style={{ marginLeft: "auto", color: "white", fontSize: 13 }}
            >
              {done}/{tasks.length} đã xong
            </T>
          )}
        </View>
        <T
          weight="bold"
          style={{ color: "white", fontSize: 20, lineHeight: 27 }}
        >
          Việc nên làm hôm nay
        </T>
        {load.value && !load.error && (
          <T style={{ color: "#FBE5F0", fontSize: 15, lineHeight: 22 }}>
            {load.value.summary}
          </T>
        )}
        {tasks.length > 0 && (
          <View
            style={{
              height: 6,
              borderRadius: 3,
              backgroundColor: "rgba(255,255,255,0.22)",
            }}
          >
            <View
              style={{
                height: 6,
                borderRadius: 3,
                backgroundColor: "#7EE2A8",
                width: `${(done / tasks.length) * 100}%`,
              }}
            />
          </View>
        )}
        <View style={{ flexDirection: "row", gap: 8 }}>
          {canWrite && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Bắt đầu nói"
              onPress={() => router.push("/listening")}
              style={({ pressed }) => [
                quick,
                { backgroundColor: "white" },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Mic size={18} color={C.brand} />
              <T weight="bold" style={{ color: C.brand, fontSize: 15 }}>
                Bắt đầu nói
              </T>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hỏi AI →"
            onPress={() => router.push("/ask")}
            style={({ pressed }) => [
              quick,
              {
                backgroundColor: "rgba(255,255,255,0.16)",
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.4)",
              },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Sparkles size={18} color="white" />
            <T weight="bold" style={{ color: "white", fontSize: 15 }}>
              Hỏi AI →
            </T>
          </Pressable>
        </View>
      </LinearGradient>
      <ResourceState
        pending={load.pending}
        error={load.error}
        retry={load.reload}
      />
      <ErrorNote text={state.error || actionError} />
      {state.error && (
        <Btn
          tone="outline"
          onPress={() => {
            if (state.ready) void progress.save();
            else void progress.load();
          }}
        >
          Thử lưu/đọc lại
        </Btn>
      )}
      {load.value && !load.error && !state.ready && !state.error && (
        <T style={{ color: C.muted }}>Đang đọc tiến độ trên máy…</T>
      )}
      {load.value && !load.error && state.ready && active.length === 0 && (
        <Card
          style={{
            padding: 14,
            flexDirection: "row",
            gap: 10,
            alignItems: "center",
          }}
        >
          <Check size={20} color="#15803D" />
          <T style={{ flex: 1 }}>Hôm nay sổ gọn, không có việc gấp</T>
        </Card>
      )}
      {load.value &&
        !load.error &&
        state.ready &&
        shown.map((item) => {
          const Icon = icons[item.kind];
          const high = item.priority === "high";
          return (
            <View
              key={item.id}
              testID={`todo-${item.id}`}
              style={{
                backgroundColor: "white",
                borderRadius: 18,
                borderWidth: 1,
                borderColor: C.line,
                borderLeftWidth: 4,
                borderLeftColor: high
                  ? "#B42318"
                  : item.priority === "medium"
                    ? "#B45309"
                    : C.line,
                paddingVertical: 10,
                paddingRight: 12,
                paddingLeft: 4,
                flexDirection: "row",
                gap: 4,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Xong"
                accessibilityHint={item.title}
                onPress={() => progress.mark(item.id, "done")}
                style={{
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 8,
                    borderWidth: 2,
                    borderColor: "#C9B8C2",
                  }}
                />
              </Pressable>
              <View style={{ flex: 1, gap: 4, paddingTop: 2 }}>
                <View
                  style={{
                    flexDirection: "row",
                    gap: 6,
                    alignItems: "flex-start",
                  }}
                >
                  <Icon
                    size={18}
                    color={high ? "#B42318" : C.brand}
                    style={{ marginTop: 3 }}
                  />
                  <T
                    weight="bold"
                    style={{ flex: 1, fontSize: 16, lineHeight: 23 }}
                  >
                    {item.title}
                  </T>
                </View>
                <T style={{ fontSize: 14, lineHeight: 20, color: C.muted }}>
                  {item.reason}
                </T>
                {item.impact && (
                  <T weight="semi" style={{ fontSize: 13, color: "#15803D" }}>
                    {item.impact}
                  </T>
                )}
                <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
                  <Pressable
                    testID={`todo-action-${item.id}`}
                    accessibilityRole="button"
                    disabled={
                      load.pending || (item.action.type !== "link" && !canWrite)
                    }
                    onPress={() => perform(item)}
                    style={({ pressed }) => [
                      {
                        flex: 1,
                        minHeight: 44,
                        borderRadius: 14,
                        alignItems: "center",
                        justifyContent: "center",
                        paddingHorizontal: 12,
                        backgroundColor: high ? C.brand : "white",
                        borderWidth: high ? 0 : 1,
                        borderColor: C.line,
                      },
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <T
                      weight="bold"
                      style={{ color: high ? "white" : C.brand, fontSize: 15 }}
                    >
                      {item.action.type === "link"
                        ? item.kind === "cash"
                          ? "Xem tiền đang có"
                          : item.kind === "reconcile"
                            ? "Đối chiếu tiền về"
                            : "Xem danh sách"
                        : actionLabels[item.action.type]}
                    </T>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Để sau"
                    accessibilityHint={item.title}
                    onPress={() => progress.mark(item.id, "later")}
                    style={({ pressed }) => [
                      {
                        width: 48,
                        minHeight: 44,
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: C.line,
                        alignItems: "center",
                        justifyContent: "center",
                      },
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <Clock3 size={18} color={C.muted} />
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}
      {state.ready && active.length > 3 && (
        <Btn tone="link" onPress={() => setExpanded((v) => !v)}>
          {expanded ? "Thu gọn" : `Xem thêm ${active.length - 3} việc`}
        </Btn>
      )}
      {tasks.some((t) => state.marks[t.id]) && (
        <>
          <Btn tone="link" onPress={() => setHistory((v) => !v)}>
            {history ? "Ẩn việc đã xử lý" : "Xem việc đã xong/để sau"}
          </Btn>
          {history &&
            tasks
              .filter((t) => state.marks[t.id])
              .map((item) => (
                <View
                  key={item.id}
                  style={{ flexDirection: "row", gap: 8, alignItems: "center" }}
                >
                  <T style={{ flex: 1, color: C.muted }}>
                    {item.title} ·{" "}
                    {state.marks[item.id] === "done" ? "Đã xong" : "Để sau"}
                  </T>
                  <Btn
                    tone="outline"
                    onPress={() => progress.mark(item.id, null)}
                  >
                    Hoàn tác
                  </Btn>
                </View>
              ))}
        </>
      )}
    </View>
  );
}
const quick = {
  flex: 1,
  minHeight: 46,
  borderRadius: 14,
  flexDirection: "row" as const,
  gap: 6,
  alignItems: "center" as const,
  justifyContent: "center" as const,
  paddingHorizontal: 10,
};
export function TodoPanel() {
  const { data } = useLedger();
  const [date, setDate] = useState(today);
  useEffect(() => {
    const update = () => setDate(today());
    const timer = setInterval(update, 60000);
    const listener = AppState.addEventListener("change", (s) => {
      if (s === "active") update();
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, []);
  return data ? (
    <DailyTodos
      key={`${data.shop.id}:${date}`}
      shopId={data.shop.id}
      date={date}
    />
  ) : null;
}
