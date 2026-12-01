import { useCallback, useMemo, useState } from "react";
import { Modal, PanResponder, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { T, Card, Btn, C, H } from "./ui";
import { useResource, ResourceState } from "./r3";
import { api } from "../lib/client";
import { useLedger, emptyDraft } from "../lib/state";
import {
  dueLabel,
  groupDays,
  monthCells,
  monthRange,
  shiftMonth,
  swipeMonth,
} from "../lib/calendar";
import { formatVnd, day, today } from "../lib/format";
import type { CalendarEvent } from "../shared/contracts";
export const eventColor = (e: CalendarEvent) =>
  e.status === "overdue"
    ? "#B42318"
    : e.kind === "collect"
      ? "#15803D"
      : "#B54708";
export function CalendarEventRow({
  event: e,
  onClose = () => {},
}: {
  event: CalendarEvent;
  onClose?: () => void;
}) {
  const { canWrite, setDraft } = useLedger();
  const go = (path: "/party" | "/remind") => {
    onClose();
    router.push({
      pathname: path,
      params: {
        id: e.partyId,
        role: e.kind === "pay" ? "supplier" : "customer",
      },
    });
  };
  return (
    <View
      style={{
        gap: 8,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderColor: C.line,
      }}
      testID={`calendar-event-${e.id}`}
    >
      <T weight="bold" style={{ color: eventColor(e) }}>
        {e.status === "overdue" ? "! " : ""}
        {e.kind === "collect" ? "Khách hẹn trả" : "Cần trả"} ·{" "}
        {formatVnd(e.amount)}
      </T>
      <T weight="semi">{e.partyName}</T>
      <T>
        {day(e.date)} · {dueLabel(e.date)}
      </T>
      <Btn tone="outline" onPress={() => go("/party")}>
        Mở hồ sơ
      </Btn>
      {canWrite && (
        <View style={{ gap: 6 }}>
          {e.kind === "collect" && (
            <Btn tone="outline" onPress={() => go("/remind")}>
              Nhắc
            </Btn>
          )}
          <Btn
            onPress={() => {
              onClose();
              setDraft({
                ...emptyDraft(),
                kind: e.kind === "collect" ? "payment" : "payout",
                customerId: e.partyId,
                customerName: e.partyName,
                dueDate: "",
                amountText: String(e.amount),
              });
              router.push("/manual");
            }}
          >
            {e.kind === "collect" ? "Nhận tiền" : "Đã trả"}
          </Btn>
        </View>
      )}
    </View>
  );
}
export function CalendarAgenda({
  events,
  descending = false,
}: {
  events: CalendarEvent[];
  descending?: boolean;
}) {
  return (
    <View style={{ gap: 12 }}>
      {(descending ? groupDays(events).reverse() : groupDays(events)).map(
        ([date, rows]) => (
          <View key={date}>
            <T weight="bold">
              {new Intl.DateTimeFormat("vi-VN", {
                weekday: "long",
                day: "2-digit",
                month: "2-digit",
                timeZone: "Asia/Ho_Chi_Minh",
              }).format(new Date(date + "T05:00:00Z"))}
            </T>
            {rows.map((e) => (
              <CalendarEventRow key={e.id} event={e} />
            ))}
          </View>
        ),
      )}
    </View>
  );
}
export function DueCalendar() {
  const { data, canWrite } = useLedger();
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [mode, setMode] = useState("Tháng");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const load = useResource(
    useCallback(() => {
      const { from, to } = monthRange(month);
      return api.getCalendar(from, to);
    }, [month]),
    data,
  );
  const change = (delta: number) => {
    setMonth((m) => shiftMonth(m, delta));
    setSelected(null);
  };
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          Math.abs(g.dx) > 20 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderRelease: (_e, g) => {
          const d = swipeMonth(g.dx, g.dy);
          if (d) setMonth((m) => shiftMonth(m, d));
        },
      }),
    [],
  );
  const accept = (e: CalendarEvent) => filter === "all" || e.kind === filter;
  const events = (load.value?.events ?? []).filter(accept);
  const overdue = [
    ...(load.value?.overdue ?? []),
    ...(load.value?.events ?? []).filter((e) => e.status === "overdue"),
  ].filter(accept);
  const rows = events.filter((e) => e.date === selected);
  const [y, m] = month.split("-").map(Number);
  return (
    <>
      <H>Lịch thu/trả</H>
      <Card style={{ padding: 10 }}>
        <T weight="bold" style={{ fontSize: 22, marginBottom: 10 }}>
          Tháng {m}, {y}
        </T>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tháng trước"
            onPress={() => change(-1)}
            style={{
              minWidth: 44,
              minHeight: 44,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <T style={{ fontSize: 28 }}>‹</T>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Btn tone="outline" onPress={() => setMonth(today().slice(0, 7))}>
              Hôm nay
            </Btn>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tháng sau"
            onPress={() => change(1)}
            style={{
              minWidth: 44,
              minHeight: 44,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <T style={{ fontSize: 28 }}>›</T>
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", gap: 6, marginVertical: 10 }}>
          {["Tháng", "Lịch trình"].map((v) => (
            <View key={v} style={{ flex: 1 }}>
              <Btn
                tone={mode === v ? "primary" : "outline"}
                onPress={() => setMode(v)}
              >
                {v}
              </Btn>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: 4 }}>
          {[
            ["all", "Tất cả"],
            ["collect", "Chỉ thu"],
            ["pay", "Chỉ trả"],
          ].map(([v, label]) => (
            <View key={v} style={{ flex: 1 }}>
              <Btn
                tone={filter === v ? "primary" : "outline"}
                onPress={() => setFilter(v)}
              >
                {label}
              </Btn>
            </View>
          ))}
        </View>
        <View
          style={{
            marginVertical: 8,
            gap: 8,
            flexDirection: "row",
            flexWrap: "wrap",
          }}
        >
          <T style={{ color: "#15803D" }}>● Khách hẹn trả</T>
          <T style={{ color: "#B54708" }}>● Cần trả</T>
          <T style={{ color: "#B42318" }}>● ! Quá hạn</T>
        </View>
        <ResourceState
          pending={load.pending}
          error={load.error}
          retry={load.reload}
        />
        {!load.pending && !load.error && (
          <>
            {mode === "Tháng" ? (
              <View testID="calendar-grid" {...pan.panHandlers}>
                <View style={{ flexDirection: "row" }}>
                  {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((d) => (
                    <T
                      key={d}
                      weight="semi"
                      style={{ width: "14.285714%", textAlign: "center" }}
                    >
                      {d}
                    </T>
                  ))}
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                  {monthCells(month).map((date, i) =>
                    date ? (
                      <Pressable
                        key={date}
                        testID={`calendar-day-${date}`}
                        accessibilityRole="button"
                        accessibilityLabel={`${day(date)}, ${events.filter((e) => e.date === date).length} khoản${date === today() ? ", hôm nay" : ""}`}
                        onPress={() => setSelected(date)}
                        style={{
                          width: "14.285714%",
                          minHeight: 56,
                          alignItems: "center",
                          justifyContent: "center",
                          borderRadius: 16,
                        }}
                      >
                        <View
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 18,
                            borderWidth: date === today() ? 2 : 0,
                            borderColor: C.brand,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <T weight={date === today() ? "bold" : "regular"}>
                            {Number(date.slice(-2))}
                          </T>
                        </View>
                        <View
                          style={{ flexDirection: "row", gap: 3, height: 8 }}
                        >
                          {[
                            ...new Set(
                              events
                                .filter((e) => e.date === date)
                                .map(eventColor),
                            ),
                          ].map((color) => (
                            <View
                              key={color}
                              testID={`dot-${date}-${color}`}
                              style={{
                                backgroundColor: color,
                                width: 7,
                                height: 7,
                                borderRadius: 4,
                              }}
                            />
                          ))}
                        </View>
                      </Pressable>
                    ) : (
                      <View
                        key={`blank-${i}`}
                        style={{ width: "14.285714%", minHeight: 56 }}
                      />
                    ),
                  )}
                </View>
              </View>
            ) : (
              <>
                {overdue.length > 0 && (
                  <>
                    <H>Quá hạn</H>
                    <CalendarAgenda events={overdue} descending />
                  </>
                )}
                <CalendarAgenda
                  events={events.filter((e) => e.status !== "overdue")}
                />
              </>
            )}
            {events.length === 0 && (
              <View style={{ marginTop: 12 }}>
                <T>Chưa có lời hẹn hay hạn trả nào trong tháng này</T>
                <Btn tone="outline" onPress={() => router.push("/customers")}>
                  {canWrite ? "Ghi lời hẹn" : "Xem khách hàng"}
                </Btn>
              </View>
            )}
          </>
        )}
      </Card>
      <Modal
        visible={selected !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelected(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "#28192399",
            justifyContent: "flex-end",
            paddingTop: insets.top + 20,
          }}
        >
          <View
            accessibilityViewIsModal
            style={{
              maxHeight: "94%",
              backgroundColor: "white",
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 16,
              paddingBottom: Math.max(16, insets.bottom),
              gap: 10,
            }}
          >
            <T weight="bold" style={{ fontSize: 23 }}>
              Ngày {selected ? day(selected) : ""}
            </T>
            <T>
              Thu{" "}
              {formatVnd(
                rows
                  .filter((e) => e.kind === "collect")
                  .reduce((s, e) => s + e.amount, 0),
              )}{" "}
              · Trả{" "}
              {formatVnd(
                rows
                  .filter((e) => e.kind === "pay")
                  .reduce((s, e) => s + e.amount, 0),
              )}
            </T>
            <ScrollView>
              {rows.length ? (
                rows.map((e) => (
                  <CalendarEventRow
                    key={e.id}
                    event={e}
                    onClose={() => setSelected(null)}
                  />
                ))
              ) : (
                <T>Chưa có khoản thu/trả trong ngày này.</T>
              )}
            </ScrollView>
            <Btn tone="outline" onPress={() => setSelected(null)}>
              Đóng ngày
            </Btn>
          </View>
        </View>
      </Modal>
    </>
  );
}
