import { useState } from "react";
import { TodoPanel } from "../../components/TodoPanel";
import { View, Pressable } from "react-native";
import { router } from "expo-router";
import { Page, Title, H, Card, T, C } from "../../components/ui";
import { Welcome } from "../../components/Welcome";
import { DueCalendar } from "../../components/DueCalendar";
import { DueLists } from "../../components/DueLists";
import { HomeTools, WeekStrip } from "../../components/HomeParts";
import { useLedger } from "../../lib/state";
import { formatVnd } from "../../lib/format";

type Upcoming = "week" | "month" | "lists";
const UPCOMING: [Upcoming, string][] = [
  ["week", "7 ngày"],
  ["month", "Lịch tháng"],
  ["lists", "Thu · Trả"],
];

export default function Overview() {
  const { data } = useLedger();
  const [view, setView] = useState<Upcoming>("week");
  if (!data) return null;
  const { shop, customers, suppliers, reports: r } = data;
  if (
    ["Sổ mới", "Tiệm của tôi"].includes(shop.name) &&
    !customers.length &&
    !suppliers.length
  )
    return (
      <Page>
        <TodoPanel />
        <Welcome />
      </Page>
    );
  const metrics = [
    {
      label: "Chưa thu",
      value: r.totalOutstanding,
      overdue: r.overdueCollect,
      path: "/customers",
      color: "#15803D",
    },
    {
      label: "Cần trả",
      value: r.totalPayable,
      overdue: r.overduePay,
      path: "/suppliers",
      color: C.payable,
    },
    {
      label: "Khách hẹn trả 7 ngày tới",
      value: r.collectWithin7Days,
      overdue: 0,
      path: "/due-alerts",
      color: "#15803D",
    },
    {
      label: "Đến hạn trả 7 ngày tới",
      value: r.dueWithin7Days,
      overdue: 0,
      path: "/due-alerts",
      color: C.payable,
    },
  ];
  return (
    <Page>
      <Title
        title="Sổ hôm nay"
        kicker={new Intl.DateTimeFormat("vi-VN", {
          dateStyle: "full",
          timeZone: "Asia/Ho_Chi_Minh",
        }).format(new Date())}
      />
      <TodoPanel />
      <View
        testID="dashboard-metrics"
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 10,
          marginTop: 6,
        }}
      >
        {metrics.map((m) => (
          <Pressable
            key={m.label}
            accessibilityRole="button"
            accessibilityLabel={m.label}
            onPress={() => router.push(m.path)}
            style={({ pressed }) => [
              { width: "48%" },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Card style={{ padding: 12, gap: 4, minHeight: 92 }}>
              <T style={{ fontSize: 13, lineHeight: 18, color: C.muted }}>
                {m.label}
              </T>
              <T
                weight="bold"
                style={{ fontSize: 20, lineHeight: 26, color: m.color }}
              >
                {formatVnd(m.value ?? 0)}
              </T>
              {m.overdue > 0 && (
                <T
                  weight="semi"
                  style={{ fontSize: 13, lineHeight: 18, color: "#B42318" }}
                >
                  Quá hạn {formatVnd(m.overdue)}
                </T>
              )}
            </Card>
          </Pressable>
        ))}
      </View>
      <H>Sắp tới</H>
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: "row",
          backgroundColor: "#F1E8EE",
          borderRadius: 14,
          padding: 4,
          gap: 4,
          marginBottom: 10,
        }}
      >
        {UPCOMING.map(([k, label]) => (
          <Pressable
            key={k}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: view === k }}
            onPress={() => setView(k)}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: 10,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: view === k ? "white" : "transparent",
            }}
          >
            <T
              weight="bold"
              style={{ fontSize: 15, color: view === k ? C.ink : C.muted }}
            >
              {label}
            </T>
          </Pressable>
        ))}
      </View>
      {view === "week" && <WeekStrip onPick={() => setView("month")} />}
      {view === "month" && <DueCalendar />}
      {view === "lists" && <DueLists />}
      <H>Công cụ cửa hàng</H>
      <HomeTools />
    </Page>
  );
}
