import { useCallback } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import {
  ArrowDownLeft,
  CalendarRange,
  ChartNoAxesColumn,
  ChevronRight,
  Wallet,
} from "lucide-react-native";
import { T, Card, C, s } from "./ui";
import { Fold, Nav, ResourceState, useResource } from "./r3";
import { useLedger } from "../lib/state";
import { api } from "../lib/client";
import { addDays, formatVnd, today } from "../lib/format";

const IN = "#15803D";
const OUT = "#B54708";
const WD = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const compact = (v: number) =>
  v >= 1_000_000
    ? (v / 1e6).toFixed(1).replace(".", ",").replace(",0", "") + "tr"
    : v >= 1000
      ? Math.round(v / 1000) + "k"
      : String(v);

/** Next 7 days at a glance: one row per day with promised inflow and payables. */
export function WeekStrip({ onPick }: { onPick: (date: string) => void }) {
  const { data } = useLedger();
  const load = useResource(
    useCallback(() => api.getCalendar(today(), addDays(6)), []),
    data,
  );
  const days = Array.from({ length: 7 }, (_, i) => addDays(i));
  const events = load.value?.events ?? [];
  const overdue = load.value?.overdue ?? [];
  return (
    <View testID="week-strip" style={{ gap: 8 }}>
      <ResourceState
        pending={load.pending}
        error={load.error}
        retry={load.reload}
      />
      {overdue.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${overdue.length} khoản quá hạn`}
          onPress={() => router.push("/due-alerts")}
          style={[
            s.card,
            {
              padding: 12,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              borderColor: "#F2C2BD",
              backgroundColor: "#FFF5F4",
            },
          ]}
        >
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: "#B42318",
            }}
          />
          <T weight="bold" style={{ flex: 1, color: "#B42318" }}>
            {overdue.length} khoản quá hạn
          </T>
          <T weight="semi" style={{ color: "#B42318", fontSize: 14 }}>
            Xem →
          </T>
        </Pressable>
      )}
      {load.value && (
        <T style={{ fontSize: 13, color: C.muted }}>
          {days.filter((d) => !events.some((e) => e.date === d)).length > 0
            ? `${days.filter((d) => !events.some((e) => e.date === d)).length} ngày không có khoản được ẩn`
            : "Ngày nào cũng có khoản"}
        </T>
      )}
      {load.value &&
        days.map((d, i) => {
          if (i > 0 && !events.some((e) => e.date === d)) return null;
          const list = events.filter((e) => e.date === d);
          const tIn = list
            .filter((e) => e.kind === "collect")
            .reduce((a, e) => a + e.amount, 0);
          const tOut = list
            .filter((e) => e.kind === "pay")
            .reduce((a, e) => a + e.amount, 0);
          const wd = WD[new Date(d + "T00:00:00Z").getUTCDay()];
          const label =
            i === 0
              ? "Hôm nay"
              : i === 1
                ? "Ngày mai"
                : `${wd} ${d.slice(8)}/${d.slice(5, 7)}`;
          return (
            <Pressable
              key={d}
              testID={`week-${d}`}
              accessibilityRole="button"
              accessibilityLabel={`${label}: ${list.length ? `thu ${formatVnd(tIn)}, trả ${formatVnd(tOut)}` : "không có khoản"}`}
              onPress={() => onPick(d)}
              style={({ pressed }) => [
                {
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  minHeight: 56,
                  paddingVertical: 8,
                  paddingHorizontal: 12,
                  borderRadius: 16,
                  backgroundColor: list.length ? "white" : "transparent",
                  borderWidth: list.length ? 1 : 0,
                  borderColor: C.line,
                },
                i === 0 && { borderColor: C.brand, borderWidth: 1.5 },
                pressed && { opacity: 0.8 },
              ]}
            >
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: i === 0 ? C.brand : "#F6EEF3",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <T
                  weight="bold"
                  style={{
                    fontSize: 17,
                    lineHeight: 20,
                    color: i === 0 ? "white" : C.ink,
                  }}
                >
                  {Number(d.slice(8))}
                </T>
                <T
                  weight="bold"
                  style={{
                    fontSize: 11,
                    lineHeight: 13,
                    color: i === 0 ? "#FBE5F0" : C.muted,
                  }}
                >
                  {wd}
                </T>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T
                  weight="semi"
                  style={{ fontSize: 14, lineHeight: 19, color: C.muted }}
                >
                  {label}
                </T>
                <T numberOfLines={1} style={{ fontSize: 15, lineHeight: 21 }}>
                  {list.length
                    ? list
                        .slice(0, 2)
                        .map((e) => e.partyName)
                        .join(", ") +
                      (list.length > 2 ? ` +${list.length - 2}` : "")
                    : "Không có khoản"}
                </T>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                {tIn > 0 && (
                  <T
                    weight="bold"
                    style={{ color: IN, fontSize: 14, lineHeight: 19 }}
                  >
                    +{compact(tIn)}
                  </T>
                )}
                {tOut > 0 && (
                  <T
                    weight="bold"
                    style={{ color: OUT, fontSize: 14, lineHeight: 19 }}
                  >
                    −{compact(tOut)}
                  </T>
                )}
              </View>
            </Pressable>
          );
        })}
    </View>
  );
}

/** Shop tools as tappable tiles; scan/voice/ask live in the AI tab. */
export function HomeTools() {
  const { data } = useLedger();
  const load = useResource(
    useCallback(async () => {
      const [cash, incoming, weekly] = await Promise.all([
        api.getCash(),
        api.getIncoming(),
        api.getWeekly(),
      ]);
      return { cash, incoming, weekly };
    }, []),
    data,
  );
  const v = load.value;
  const tiles = [
    {
      label: "Ngăn kéo ảo",
      value: v ? formatVnd(v.cash.total) : "Tiền đang có",
      path: "/drawer",
      Icon: Wallet,
    },
    {
      label: "Tiền về chờ gạch",
      value: v ? `${v.incoming.length} khoản` : "Đối chiếu",
      path: "/incoming",
      Icon: ArrowDownLeft,
      alert: (v?.incoming.length ?? 0) > 0,
    },
    {
      label: "Tóm tắt tuần",
      value: v
        ? `${formatVnd(v.weekly.collectFirst.reduce((a, c) => a + c.balance, 0))} nên thu`
        : "Tuần này",
      path: "/weekly",
      Icon: CalendarRange,
    },
    {
      label: "Lời lỗ tháng",
      value: "Doanh thu, lời",
      path: "/profit",
      Icon: ChartNoAxesColumn,
    },
  ];
  return (
    <View style={{ gap: 10 }}>
      <View
        testID="home-tools"
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}
      >
        {tiles.map(({ label, value, path, Icon, alert }) => (
          <Pressable
            key={path}
            accessibilityRole="button"
            accessibilityLabel={`${label} · ${value} →`}
            onPress={() => router.push(path)}
            style={({ pressed }) => [
              { width: "48%" },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Card style={{ padding: 12, gap: 6, minHeight: 96 }}>
              <View style={[s.row, { justifyContent: "space-between" }]}>
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 10,
                    backgroundColor: alert ? "#FDECEA" : C.tint,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Icon size={17} color={alert ? "#B42318" : C.brand} />
                </View>
                <ChevronRight size={16} color={C.muted} />
              </View>
              <T weight="bold" style={{ fontSize: 15, lineHeight: 20 }}>
                {label}
              </T>
              <T
                numberOfLines={1}
                style={{
                  fontSize: 13,
                  lineHeight: 18,
                  color: alert ? "#B42318" : C.muted,
                }}
              >
                {value}
              </T>
            </Card>
          </Pressable>
        ))}
      </View>
      <Card style={{ padding: 10 }}>
        <Fold label="Xem thêm trong sổ">
          <Nav label="Đối chiếu tiền về" path="/incoming" />
          <Nav label="Lời lỗ tháng" path="/profit" />
          <Nav label="Lịch trả nhà cung cấp" path="/due-alerts" />
          <Nav label="Tóm tắt tuần" path="/weekly" />
          <Nav label="Người dùng chung" path="/family" />
          <Nav label="Vào sổ bằng mã mời" path="/join" />
        </Fold>
      </Card>
    </View>
  );
}
