import { TodoPanel } from "../../components/TodoPanel";
import { View, Pressable } from "react-native";
import { router } from "expo-router";
import { Page, Title, H, Card, T, C } from "../../components/ui";
import { VoiceHero } from "../../components/cards";
import { R3Home } from "../../components/R3Home";
import { Welcome } from "../../components/Welcome";
import { DueCalendar } from "../../components/DueCalendar";
import { DueLists } from "../../components/DueLists";
import { useLedger } from "../../lib/state";
import { formatVnd } from "../../lib/format";
export default function Overview() {
  const { data, canWrite } = useLedger();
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
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}
      >
        {metrics.map((m) => (
          <Pressable
            key={m.label}
            accessibilityRole="button"
            accessibilityLabel={m.label}
            onPress={() => router.push(m.path)}
            style={{ width: "48%", minHeight: 130 }}
          >
            <Card style={{ padding: 12, flex: 1, gap: 8 }}>
              <T>{m.label}</T>
              <T
                weight="bold"
                style={{ fontSize: 22, lineHeight: 29, color: m.color }}
              >
                {formatVnd(m.value ?? 0)}
              </T>
              {m.overdue > 0 && (
                <T style={{ color: "#B42318" }}>
                  Quá hạn: {formatVnd(m.overdue)}
                </T>
              )}
            </Card>
          </Pressable>
        ))}
      </View>
      <H>Thu và trả trong sổ</H>
      <DueLists />
      <DueCalendar />
      <H>Tuổi khoản chưa thu</H>
      <Card>
        {[
          ["0–7 ngày", r.aging.d0_7],
          ["8–30 ngày", r.aging.d8_30],
          ["Trên 30 ngày", r.aging.d31plus],
        ].map(([label, value]) => (
          <T key={label}>
            {label}: {formatVnd(Number(value))}
          </T>
        ))}
      </Card>
      {canWrite && <VoiceHero />}
      <R3Home />
    </Page>
  );
}
