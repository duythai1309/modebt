import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  View,
  Keyboard,
  Platform,
  TouchableWithoutFeedback,
  ScrollView,
  TextInput,
  Pressable,
  ActivityIndicator,
  AccessibilityInfo,
  StyleSheet,
} from "react-native";
import { router } from "expo-router";
import { Mic, SendHorizontal } from "lucide-react-native";
import { T, Title, Btn, C, font, ErrorNote, s } from "../../components/ui";
import { ChatAnswer, ChatChip } from "../../components/ChatAnswer";
import { CHAT_PROMPTS, CHAT_NOTE } from "../../lib/chat";
import { useChat } from "../../lib/chat-state";
import { useLedger } from "../../lib/state";
export default function Ask() {
  const { session, state } = useChat();
  const { setBuy } = useLedger();
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const [height, setHeight] = useState(48);
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (live) setReduceMotion(v);
    });
    const listener = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion,
    );
    return () => {
      live = false;
      listener.remove();
    };
  }, []);
  function send(text: string) {
    if (session.send(text)) {
      Keyboard.dismiss();
      setHeight(48);
    }
  }
  // The root shell's KeyboardAvoidingView shrinks this flex layout on iOS.
  // Keep the composer outside the scrolling list and above the bottom tabs.
  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
    <View style={{ flex: 1, minHeight: 0, backgroundColor: C.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 6 }}>
        <View style={[s.row, { justifyContent: "space-between" }]}>
          <Title title="Hỏi AI" />
          <Btn
            tone="outline"
            onPress={() => {
              Keyboard.dismiss();
              session.clear();
              setBuy(null);
              setHeight(48);
            }}
          >
            Cuộc hỏi mới
          </Btn>
        </View>
      </View>
      <ScrollView
        ref={list}
        testID="chat-list"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        onScrollBeginDrag={Keyboard.dismiss}
        contentContainerStyle={{
          padding: 16,
          paddingTop: 4,
          gap: 16,
          flexGrow: 1,
        }}
        onContentSizeChange={() =>
          list.current?.scrollToEnd({ animated: !reduceMotion })
        }
        style={{ flex: 1, minHeight: 0 }}
      >
        {state.turns.length === 0 ? (
          <View style={{ gap: 12 }}>
            <T weight="bold" style={{ fontSize: 23, lineHeight: 31 }}>
              Mình có thể giúp anh/chị xem sổ.
            </T>
            <T>
              Hỏi về khách, nhà cung cấp, tiền đang có hoặc lời lỗ của cửa hàng.
            </T>
            <View testID="chat-prompts" style={{ gap: 10, marginTop: 8 }}>
              {CHAT_PROMPTS.map((q) => (
                <ChatChip key={q} label={q} onPress={() => send(q)} />
              ))}
            </View>
            <T style={{ color: "#755368", marginTop: 10 }}>{CHAT_NOTE}</T>
          </View>
        ) : (
          state.turns.map((turn) => (
            <View
              key={turn.id}
              testID={`chat-turn-${turn.id}`}
              style={{ gap: 12 }}
            >
              <View style={styles.user}>
                <T selectable style={{ color: "white", lineHeight: 25 }}>
                  {turn.question}
                </T>
              </View>
              {turn.status === "done" ? (
                <ChatAnswer turn={turn} onAsk={send} disabled={state.busy} />
              ) : turn.status === "pending" ? (
                <View style={styles.waiting} accessibilityLiveRegion="polite">
                  <ActivityIndicator color={C.brand} />
                  <T>AI đang trả lời…</T>
                </View>
              ) : (
                <View style={styles.failed}>
                  <ErrorNote
                    text={turn.error ?? "Chưa trả lời được. Bạn thử lại nhé."}
                  />
                  <Btn
                    tone="outline"
                    disabled={state.busy}
                    onPress={() => session.retry(turn.id)}
                  >
                    Thử lại
                  </Btn>
                </View>
              )}
            </View>
          ))
        )}
      </ScrollView>
      <View testID="chat-composer" style={styles.composer}>
        <TextInput
          accessibilityLabel="Câu hỏi cho AI"
          placeholder="Anh/chị muốn hỏi điều gì?"
          placeholderTextColor="#786C74"
          value={state.input}
          onChangeText={session.setInput}
          maxLength={1000}
          multiline
          returnKeyType="send"
          submitBehavior="submit"
          onSubmitEditing={() => send(state.input)}
          onContentSizeChange={(e) =>
            setHeight(
              Math.max(
                48,
                Math.min(
                  112,
                  state.input ? e.nativeEvent.contentSize.height : 48,
                ),
              ),
            )
          }
          style={[styles.input, { height }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hỏi bằng giọng nói"
          disabled={state.busy}
          onPress={() =>
            router.push({ pathname: "/listening", params: { mode: "ask" } })
          }
          style={[styles.action, { opacity: state.busy ? 0.5 : 1 }]}
        >
          <Mic size={22} color={C.brand} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Gửi câu hỏi"
          disabled={state.busy || !state.input.trim()}
          onPress={() => send(state.input)}
          style={[
            styles.action,
            {
              backgroundColor: C.brand,
              opacity: state.busy || !state.input.trim() ? 0.5 : 1,
            },
          ]}
        >
          <SendHorizontal size={21} color="white" />
        </Pressable>
      </View>
    </View>
    </TouchableWithoutFeedback>
  );
}
const styles = StyleSheet.create({
  user: {
    alignSelf: "flex-end",
    maxWidth: "91%",
    backgroundColor: C.brand,
    borderRadius: 22,
    borderTopRightRadius: 5,
    padding: 14,
  },
  waiting: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 18,
    padding: 16,
    backgroundColor: "white",
  },
  failed: {
    backgroundColor: "white",
    borderColor: "#F0B3A4",
    borderWidth: 1,
    padding: 12,
    borderRadius: 18,
  },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "white",
    borderTopWidth: 1,
    borderColor: C.line,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#BDA7B5",
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 24,
    color: C.ink,
    backgroundColor: "#FAF7F9",
  },
  action: {
    width: 44,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
});
