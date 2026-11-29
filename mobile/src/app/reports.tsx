import { View } from "react-native";
import { router } from "expo-router";
import { Page, Title, H, Card, T, Btn, C, s } from "../../components/ui";
import { Summary, PartyRow } from "../../components/cards";
import { useLedger } from "../../lib/state";
import { day, today, formatVnd, reason } from "../../lib/format";
export default function Reports() {
  const { data } = useLedger();
  if (!data) return null;
  const r = data.reports;
  const delta = r.totalPayable - r.totalOutstanding;
  return (
    <Page>
      <Title title="Báo cáo" kicker={`Sổ cửa hàng · ${day(today())}`} />
      <Summary
        payable={delta >= 0}
        label={
          delta >= 0
            ? "Cần trả nhiều hơn chưa thu"
            : "Chưa thu nhiều hơn cần trả"
        }
        value={Math.abs(delta)}
        detail={`${formatVnd(r.totalPayable)} cần trả − ${formatVnd(r.totalOutstanding)} chưa thu`}
      />
      <H>So sánh số dư</H>
      <Card>
        {[
          {
            label: "Khách chưa thanh toán",
            value: r.totalOutstanding,
            color: C.brand,
          },
          {
            label: "Cần trả nhà cung cấp",
            value: r.totalPayable,
            color: "#A04417",
          },
        ].map((m) => (
          <View key={m.label} style={{ marginVertical: 7 }}>
            <View style={[s.row, { justifyContent: "space-between" }]}>
              <T style={{ flex: 1 }}>{m.label}</T>
              <T weight="bold">{formatVnd(m.value)}</T>
            </View>
            <View
              style={{
                height: 7,
                borderRadius: 4,
                backgroundColor: "#F3E6EE",
                marginTop: 7,
              }}
            >
              <View
                style={{
                  height: 7,
                  borderRadius: 4,
                  width: `${(Math.max(0, m.value) / Math.max(r.totalPayable, r.totalOutstanding, 1)) * 100}%`,
                  backgroundColor: m.color,
                }}
              />
            </View>
          </View>
        ))}
      </Card>
      <H>Ưu tiên đối chiếu</H>
      <Card>
        {r.collectFirst.slice(0, 2).map((c) => (
          <PartyRow
            key={c.id}
            name={c.name}
            note={reason(c)}
            value={c.balance}
            onPress={() =>
              router.push({ pathname: "/party", params: { id: c.id } })
            }
          />
        ))}
        {!r.collectFirst.length && <T>Chưa có khoản cần đối chiếu.</T>}
        <Btn tone="link" onPress={() => router.push("/customers")}>
          Mở sổ khách →
        </Btn>
      </Card>
    </Page>
  );
}
