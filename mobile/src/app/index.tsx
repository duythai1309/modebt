import { View, Pressable } from "react-native";
import { router } from "expo-router";
import { Page, Title, H, Card, T, Btn, C, s } from "../../components/ui";
import { VoiceHero, PartyRow } from "../../components/cards";
import { R3Home } from "../../components/R3Home";
import { Welcome } from "../../components/Welcome";
import { useLedger } from "../../lib/state";
import { formatVnd, day, reason } from "../../lib/format";
export default function Overview() {
  const { data, canWrite } = useLedger();
  if (!data) return null;
  const { shop, customers, suppliers, reports } = data;
  const date = new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  const promise = data.todayPromises[0];
  const c = promise?.customer;
  const first = reports.payableSchedule[0];
  const contact = reports.collectFirst.find(
    (c) => c.role === "customer" && c.balance > 0,
  );
  return (
    <Page>
      {["Sổ mới", "Tiệm của tôi"].includes(shop.name) &&
      !customers.length &&
      !suppliers.length ? (
        <Welcome />
      ) : (
        <>
          <Title title="Sổ hôm nay" kicker={date} />
          {canWrite && <VoiceHero />}
          <R3Home />
          <H>Số dư cửa hàng</H>
          <View style={[s.row, { alignItems: "stretch" }]}>
            {[
              {
                name: "Chưa thu",
                value: reports.totalOutstanding,
                path: "/customers",
                color: C.receivable,
              },
              {
                name: "Cần trả",
                value: reports.totalPayable,
                path: "/suppliers",
                color: C.payable,
              },
            ].map((m) => (
              <Pressable
                key={m.name}
                accessibilityRole="button"
                onPress={() => router.push(m.path)}
                style={{ flex: 1 }}
              >
                <Card style={{ padding: 12, flex: 1, borderRadius: 16 }}>
                  <T style={{ color: "#4A3542" }}>{m.name}</T>
                  <T
                    weight="bold"
                    style={{ fontSize: 21, lineHeight: 28, color: m.color }}
                  >
                    {formatVnd(m.value)}
                  </T>
                </Card>
              </Pressable>
            ))}
          </View>
          <H>Lịch hôm nay</H>
          <Card>
            {c ? (
              <>
                <PartyRow
                  name={c.name}
                  note="Hẹn đến hôm nay"
                  value={promise?.amount ?? c.balance}
                  onPress={() =>
                    router.push({ pathname: "/party", params: { id: c.id } })
                  }
                />
                {canWrite && (
                  <Btn
                    tone="link"
                    onPress={() =>
                      router.push({ pathname: "/remind", params: { id: c.id } })
                    }
                  >
                    Soạn lời nhắc →
                  </Btn>
                )}
              </>
            ) : (
              <>
                <T>Chưa có lời hẹn đến hạn hôm nay.</T>
                {contact ? (
                  <View testID="contact-fallback">
                    <T weight="bold" style={{ marginTop: 16 }}>
                      Khách nên liên hệ
                    </T>
                    <PartyRow
                      name={contact.name}
                      note={reason(contact)}
                      value={contact.balance}
                      onPress={() =>
                        router.push({
                          pathname: "/party",
                          params: { id: contact.id },
                        })
                      }
                    />
                    {canWrite && (
                      <Btn
                        tone="link"
                        onPress={() =>
                          router.push({
                            pathname: "/remind",
                            params: { id: contact.id },
                          })
                        }
                      >
                        Soạn lời nhắc →
                      </Btn>
                    )}
                  </View>
                ) : (
                  <Btn
                    tone="link"
                    onPress={() =>
                      router.push(
                        customers.length || !canWrite
                          ? "/customers"
                          : "/manual",
                      )
                    }
                  >
                    {customers.length ? "Mở sổ khách →" : "Ghi khoản đầu tiên"}
                  </Btn>
                )}
              </>
            )}
          </Card>
          <H>Tiền hàng cần chuẩn bị</H>
          <Card>
            <T weight="bold">TRONG 7 NGÀY TỚI</T>
            <T
              weight="bold"
              style={{ fontSize: 28, lineHeight: 36, color: C.payable }}
            >
              {formatVnd(reports.dueWithin7Days)}
            </T>
            {first ? (
              <PartyRow
                name={first.supplierName}
                note={`${day(first.dueDate)} · Kỳ gần nhất`}
                value={first.amount}
                payable
              />
            ) : (
              <T>Chưa có kỳ trả tiền hàng.</T>
            )}
            <Btn tone="link" onPress={() => router.push("/suppliers")}>
              Xem lịch trả →
            </Btn>
          </Card>
        </>
      )}
    </Page>
  );
}
