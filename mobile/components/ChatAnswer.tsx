import { View, Pressable, StyleSheet } from "react-native";
import { router } from "expo-router";
import { T, C, Btn } from "./ui";
import { Hero, Cashflow } from "./r3";
import { useLedger } from "../lib/state";
import { chatRoute, CHAT_NOTE, type ChatTurn } from "../lib/chat";
import { formatVnd } from "../lib/format";
export function ChatChip({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minWidth: 44,
        minHeight: 44,
        borderRadius: 13,
        borderWidth: 1,
        borderColor: "#D8BBCC",
        backgroundColor: pressed ? "#F8E6F0" : "white",
        paddingHorizontal: 12,
        paddingVertical: 10,
        opacity: disabled ? 0.5 : 1,
        justifyContent: "center",
      })}
    >
      <T weight="medium" style={{ color: C.brand }}>
        {label}
      </T>
    </Pressable>
  );
}
export function ChatAnswer({
  turn,
  onAsk,
  disabled,
}: {
  turn: ChatTurn;
  onAsk: (text: string) => void;
  disabled: boolean;
}) {
  const { canWrite, setBuy } = useLedger();
  const r = turn.response;
  if (!r) return null;
  return (
    <View style={styles.assistant} testID={`chat-answer-${turn.id}`}>
      <T selectable style={{ lineHeight: 25 }}>
        {r.answer}
      </T>
      {r.askBuy && (
        <View testID="chat-buy-card" style={{ marginTop: 14, gap: 12 }}>
          <Hero label="Ước tính theo sổ hôm nay" value={r.askBuy.headline} />
          <T weight="bold" style={{ fontSize: 20 }}>
            Ba số cần nhìn
          </T>
          {r.askBuy.reasons.map((reason, i) => (
            <T
              key={i}
              style={{
                paddingBottom: 10,
                borderBottomWidth: 1,
                borderColor: C.line,
              }}
            >
              {reason}
            </T>
          ))}
          <T>
            Khoản nhập trước gợi ý:{" "}
            {r.askBuy.suggestedAmount === null
              ? "Chưa rõ"
              : formatVnd(r.askBuy.suggestedAmount)}
            . Anh/chị kiểm tra lại trước khi quyết định.
          </T>
          <Cashflow days={r.askBuy.cashflow} />
          {r.askBuy.paylaterSuggested && (
            <View
              style={{ padding: 12, borderRadius: 16, backgroundColor: C.tint }}
            >
              <T weight="bold">Cân nhắc cho đợt sau</T>
              <T>Chỉ cân nhắc trả sau khi chắc mình trả đúng hạn.</T>
              <Btn
                tone="outline"
                onPress={() => {
                  setBuy(r.askBuy);
                  router.push("/paylater");
                }}
              >
                Cân nhắc trả sau
              </Btn>
            </View>
          )}
        </View>
      )}
      <View style={{ gap: 8, marginTop: 12 }}>
        {r.links.map((link, i) => {
          const href = chatRoute(link.href, canWrite);
          return href ? (
            <ChatChip
              key={`${link.href}-${i}`}
              label={link.label}
              onPress={() => router.push(href)}
            />
          ) : null;
        })}
      </View>
      <T style={{ color: "#755368", marginTop: 14 }}>{CHAT_NOTE}</T>
      {r.suggestions.length > 0 && (
        <View style={{ gap: 8, marginTop: 14 }}>
          <T weight="semi">Anh/chị có thể hỏi tiếp</T>
          {r.suggestions.slice(0, 3).map((q, i) => (
            <ChatChip
              key={i}
              label={q}
              disabled={disabled}
              onPress={() => onAsk(q)}
            />
          ))}
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  assistant: {
    alignSelf: "flex-start",
    width: "96%",
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 22,
    borderTopLeftRadius: 5,
    padding: 16,
  },
});
