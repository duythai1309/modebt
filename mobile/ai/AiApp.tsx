import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Image as ImageIcon,
  MessageSquare,
  Menu,
  Mic,
  ScanText,
  SquarePen,
  Store,
  X,
} from "lucide-react-native";
import { T } from "../components/ui";
import { useLedger } from "../lib/state";
import { api } from "../lib/client";
import { useAgent, type AgentTurn } from "../lib/agent-state";
import { useVoiceCommand } from "../lib/useVoiceCommand";
import { ActionCard } from "./ActionCard";
import { ResultCard } from "./ResultCards";
import { InstallHint } from "./InstallHint";
import { Composer, VoiceOverlay } from "./Voice";
import { A, greeting, vnd } from "./theme";

/** Cột nội dung giữa màn hình khi mở trên máy tính. */
const COLUMN = 720;

/** Modebt AI: một màn hội thoại; trợ lý đọc sổ và chuẩn bị thao tác để xác nhận. */
export function AiApp() {
  const insets = useSafeAreaInsets();
  const { data } = useLedger();
  const agent = useAgent();
  const voice = useVoiceCommand();
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const turnY = useRef(new Map<string, number>());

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
  const newChat = () => {
    setDrawer(false);
    agent.reset();
  };

  return (
    <View style={{ flex: 1, backgroundColor: A.bg }}>
      <StatusBar style="dark" />
      <View
        style={{
          flex: 1,
          width: "100%",
          maxWidth: COLUMN,
          alignSelf: "center",
        }}
      >
        <TopBar
          top={insets.top}
          onMenu={() => setDrawer(true)}
          onNew={newChat}
          canReset={agent.turns.length > 0}
        />
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            ref={list}
            testID="ai-conversation"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: 18,
              paddingTop: 8,
              paddingBottom: 16,
              gap: 22,
              flexGrow: 1,
            }}
            onContentSizeChange={() => {
              if (agent.turns.length)
                list.current?.scrollToEnd({ animated: true });
            }}
          >
            {agent.turns.length === 0 ? (
              <Welcome
                onVoice={() => void startVoice()}
                onImage={(source) => void pickAndSend(source)}
              />
            ) : (
              agent.turns.map((t) => (
                <View
                  key={t.id}
                  onLayout={(e) =>
                    turnY.current.set(t.id, e.nativeEvent.layout.y)
                  }
                >
                  <Turn turn={t} />
                </View>
              ))
            )}
            {agent.busy && agent.turns.length > 0 && <Thinking />}
            {agent.error && (
              <T
                accessibilityRole="alert"
                style={{
                  color: A.danger,
                  backgroundColor: A.dangerSoft,
                  borderRadius: 14,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  fontSize: 15,
                  lineHeight: 22,
                }}
              >
                {agent.error}
              </T>
            )}
          </ScrollView>
          <Composer
            busy={agent.busy}
            onSend={(t) => say(t)}
            onMic={() => void startVoice()}
            onImage={(source) => void pickAndSend(source)}
          />
        </KeyboardAvoidingView>
      </View>

      <Drawer
        open={drawer}
        onClose={() => setDrawer(false)}
        onNew={newChat}
        shop={data?.shop.name ?? "Sổ của bạn"}
        totals={
          data
            ? {
                collect: data.reports.totalOutstanding,
                pay: data.reports.totalPayable,
              }
            : null
        }
        asked={agent.turns.filter(
          (t): t is Extract<AgentTurn, { role: "user" }> =>
            t.role === "user" && !!t.text,
        )}
        onJump={(id) => {
          setDrawer(false);
          const y = turnY.current.get(id);
          if (y !== undefined)
            list.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
        }}
      />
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

