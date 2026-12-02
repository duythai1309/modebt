import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import {
  Camera,
  ChevronRight,
  Mic,
  RotateCcw,
  Sparkles,
} from "lucide-react-native";
import { T } from "../components/ui";
import { useLedger } from "../lib/state";
import { api } from "../lib/client";
import { useAgent, type AgentTurn } from "../lib/agent-state";
import { useVoiceCommand } from "../lib/useVoiceCommand";
import type { TodoResponse } from "../shared/contracts";
import { ActionCard } from "./ActionCard";
import { ResultCard } from "./ResultCards";
import { InstallHint } from "./InstallHint";
import { Composer, VoiceOverlay } from "./Voice";
import { A, EXAMPLES, vnd } from "./theme";

/** Modebt AI: one conversation screen where the assistant reads the ledger and proposes writes. */
export function AiApp() {
  const insets = useSafeAreaInsets();
  const { data } = useLedger();
  const agent = useAgent();
  const voice = useVoiceCommand();
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);

  const say = useCallback(
    (text: string, source: "text" | "voice" = "text") =>
      void agent.send(text, source),
    [agent],
  );
  const startVoice = async () => {
    setVoiceError(null);
    setVoiceOpen(true);
    try {
      await voice.start();
    } catch (e) {
      setVoiceError(e instanceof Error ? e.message : "Chưa bật được micro.");
    }
  };
  const finishVoice = async () => {
    if (voice.state === "error" || voiceError) {
      setVoiceOpen(false);
      return;
    }
    try {
      const text = (await voice.stop()).trim();
      setVoiceOpen(false);
      if (text) say(text, "voice");
    } catch (e) {
      setVoiceError(
        e instanceof Error ? e.message : "Chưa nhận diện được giọng nói.",
      );
    }
  };
  const pickAndSend = async (source: "camera" | "library") => {
    const uri = await agent.pickImage(source);
    if (uri) void agent.sendImage(uri);
  };
  const cancelVoice = () => {
    void voice.stop().catch(() => undefined);
    setVoiceOpen(false);
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: A.bg,
        maxWidth: 520,
        width: "100%",
        alignSelf: "center",
      }}
    >
      <StatusBar style="dark" />
      <View
        style={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 16,
          paddingBottom: 10,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          backgroundColor: "white",
          borderBottomWidth: 1,
          borderColor: A.line,
        }}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            backgroundColor: A.brand,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Sparkles size={20} color="white" />
        </View>
        <View style={{ flex: 1 }}>
          <T weight="bold" style={{ fontSize: 17, lineHeight: 22 }}>
            Modebt AI
          </T>
          <T
            numberOfLines={1}
            style={{ fontSize: 13, lineHeight: 17, color: A.muted }}
          >
            {data?.shop.name ?? "Sổ của bạn"}
            {data
              ? ` · chưa thu ${vnd(data.reports.totalOutstanding)} · cần trả ${vnd(data.reports.totalPayable)}`
              : ""}
          </T>
        </View>
        {agent.turns.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cuộc trò chuyện mới"
            onPress={agent.reset}
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: A.tint,
            }}
          >
            <RotateCcw size={20} color={A.brand} />
          </Pressable>
        )}
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          ref={list}
          testID="ai-conversation"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 14, flexGrow: 1 }}
          onContentSizeChange={() => {
            if (agent.turns.length)
              list.current?.scrollToEnd({ animated: true });
          }}
        >
          {agent.turns.length === 0 ? (
            <Welcome onPick={say} onImage={pickAndSend} />
          ) : (
            agent.turns.map((t) => <Turn key={t.id} turn={t} onPick={say} />)
          )}
          {agent.busy && (
            <View
              style={{
                flexDirection: "row",
                gap: 8,
                alignItems: "center",
                alignSelf: "flex-start",
              }}
            >
              <Avatar />
              <View
                style={{
                  backgroundColor: "white",
                  borderRadius: 16,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  flexDirection: "row",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <ActivityIndicator color={A.brand} />
                <T style={{ color: A.muted }}>Đang xem sổ…</T>
              </View>
            </View>
          )}
          {agent.error && (
            <T
              style={{
                color: A.danger,
                backgroundColor: A.dangerSoft,
                borderRadius: 12,
                padding: 10,
              }}
            >
              {agent.error}
            </T>
          )}
        </ScrollView>
        <View
          style={{ paddingBottom: insets.bottom, backgroundColor: "white" }}
        >
          <Composer
            busy={agent.busy}
            onSend={(t) => say(t)}
            onMic={() => void startVoice()}
            onImage={(source) => void pickAndSend(source)}
          />
        </View>
      </KeyboardAvoidingView>

      <VoiceOverlay
        visible={voiceOpen}
        state={voiceError ? "error" : voice.state}
        level={voice.level}
        error={voiceError}
        onDone={() => void finishVoice()}
        onCancel={cancelVoice}
      />
    </View>
  );
}

