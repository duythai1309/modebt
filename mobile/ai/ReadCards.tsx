import { View } from "react-native";
import type { Round14Card } from "../shared/contracts";
import { T } from "../components/ui";
import { A, shortDate, vnd } from "./theme";
export function ReadCard({
  card,
}: {
  card: Exclude<Round14Card, { type: "plan" }>;
}) {
  let title = "",
    rows: { label: string; value: string; note?: string; color?: string }[] =
      [];
  if (card.type === "entries") {
    title = card.title;
    rows = card.items.map((e) => ({
      label: card.parties.find((p) => p.id === e.customerId)?.name ?? "Đối tác",
      value: vnd(e.amount),
      note: `${shortDate(e.occurredAt)} · ${{ credit: "Bán chịu", payment: "Đã thu", purchase: "Nhập hàng", payout: "Đã trả" }[e.kind]}${
        card.issues
          ?.filter((i) => i.entryId === e.id)
          .map((i) => ` · ${i.reason}`)
          .join("") ?? ""
      }`,
      color: ["credit", "payment"].includes(e.kind) ? A.in : A.out,
    }));
  }
  if (card.type === "aging") {
    title =
      card.role === "supplier" ? "Tuổi khoản phải trả" : "Tuổi khoản chưa thu";
    rows = card.buckets.map((b) => ({
      label: b.label,
      value: vnd(b.amount),
      color: card.role === "supplier" ? A.out : A.in,
    }));
  }
  if (card.type === "ranking") {
    title = card.title;
    rows = card.items.map((p, i) => ({
      label: `${i + 1}. ${p.name}`,
      value: vnd(p.amount),
      note: p.reason,
      color: card.role === "supplier" ? A.out : A.in,
    }));
  }
  if (card.type === "compare") {
    title = card.title;
    rows = [
      {
        label: `Kỳ này ${shortDate(card.from)}–${shortDate(card.to)}`,
        value: card.current === null ? "Chưa có số liệu" : vnd(card.current),
      },
      {
        label: "Kỳ trước",
        value: card.previous === null ? "Chưa có số liệu" : vnd(card.previous),
      },
      {
        label: "Chênh lệch",
        value: card.delta === null ? "Chưa so sánh được" : vnd(card.delta),
      },
    ];
  }
  if (card.type === "forecast") {
    title = "Dự báo dòng tiền (theo lời hẹn)";
    rows = [
      { label: "Tiền hiện có", value: vnd(card.opening) },
      ...card.days.map((d) => ({
        label: shortDate(d.date),
        value: vnd(d.closing),
        note: `Dự thu ${vnd(d.inflow)} · Dự trả ${vnd(d.outflow)}`,
        color: d.closing < 0 ? A.out : A.in,
      })),
    ];
  }
  return (
    <View
      testID={`read-${card.type}`}
      style={{
        borderWidth: 1,
        borderColor: A.line,
        borderRadius: 18,
        padding: 14,
        gap: 10,
        backgroundColor: A.surface,
      }}
    >
      <T weight="bold" style={{ fontSize: 16 }}>
        {title}
      </T>
      {!rows.length ? (
        <T style={{ color: A.muted }}>Không có khoản phù hợp.</T>
      ) : null}
      {rows.map((r, i) => (
        <View
          key={i}
          style={{
            borderTopWidth: 1,
            borderColor: A.line,
            paddingTop: 8,
            gap: 3,
          }}
        >
          <View
            style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}
          >
            <T style={{ flex: 1, fontSize: 15 }}>{r.label}</T>
            <T
              weight="bold"
              style={{
                fontSize: 15,
                color: r.color ?? A.ink,
                maxWidth: "55%",
                textAlign: "right",
              }}
            >
              {r.value}
            </T>
          </View>
          {r.note ? (
            <T style={{ fontSize: 12, color: A.muted }}>{r.note}</T>
          ) : null}
        </View>
      ))}
    </View>
  );
}