function TopBar({
  top,
  onMenu,
  onNew,
  canReset,
}: {
  top: number;
  onMenu: () => void;
  onNew: () => void;
  canReset: boolean;
}) {
  return (
    <View
      style={{
        paddingTop: top + 4,
        paddingHorizontal: 8,
        paddingBottom: 4,
        flexDirection: "row",
        alignItems: "center",
      }}
    >
      <IconButton label="Mở menu" onPress={onMenu}>
        <Menu size={22} color={A.ink} />
      </IconButton>
      <T
        weight="semi"
        accessibilityRole="header"
        style={{ flex: 1, textAlign: "center", fontSize: 16, color: A.ink }}
      >
        Modebt AI
      </T>
      <IconButton
        label="Cuộc trò chuyện mới"
        onPress={onNew}
        disabled={!canReset}
      >
        <SquarePen size={21} color={canReset ? A.ink : A.faint} />
      </IconButton>
    </View>
  );
}

function IconButton({
  label,
  onPress,
  disabled,
  children,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        minWidth: 48,
        minHeight: 48,
        flexShrink: 0,
        borderRadius: 24,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? A.pressed : "transparent",
      })}
    >
      {children}
    </Pressable>
  );
}

/** Ba chấm nhấp nháy nhẹ khi trợ lý đang xem sổ. */
function Thinking() {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(t, {
        toValue: 1,
        duration: 1100,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);
  return (
    <View
      testID="ai-thinking"
      accessibilityRole="progressbar"
      accessibilityLabel="Trợ lý đang xem sổ"
      style={{ flexDirection: "row", gap: 6, paddingVertical: 6 }}
    >
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: A.brand,
            opacity: t.interpolate({
              inputRange: [0, (i + 0.5) / 4, (i + 1.5) / 4, 1],
              outputRange: [0.25, 1, 0.25, 0.25],
            }),
          }}
        />
      ))}
    </View>
  );
}

function Turn({ turn }: { turn: AgentTurn }) {
  const agent = useAgent();
  if (turn.role === "user")
    return (
      <View
        style={{
          alignSelf: "flex-end",
          maxWidth: "85%",
          backgroundColor: A.userBubble,
          borderRadius: 20,
          paddingHorizontal: 14,
          paddingVertical: 10,
          gap: 6,
        }}
      >
        {turn.image ? (
          <Image
            source={{ uri: turn.image }}
            accessibilityLabel="Ảnh bạn đã gửi"
            resizeMode="cover"
            style={{ width: 200, height: 240, borderRadius: 14 }}
          />
        ) : null}
        {turn.text ? (
          <T style={{ fontSize: 16, lineHeight: 24, color: A.ink }}>
            {turn.text}
          </T>
        ) : null}
        {turn.source === "voice" && (
          <View style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
            <Mic size={12} color={A.muted} />
            <T style={{ color: A.muted, fontSize: 12 }}>bằng giọng nói</T>
          </View>
        )}
      </View>
    );
  const r = turn.response;
  return (
    <View style={{ gap: 12 }} testID="ai-reply">
      <T style={{ fontSize: 17, lineHeight: 27, color: A.ink }}>{r.reply}</T>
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
    </View>
  );
}

