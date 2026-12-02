import { PlanCard } from "./PlanCard";
import { ReadCard } from "./ReadCards";
import { Pressable, View } from "react-native";
import { CalendarClock, Store, UserRound } from "lucide-react-native";
import { T } from "../components/ui";
import type { AgentCard } from "../shared/contracts";
import { A, shortDate, vnd } from "./theme";
import { BookLinesCard, DocumentCard } from "./DocumentCard";

/** Data the AI looked up, drawn from real numbers (never AI-written text). */
export function ResultCard({
  card,
  onPick,
}: {
  card: AgentCard;
  onPick?: (text: string) => void;
}) {
  // Vòng 16: AI hỏi lại khi chưa chắc; chạm một lựa chọn = gửi nguyên câu đó.
  if (card.type === "choices")
    return (
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 8,
          paddingLeft: 46,
        }}
        testID="ai-choices"
      >
        {card.options.map((o) => (
          <Pressable
            key={o}
            accessibilityRole="button"
            accessibilityLabel={o}
            disabled={!onPick}
            onPress={() => onPick?.(o)}
            style={({ pressed }) => ({
              borderRadius: 999,
              borderWidth: 1,
              borderColor: A.brand,
              backgroundColor: pressed ? A.tint : A.surface,
              paddingHorizontal: 14,
              paddingVertical: 9,
              minHeight: 40,
              justifyContent: "center",
            })}
          >
            <T style={{ color: A.brand, fontSize: 15 }}>{o}</T>
          </Pressable>
        ))}
      </View>
    );
  if (card.type === "plan") return <PlanCard plan={card.plan} />;
  if (
    card.type === "entries" ||
    card.type === "aging" ||
    card.type === "ranking" ||
    card.type === "compare" ||
    card.type === "forecast"
  )
    return <ReadCard card={card} />;
  if (card.type === "document") return <DocumentCard doc={card.doc} />;
  if (card.type === "book_lines") return <BookLinesCard lines={card.lines} />;
  if (card.type === "party") {
    const p = card.party;
    const supplier = p.role === "supplier";
    const Icon = supplier ? Store : UserRound;
    return (
      <View style={box}>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              backgroundColor: supplier ? A.outSoft : A.inSoft,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon size={20} color={supplier ? A.out : A.in} />
          </View>
          <View style={{ flex: 1 }}>
            <T weight="bold" style={{ fontSize: 16 }}>
              {p.name}
            </T>
            <T style={{ fontSize: 13, color: A.muted }}>
              {supplier ? "Nhà cung cấp" : "Khách hàng"}
              {p.phone ? ` · ${p.phone}` : ""}
            </T>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <T style={{ fontSize: 12, color: A.muted }}>
              {supplier ? "Cần trả" : "Chưa thu"}
            </T>
            <T
              weight="bold"
              style={{ fontSize: 18, color: supplier ? A.out : A.in }}
            >
              {vnd(p.balance)}
            </T>
          </View>
        </View>
        {!supplier && p.balance > 0 && p.risk.level !== "low" && (
          <T
            style={{
              fontSize: 13,
              lineHeight: 19,
              color: p.risk.level === "high" ? A.danger : A.warn,
              backgroundColor:
                p.risk.level === "high" ? A.dangerSoft : A.warnSoft,
              borderRadius: 10,
              padding: 8,
            }}
          >
            {p.risk.explanation}
          </T>
        )}
        {supplier && p.nextDue && (
          <T style={{ fontSize: 13, color: A.muted }}>
            Kỳ tới {shortDate(p.nextDue.dueDate)} · {vnd(p.nextDue.amount)}
          </T>
        )}
      </View>
    );
  }
  if (card.type === "due_list") {
    return (
      <View style={box}>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <CalendarClock size={18} color={A.brand} />
          <T weight="bold" style={{ fontSize: 15, flex: 1 }}>
            {card.title}
          </T>
        </View>
        {card.items.length === 0 && (
          <T style={{ color: A.muted, fontSize: 14 }}>Không có khoản nào.</T>
        )}
        {card.items.slice(0, 8).map((e) => (
          <View
            key={e.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              paddingVertical: 6,
              borderTopWidth: 1,
              borderColor: A.line,
            }}
          >
            <View
              style={{
                minWidth: 52,
                paddingVertical: 4,
                borderRadius: 8,
                backgroundColor:
                  e.status === "overdue"
                    ? A.dangerSoft
                    : e.status === "today"
                      ? A.tint
                      : "#F6F1F4",
                alignItems: "center",
              }}
            >
              <T
                weight="bold"
                style={{
                  fontSize: 13,
                  color: e.status === "overdue" ? A.danger : A.ink,
                }}
              >
                {e.status === "today" ? "Hôm nay" : shortDate(e.date)}
              </T>
            </View>
            <T numberOfLines={1} style={{ flex: 1, fontSize: 15 }}>
              {e.partyName}
            </T>
            <T
              weight="bold"
              style={{
                fontSize: 15,
                color: e.kind === "collect" ? A.in : A.out,
              }}
            >
              {e.kind === "collect" ? "+" : "−"}
              {vnd(e.amount)}
            </T>
          </View>
        ))}
        {card.items.length > 8 && (
          <T style={{ fontSize: 13, color: A.muted }}>
            +{card.items.length - 8} khoản khác
          </T>
        )}
      </View>
    );
  }
  if (card.type !== "totals") return null; // Lead supplies document/book renderers.
  return (
    <View style={box}>
      <T weight="bold" style={{ fontSize: 15 }}>
        {card.title}
      </T>
      {card.rows.map((r) => (
        <View
          key={r.label}
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            paddingVertical: 6,
            borderTopWidth: 1,
            borderColor: A.line,
          }}
        >
          <T style={{ fontSize: 15, color: A.muted, flex: 1 }}>{r.label}</T>
          <T
            weight="bold"
            style={{
              fontSize: 16,
              color: r.tone === "in" ? A.in : r.tone === "out" ? A.out : A.ink,
            }}
          >
            {vnd(r.amount)}
          </T>
        </View>
      ))}
    </View>
  );
}

const box = {
  backgroundColor: "white",
  borderRadius: 18,
  borderWidth: 1,
  borderColor: A.line,
  padding: 14,
  gap: 8,
};