function Avatar() {
  return (
    <View
      style={{
        width: 32,
        height: 32,
        borderRadius: 10,
        backgroundColor: A.brand,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Sparkles size={16} color="white" />
    </View>
  );
}

function Turn({
  turn,
  onPick,
}: {
  turn: AgentTurn;
  onPick: (q: string) => void;
}) {
  const agent = useAgent();
  if (turn.role === "user")
    return (
      <View
        style={{
          alignSelf: "flex-end",
          maxWidth: "86%",
          backgroundColor: A.brand,
          borderRadius: 18,
          borderBottomRightRadius: 6,
          paddingHorizontal: 14,
          paddingVertical: 10,
        }}
      >
        {turn.image ? (
          <Image
            source={{ uri: turn.image }}
            accessibilityLabel="Ảnh bạn đã gửi"
            resizeMode="cover"
            style={{
              width: 200,
              height: 240,
              borderRadius: 12,
              marginBottom: turn.text ? 6 : 0,
            }}
          />
        ) : null}
        {turn.text ? (
          <T style={{ color: "white", fontSize: 16, lineHeight: 23 }}>
            {turn.text}
          </T>
        ) : null}
        {turn.source === "voice" && (
          <View
            style={{
              flexDirection: "row",
              gap: 4,
              alignItems: "center",
              marginTop: 2,
            }}
          >
            <Mic size={12} color="#FBD3E8" />
            <T style={{ color: "#FBD3E8", fontSize: 12 }}>bằng giọng nói</T>
          </View>
        )}
      </View>
    );
  const r = turn.response;
  return (
    <View style={{ gap: 10 }} testID="ai-reply">
      <View
        style={{
          flexDirection: "row",
          gap: 8,
          alignItems: "flex-start",
          maxWidth: "92%",
        }}
      >
        <Avatar />
        <View
          style={{
            flex: 1,
            backgroundColor: "white",
            borderRadius: 18,
            borderTopLeftRadius: 6,
            borderWidth: 1,
            borderColor: A.line,
            paddingHorizontal: 14,
            paddingVertical: 10,
          }}
        >
          <T style={{ fontSize: 16, lineHeight: 23 }}>{r.reply}</T>
        </View>
      </View>
      {r.cards.map((c, i) => (
        <ResultCard key={i} card={c} />
      ))}
      {r.actions.map((a) => (
        <ActionCard
          key={a.id}
          action={a}
          state={agent.actionState(a.id)}
          onEdit={(patch) => agent.edit(a.id, patch)}
          onConfirm={() => void agent.confirm(a.id)}
          onCancel={() => void agent.cancel(a.id)}
          onUndo={() => void agent.undo(a.id)}
        />
      ))}
      {r.suggestions.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {r.suggestions.map((s) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              accessibilityLabel={s}
              onPress={() => onPick(s)}
              style={({ pressed }) => [
                chip,
                pressed && { backgroundColor: A.tint },
              ]}
            >
              <T weight="semi" style={{ color: A.brand, fontSize: 14 }}>
                {s}
              </T>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function Welcome({
  onPick,
  onImage,
}: {
  onPick: (q: string) => void;
  onImage: (source: "camera" | "library") => void;
}) {
  const { data, refresh } = useLedger();
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState("");
  const empty = !!data && !data.customers.length && !data.suppliers.length;
  const [todos, setTodos] = useState<TodoResponse | null>(null);
  useEffect(() => {
    let live = true;
    api
      .getTodos()
      .then((t) => live && setTodos(t))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [data]);
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hour12: false,
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(new Date()),
  );
  const hello =
    hour < 11
      ? "Chào buổi sáng"
      : hour < 14
        ? "Chào buổi trưa"
        : hour < 18
          ? "Chào buổi chiều"
          : "Chào buổi tối";
  return (
    <View style={{ gap: 16 }}>
      <LinearGradient
        colors={[A.brandDeep, A.brand]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: 24, padding: 18, gap: 8 }}
      >
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Sparkles size={18} color="#FFD6EB" />
          <T
            weight="bold"
            style={{ color: "#FFD6EB", fontSize: 13, letterSpacing: 0.6 }}
          >
            TRỢ LÝ SỔ BÁN HÀNG
          </T>
        </View>
        <T
          weight="bold"
          style={{ color: "white", fontSize: 24, lineHeight: 31 }}
        >
          {hello}! Hôm nay em giúp gì?
        </T>
        <T style={{ color: "#FBE5F0", fontSize: 15, lineHeight: 22 }}>
          Bấm mic và nói như khi bán hàng. Em tra sổ, chuẩn bị sẵn thao tác —
          anh/chị chỉ cần xác nhận.
        </T>
      </LinearGradient>

      <InstallHint />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Chụp hoá đơn hoặc trang sổ"
        onPress={() => onImage("camera")}
        style={({ pressed }) => [
          {
            minHeight: 72,
            borderRadius: 18,
            borderWidth: 1.5,
            borderStyle: "dashed",
            borderColor: "#E2A9C9",
            backgroundColor: pressed ? A.tint : "white",
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingHorizontal: 14,
            paddingVertical: 12,
          },
        ]}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            backgroundColor: A.tint,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Camera size={22} color={A.brand} />
        </View>
        <View style={{ flex: 1 }}>
          <T weight="bold" style={{ fontSize: 16 }}>
            Chụp hoá đơn / trang sổ
          </T>
          <T style={{ fontSize: 13, lineHeight: 18, color: A.muted }}>
            Em đọc số hoá đơn, bên bán, dòng hàng, thuế, tổng tiền và đối chiếu
            giúp.
          </T>
        </View>
        <ChevronRight size={18} color={A.brand} />
      </Pressable>

      {empty && (
        <View
          style={{
            backgroundColor: "white",
            borderRadius: 18,
            borderWidth: 1,
            borderColor: A.line,
            padding: 16,
            gap: 10,
          }}
        >
          <T weight="bold" style={{ fontSize: 17 }}>
            Sổ đang trống
          </T>
          <T style={{ fontSize: 15, lineHeight: 22, color: A.muted }}>
            Cứ nói như bình thường, trợ lý sẽ hỏi để thêm khách mới. Hoặc mở sổ
            mẫu để thử ngay.
          </T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Xem thử với dữ liệu mẫu"
            disabled={seeding}
            onPress={async () => {
              setSeeding(true);
              setSeedError("");
              try {
                await api.seedDemo();
                await refresh();
              } catch (e) {
                setSeedError(
                  e instanceof Error ? e.message : "Chưa mở được sổ mẫu.",
                );
              } finally {
                setSeeding(false);
              }
            }}
            style={({ pressed }) => [
              {
                minHeight: 48,
                borderRadius: 14,
                backgroundColor: A.brand,
                alignItems: "center",
                justifyContent: "center",
              },
              (pressed || seeding) && { opacity: 0.8 },
            ]}
          >
            <T weight="bold" style={{ color: "white" }}>
              {seeding ? "Đang mở sổ mẫu…" : "Xem thử với dữ liệu mẫu"}
            </T>
          </Pressable>
          {seedError ? (
            <T style={{ color: A.danger, fontSize: 14 }}>{seedError}</T>
          ) : null}
        </View>
      )}

      {todos && todos.items.length > 0 && (
        <View style={{ gap: 8 }}>
          <T weight="bold" style={{ fontSize: 17 }}>
            Việc nên làm hôm nay
          </T>
          {todos.items.slice(0, 3).map((t) => (
            <Pressable
              key={t.id}
              accessibilityRole="button"
              accessibilityLabel={t.title}
              onPress={() => onPick(t.title)}
              style={({ pressed }) => [
                {
                  minHeight: 60,
                  borderRadius: 16,
                  backgroundColor: "white",
                  borderWidth: 1,
                  borderColor: A.line,
                  borderLeftWidth: 4,
                  borderLeftColor:
                    t.priority === "high"
                      ? A.danger
                      : t.priority === "medium"
                        ? A.warn
                        : A.line,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                },
                pressed && { backgroundColor: A.tint },
              ]}
            >
              <View style={{ flex: 1 }}>
                <T weight="bold" style={{ fontSize: 15, lineHeight: 21 }}>
                  {t.title}
                </T>
                <T numberOfLines={1} style={{ fontSize: 13, color: A.muted }}>
                  {t.reason}
                </T>
              </View>
              <T weight="bold" style={{ color: A.brand, fontSize: 13 }}>
                Làm giúp
              </T>
              <ChevronRight size={16} color={A.brand} />
            </Pressable>
          ))}
        </View>
      )}

      {EXAMPLES.map((g) => (
        <View key={g.group} style={{ gap: 8 }}>
          <T
            weight="bold"
            style={{ fontSize: 14, color: A.muted, letterSpacing: 0.4 }}
          >
            {g.group.toUpperCase()}
          </T>
          {g.items.map((q) => (
            <Pressable
              key={q}
              accessibilityRole="button"
              accessibilityLabel={q}
              onPress={() => onPick(q)}
              style={({ pressed }) => [
                {
                  minHeight: 48,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: "#EBCFE0",
                  backgroundColor: "white",
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  justifyContent: "center",
                },
                pressed && { backgroundColor: A.tint },
              ]}
            >
              <T style={{ fontSize: 15, lineHeight: 21 }}>“{q}”</T>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

const chip = {
  minHeight: 44,
  paddingHorizontal: 14,
  borderRadius: 999,
  borderWidth: 1,
  borderColor: "#EBCFE0",
  backgroundColor: "white",
  justifyContent: "center" as const,
};
