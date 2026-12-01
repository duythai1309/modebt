import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AppState, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import {
  Bell,
  CalendarCheck,
  ClipboardCheck,
  Coins,
  ListChecks,
  Truck,
  Wallet,
} from "lucide-react-native";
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
  return (
    <View testID="todo-panel">
      <Card style={{ backgroundColor: "#FDF2F8", gap: 12 }}>
        <T weight="bold" style={{ fontSize: 23, lineHeight: 31 }}>
          Việc nên làm hôm nay
        </T>
        <ResourceState
          pending={load.pending}
          error={load.error}
          retry={load.reload}
        />
        {load.value && !load.error && (
          <>
            <T>{load.value.summary}</T>
            {load.value.usedAi && (
              <T weight="semi" style={{ color: C.brand }}>
                Gợi ý bởi AI
              </T>
            )}
            <T weight="bold" testID="todo-progress">
              {done}/{tasks.length} đã xong
            </T>
            {load.value.items.length > 5 && <T>Hiển thị 5 việc ưu tiên.</T>}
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
            {!state.ready && !state.error && <T>Đang đọc tiến độ trên máy…</T>}
            {state.ready && active.length === 0 && (
              <T>Hôm nay sổ gọn, không có việc gấp</T>
            )}
            {state.ready &&
              active.map((item) => {
                const Icon = icons[item.kind];
                return (
                  <View
                    key={item.id}
                    testID={`todo-${item.id}`}
                    style={{
                      backgroundColor: "white",
                      borderRadius: 18,
                      borderWidth: 1,
                      borderColor: C.line,
                      padding: 14,
                      gap: 10,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        gap: 10,
                        alignItems: "flex-start",
                      }}
                    >
                      <Icon size={24} color={C.brand} />
                      <T
                        weight="bold"
                        style={{ flex: 1, fontSize: 18, lineHeight: 26 }}
                      >
                        {item.title}
                      </T>
                    </View>
                    <T
                      style={{
                        color: item.priority === "high" ? "#B42318" : C.muted,
                      }}
                    >
                      {item.priority === "high"
                        ? "Ưu tiên"
                        : item.priority === "medium"
                          ? "Nên làm"
                          : "Khi thuận tiện"}
                    </T>
                    <T>{item.reason}</T>
                    {item.impact && (
                      <T weight="semi" style={{ color: "#15803D" }}>
                        {item.impact}
                      </T>
                    )}
                    <Btn
                      testID={`todo-action-${item.id}`}
                      disabled={
                        load.pending ||
                        (item.action.type !== "link" && !canWrite)
                      }
                      onPress={() => perform(item)}
                    >
                      {item.action.type === "link"
                        ? item.kind === "cash"
                          ? "Xem tiền đang có"
                          : item.kind === "reconcile"
                            ? "Đối chiếu tiền về"
                            : "Xem danh sách"
                        : actionLabels[item.action.type]}
                    </Btn>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Btn
                          tone="outline"
                          onPress={() => progress.mark(item.id, "done")}
                        >
                          Xong
                        </Btn>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Btn
                          tone="outline"
                          onPress={() => progress.mark(item.id, "later")}
                        >
                          Để sau
                        </Btn>
                      </View>
                    </View>
                  </View>
                );
              })}
            {tasks.some((t) => state.marks[t.id]) && (
              <>
                <Btn tone="link" onPress={() => setHistory((v) => !v)}>
                  {history ? "Ẩn việc đã xử lý" : "Xem việc đã xong/để sau"}
                </Btn>
                {history &&
                  tasks
                    .filter((t) => state.marks[t.id])
                    .map((item) => (
                      <View key={item.id} style={{ gap: 6 }}>
                        <T>
                          {item.title} ·{" "}
                          {state.marks[item.id] === "done"
                            ? "Đã xong"
                            : "Để sau"}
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
          </>
        )}
      </Card>
    </View>
  );
}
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