/** Màn trống: không gợi ý câu hỏi — chỉ làm nổi 2 tính năng AI chính: Giọng nói và Đọc ảnh (OCR). */
function Welcome({
  onVoice,
  onImage,
}: {
  onVoice: () => void;
  onImage: (source: "camera" | "library") => void;
}) {
  const { data, refresh } = useLedger();
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState("");
  const empty = !!data && !data.customers.length && !data.suppliers.length;
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        gap: 24,
        paddingVertical: 24,
      }}
    >
      <View style={{ alignItems: "center", gap: 8, paddingHorizontal: 8 }}>
        <T
          weight="semi"
          accessibilityRole="header"
          style={{
            fontSize: 28,
            lineHeight: 36,
            textAlign: "center",
            color: A.ink,
          }}
        >
          {greeting()}
          {data?.shop.name ? `, ${data.shop.name}` : ""}
        </T>
        <T
          style={{
            fontSize: 16,
            lineHeight: 24,
            textAlign: "center",
            color: A.muted,
          }}
        >
          Nói một câu hoặc chụp hoá đơn, trợ lý ghi sổ giúp bạn.
        </T>
      </View>

      <View testID="ai-features" style={{ gap: 12 }}>
        <FeatureCard
          testID="feature-voice"
          icon={Mic}
          title="Ghi sổ bằng giọng nói"
          body="Bấm và nói như bình thường, ví dụ “chị Lan mua chịu 200 nghìn”. Trợ lý hiểu tên, số tiền, ngày hẹn."
          cta="Bấm để nói"
          onPress={onVoice}
        />
        <FeatureCard
          testID="feature-ocr"
          icon={ScanText}
          title="Đọc hoá đơn bằng ảnh"
          body="Chụp hoá đơn, phiếu nhập hay trang sổ tay. Trợ lý đọc từng dòng và chuẩn bị sẵn để bạn xác nhận."
          cta="Chụp hoá đơn"
          onPress={() => onImage("camera")}
          secondary={{
            label: "Chọn ảnh có sẵn",
            onPress: () => onImage("library"),
          }}
        />
      </View>

      {empty ? (
        <View style={{ alignItems: "center", gap: 10 }}>
          <T
            style={{
              fontSize: 15,
              lineHeight: 22,
              color: A.muted,
              textAlign: "center",
            }}
          >
            Sổ đang trống. Có thể mở sổ mẫu để thử.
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
                paddingHorizontal: 20,
                borderRadius: 24,
                backgroundColor: A.ink,
                alignItems: "center",
                justifyContent: "center",
              },
              (pressed || seeding) && { opacity: 0.8 },
            ]}
          >
            <T weight="semi" style={{ color: "white", fontSize: 16 }}>
              {seeding ? "Đang mở sổ mẫu…" : "Xem thử với dữ liệu mẫu"}
            </T>
          </Pressable>
          {seedError ? (
            <T
              accessibilityRole="alert"
              style={{ color: A.danger, fontSize: 14 }}
            >
              {seedError}
            </T>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function FeatureCard({
  testID,
  icon: Icon,
  title,
  body,
  cta,
  onPress,
  secondary,
}: {
  testID: string;
  icon: typeof Mic;
  title: string;
  body: string;
  cta: string;
  onPress: () => void;
  secondary?: { label: string; onPress: () => void };
}) {
  return (
    <View
      testID={testID}
      style={{
        borderRadius: 22,
        backgroundColor: A.surface,
        borderWidth: 1,
        borderColor: A.line,
        padding: 18,
        gap: 14,
      }}
    >
      <View style={{ flexDirection: "row", gap: 14, alignItems: "flex-start" }}>
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 26,
            backgroundColor: A.tint,
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Icon size={26} color={A.brand} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <T
            weight="semi"
            accessibilityRole="header"
            style={{ fontSize: 18, lineHeight: 24, color: A.ink }}
          >
            {title}
          </T>
          <T style={{ fontSize: 14, lineHeight: 21, color: A.muted }}>
            {body}
          </T>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={cta}
          onPress={onPress}
          style={({ pressed }) => ({
            minHeight: 48,
            flexGrow: 1,
            paddingHorizontal: 18,
            borderRadius: 24,
            backgroundColor: A.brand,
            flexDirection: "row",
            gap: 8,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Icon size={18} color="white" />
          <T weight="semi" style={{ color: "white", fontSize: 16 }}>
            {cta}
          </T>
        </Pressable>
        {secondary && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={secondary.label}
            onPress={secondary.onPress}
            style={({ pressed }) => ({
              minHeight: 48,
              flexGrow: 1,
              paddingHorizontal: 18,
              borderRadius: 24,
              borderWidth: 1,
              borderColor: A.line,
              backgroundColor: pressed ? A.pressed : A.surface,
              flexDirection: "row",
              gap: 8,
              alignItems: "center",
              justifyContent: "center",
            })}
          >
            <ImageIcon size={18} color={A.ink} />
            <T weight="medium" style={{ color: A.ink, fontSize: 16 }}>
              {secondary.label}
            </T>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** Ngăn kéo bên trái: tiệm, cuộc trò chuyện mới, câu đã hỏi, cài app. */
function Drawer({
  open,
  onClose,
  onNew,
  shop,
  totals,
  asked,
  onJump,
}: {
  open: boolean;
  onClose: () => void;
  onNew: () => void;
  shop: string;
  totals: { collect: number; pay: number } | null;
  asked: { id: string; text?: string }[];
  onJump: (id: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [x] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (open)
      Animated.timing(x, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    else x.setValue(0);
  }, [open, x]);
  return (
    <Modal
      visible={open}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, flexDirection: "row" }}>
        <Animated.View
          testID="ai-drawer"
          accessibilityViewIsModal
          accessibilityLabel="Menu Modebt AI"
          style={{
            width: "84%",
            maxWidth: 340,
            backgroundColor: A.bg,
            paddingTop: insets.top + 8,
            paddingBottom: insets.bottom + 12,
            paddingHorizontal: 12,
            gap: 6,
            shadowColor: "#000",
            shadowOpacity: 0.15,
            shadowRadius: 24,
            transform: [
              {
                translateX: x.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-40, 0],
                }),
              },
            ],
            opacity: x,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingLeft: 6,
            }}
          >
            <T weight="semi" style={{ flex: 1, fontSize: 18 }}>
              Modebt AI
            </T>
            <IconButton label="Đóng menu" onPress={onClose}>
              <X size={22} color={A.ink} />
            </IconButton>
          </View>

          <DrawerRow
            icon={SquarePen}
            label="Cuộc trò chuyện mới"
            onPress={onNew}
          />

          <View
            style={{
              marginTop: 6,
              padding: 14,
              borderRadius: 16,
              backgroundColor: A.surface,
              gap: 6,
            }}
          >
            <View
              style={{ flexDirection: "row", gap: 8, alignItems: "center" }}
            >
              <Store size={18} color={A.muted} />
              <T
                weight="semi"
                numberOfLines={1}
                style={{ flex: 1, fontSize: 15 }}
              >
                {shop}
              </T>
            </View>
            {totals && (
              <T style={{ fontSize: 14, lineHeight: 21, color: A.muted }}>
                Chưa thu{" "}
                <T weight="semi" style={{ color: A.in, fontSize: 14 }}>
                  {vnd(totals.collect)}
                </T>
                {"  ·  "}Cần trả{" "}
                <T weight="semi" style={{ color: A.out, fontSize: 14 }}>
                  {vnd(totals.pay)}
                </T>
              </T>
            )}
          </View>

          {asked.length > 0 && (
            <View style={{ marginTop: 10, gap: 2, flexShrink: 1 }}>
              <T
                weight="semi"
                style={{ fontSize: 13, color: A.muted, paddingHorizontal: 10 }}
              >
                Đã hỏi trong cuộc này
              </T>
              <ScrollView style={{ flexGrow: 0 }}>
                {asked
                  .slice()
                  .reverse()
                  .slice(0, 8)
                  .map((t) => (
                    <DrawerRow
                      key={t.id}
                      icon={MessageSquare}
                      label={t.text ?? ""}
                      onPress={() => onJump(t.id)}
                    />
                  ))}
              </ScrollView>
            </View>
          )}

          <View style={{ flex: 1 }} />
          <InstallHint />
          <T
            style={{
              fontSize: 12,
              lineHeight: 18,
              color: A.faint,
              paddingHorizontal: 10,
            }}
          >
            Trợ lý chỉ ghi sổ khi bạn bấm Xác nhận.
          </T>
        </Animated.View>
        <Pressable
          accessibilityLabel="Đóng menu"
          onPress={onClose}
          style={{ flex: 1, backgroundColor: "rgba(31,26,29,0.3)" }}
        />
      </View>
    </Modal>
  );
}

function DrawerRow({
  icon: Icon,
  label,
  onPress,
}: {
  icon: typeof SquarePen;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48,
        borderRadius: 14,
        paddingHorizontal: 10,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: pressed ? A.pressed : "transparent",
      })}
    >
      <Icon size={19} color={A.ink} />
      <T numberOfLines={1} style={{ flex: 1, fontSize: 15 }}>
        {label}
      </T>
    </Pressable>
  );
}
