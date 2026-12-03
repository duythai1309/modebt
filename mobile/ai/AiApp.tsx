import { AccountAccess } from "./AccountAccess";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  BellRing,
  CalendarClock,
  LayoutDashboard,
  MessageSquare,
  Menu,
  Mic,
  ScanText,
  Settings2,
  Sparkles,
  SquarePen,
  Truck,
  UsersRound,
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
import { Thinking } from "./Thinking";
import { A, greeting } from "./theme";

// Hình Moni (MoMo) cho avatar câu trả lời + sticker cuối câu trả lời; người dùng đồng ý dùng cho bản dự thi MoMo.
// Bản đang nghĩ nằm trong Thinking.tsx.
const MONI = require("../assets/ai/moni.png");
// Ngôi sao Modebt AI (Codex, track-b 7622dc7): chỉ ở màn trống, GIF nhún lên xuống; ảnh tĩnh khi giảm chuyển động.
const SPARKLE = require("../assets/ai/sparkle.gif");
const SPARKLE_STILL = require("../assets/ai/sparkle.png");

/** Cột nội dung giữa màn hình khi mở trên máy tính. */
const COLUMN = 720;
/** Màn rộng (máy tính): thanh bên cố định như bản web, cột chat rộng hơn. */
const WIDE = 1024;
const WIDE_COLUMN = 880;
/** Màu thanh bên của bản web (--sidebar trong app/globals.css). */
const SIDEBAR = "#321a2d";

/** Modebt AI: một màn hội thoại; trợ lý đọc sổ và chuẩn bị thao tác để xác nhận. */
export function AiApp() {
  const insets = useSafeAreaInsets();
  const agent = useAgent();
  const voice = useVoiceCommand();
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const turnY = useRef(new Map<string, number>());
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= WIDE;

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

  const asked = agent.turns.filter(
    (t): t is Extract<AgentTurn, { role: "user" }> =>
      t.role === "user" && !!t.text,
  );
  const jumpTo = (id: string) => {
    setDrawer(false);
    const y = turnY.current.get(id);
    if (y !== undefined)
      list.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: A.bg,
        flexDirection: wide ? "row" : "column",
      }}
    >
      <StatusBar style="dark" />
      {wide && (
        <WebSidebar
          onNew={newChat}
          canReset={agent.turns.length > 0}
          asked={asked}
          onJump={jumpTo}
        />
      )}
      <View
        style={{
          flex: 1,
          width: "100%",
          maxWidth: wide ? WIDE_COLUMN : COLUMN,
          alignSelf: wide ? "stretch" : "center",
          marginHorizontal: wide ? "auto" : undefined,
        }}
      >
        {wide ? (
          <WideHeader />
        ) : (
          <TopBar
            top={insets.top}
            onMenu={() => setDrawer(true)}
            onNew={newChat}
            canReset={agent.turns.length > 0}
          />
        )}
        <AccountAccess />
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
                wide={wide}
                onVoice={() => void startVoice()}
                onImage={(source) => void pickAndSend(source)}
                onAsk={(q) => say(q)}
              />
            ) : (
              agent.turns.map((t, index) => (
                <View
                  key={t.id}
                  onLayout={(e) =>
                    turnY.current.set(t.id, e.nativeEvent.layout.y)
                  }
                >
                  {t.createdAt &&
                  (index === 0 ||
                    new Date(t.createdAt).toLocaleDateString("vi-VN", {
                      timeZone: "Asia/Ho_Chi_Minh",
                    }) !==
                      new Date(
                        agent.turns[index - 1].createdAt ?? t.createdAt,
                      ).toLocaleDateString("vi-VN", {
                        timeZone: "Asia/Ho_Chi_Minh",
                      })) ? (
                    <T
                      testID="chat-date-divider"
                      style={{
                        textAlign: "center",
                        fontSize: 12,
                        color: A.muted,
                        marginBottom: 12,
                      }}
                    >
                      {new Date(t.createdAt).toLocaleDateString("vi-VN", {
                        timeZone: "Asia/Ho_Chi_Minh",
                      })}
                    </T>
                  ) : null}
                  <Turn
                    turn={t}
                    last={index === agent.turns.length - 1 && !agent.busy}
                  />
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
        open={drawer && !wide}
        onClose={() => setDrawer(false)}
        onNew={newChat}
        asked={asked}
        onJump={jumpTo}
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

/** Mascot đang suy nghĩ khi trợ lý đang xem sổ. */
function Turn({ turn, last = false }: { turn: AgentTurn; last?: boolean }) {
  const agent = useAgent();
  if (turn.role === "user")
    return (
      <View
        testID="ai-user-turn"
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
      <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
        <Image
          source={MONI}
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={{ width: 36, height: 36, marginTop: -2, flexShrink: 0 }}
          resizeMode="contain"
        />
        <T style={{ flex: 1, fontSize: 17, lineHeight: 27, color: A.ink }}>
          {r.reply}
        </T>
      </View>
      {r.cards.map((c, i) => (
        <ResultCard
          key={i}
          card={c}
          onPick={(text) => void agent.send(text, "text")}
        />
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
      {last ? <MoniSticker /> : null}
      {last && r.suggestions?.length ? (
        <Suggestions
          items={r.suggestions.slice(0, 3)}
          onPick={(text) => void agent.send(text, "text")}
        />
      ) : null}
    </View>
  );
}

/** Sticker Moni lớn dưới câu trả lời cuối (như Moni): nảy nhẹ một lần, đứng yên khi giảm chuyển động. */
function MoniSticker() {
  const [rise] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (!live) return;
        if (reduce) return rise.setValue(1);
        Animated.spring(rise, {
          toValue: 1,
          friction: 5,
          tension: 80,
          useNativeDriver: Platform.OS !== "web",
        }).start();
      })
      .catch(() => rise.setValue(1));
    return () => {
      live = false;
    };
  }, [rise]);
  return (
    <Animated.Image
      testID="ai-moni-sticker"
      source={MONI}
      accessibilityElementsHidden
      importantForAccessibility="no"
      resizeMode="contain"
      style={{
        width: 120,
        height: 120,
        marginLeft: 24,
        opacity: rise,
        transform: [
          {
            scale: rise.interpolate({
              inputRange: [0, 1],
              outputRange: [0.6, 1],
            }),
          },
        ],
      }}
    />
  );
}

/** Gợi ý hỏi tiếp kiểu Moni: pill trắng chữ xanh, canh phải; chỉ dưới câu trả lời cuối. */
function Suggestions({
  items,
  onPick,
}: {
  items: string[];
  onPick: (text: string) => void;
}) {
  return (
    <View
      testID="ai-suggestions"
      style={{ alignItems: "flex-end", gap: 8, marginTop: 4 }}
    >
      {items.map((s) => (
        <Pressable
          key={s}
          testID="ai-suggestion"
          accessibilityRole="button"
          accessibilityLabel={`Hỏi tiếp: ${s}`}
          onPress={() => onPick(s)}
          style={({ pressed }) => ({
            maxWidth: "85%",
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: 16,
            paddingVertical: 10,
            borderRadius: 22,
            backgroundColor: pressed ? A.outSoft : A.surface,
            borderWidth: 1,
            borderColor: A.line,
          })}
        >
          <T style={{ fontSize: 16, lineHeight: 22, color: A.out }}>{s}</T>
        </Pressable>
      ))}
    </View>
  );
}

/** Màn trống: không gợi ý câu hỏi — chỉ làm nổi 2 tính năng AI chính: Giọng nói và Đọc ảnh (OCR). */
function Welcome({
  wide = false,
  onVoice,
  onImage,
  onAsk,
}: {
  wide?: boolean;
  onVoice: () => void;
  onImage: (source: "camera" | "library") => void;
  onAsk?: (question: string) => void;
}) {
  const { data, refresh } = useLedger();
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState("");
  const empty = !!data && !data.customers.length && !data.suppliers.length;
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => live && setReduceMotion(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion,
    );
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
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
        <Image
          testID="ai-mascot"
          source={reduceMotion ? SPARKLE_STILL : SPARKLE}
          accessibilityLabel="Mascot trợ lý Modebt"
          style={wide ? { width: 112, height: 112 } : { width: 96, height: 96 }}
          resizeMode="contain"
        />
        <T
          weight="semi"
          accessibilityRole="header"
          style={{
            fontSize: wide ? 38 : 28,
            lineHeight: wide ? 48 : 36,
            textAlign: "center",
            color: A.ink,
          }}
        >
          {greeting()}
        </T>
        <T
          style={{
            fontSize: wide ? 19 : 16,
            lineHeight: wide ? 28 : 24,
            textAlign: "center",
            color: A.muted,
          }}
        >
          Nói một câu hoặc chụp hoá đơn, trợ lý ghi sổ giúp bạn.
        </T>
      </View>

      <View
        testID="ai-features"
        style={{
          flexDirection: "row",
          flexWrap: wide ? "wrap" : "nowrap",
          gap: wide ? 14 : 10,
        }}
      >
        <FeatureTile
          wide={wide}
          testID="feature-voice"
          icon={Mic}
          title="Nói để ghi sổ"
          hint="Bấm rồi nói"
          onPress={onVoice}
        />
        <FeatureTile
          wide={wide}
          testID="feature-ocr"
          icon={ScanText}
          title="Chụp hoá đơn"
          hint="AI đọc từng dòng"
          onPress={() => onImage("library")}
        />
        {wide && onAsk ? (
          <>
            <FeatureTile
              wide
              testID="feature-remind"
              icon={BellRing}
              title="Hôm nay nên nhắc ai trả tiền?"
              hint="Hỏi trợ lý ngay"
              onPress={() => onAsk("Hôm nay nên nhắc ai trả tiền?")}
            />
            <FeatureTile
              wide
              testID="feature-due"
              icon={CalendarClock}
              title="Tuần này tiệm phải trả ai?"
              hint="Hỏi trợ lý ngay"
              onPress={() =>
                onAsk("Tuần này tiệm phải trả nhà cung cấp nào, bao nhiêu?")
              }
            />
          </>
        ) : null}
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

/** Ô nhỏ, viền mảnh: gợi ý 2 tính năng AI mà không lấn át màn hình. */
function FeatureTile({
  testID,
  icon: Icon,
  title,
  hint,
  onPress,
  wide = false,
}: {
  testID: string;
  icon: typeof Mic;
  title: string;
  hint: string;
  onPress: () => void;
  wide?: boolean;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        flexBasis: wide ? "45%" : undefined,
        minHeight: wide ? 84 : 56,
        borderRadius: wide ? 18 : 16,
        borderWidth: 1,
        borderColor: A.line,
        backgroundColor: pressed ? A.pressed : A.surface,
        paddingHorizontal: wide ? 18 : 12,
        paddingVertical: wide ? 14 : 10,
        flexDirection: "row",
        alignItems: "center",
        gap: wide ? 14 : 10,
      })}
    >
      {wide ? (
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
          <Icon size={22} color={A.brand} />
        </View>
      ) : (
        <Icon size={20} color={A.brand} />
      )}
      <View style={{ flex: 1 }}>
        <T
          weight={wide ? "semi" : "medium"}
          style={{ fontSize: wide ? 17 : 15, lineHeight: wide ? 24 : 20 }}
        >
          {title}
        </T>
        <T
          numberOfLines={1}
          style={{ fontSize: wide ? 15 : 12, color: A.muted }}
        >
          {hint}
        </T>
      </View>
    </Pressable>
  );
}

/** Ngăn kéo bên trái: tiệm, cuộc trò chuyện mới, câu đã hỏi, cài app. */
function Drawer({
  open,
  onClose,
  onNew,
  asked,
  onJump,
}: {
  open: boolean;
  onClose: () => void;
  onNew: () => void;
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

/** Đầu trang trên máy tính: tên trang rõ ràng, như tiêu đề các trang web khác. */
function WideHeader() {
  return (
    <View style={{ paddingTop: 28, paddingHorizontal: 18, paddingBottom: 4 }}>
      <T
        weight="bold"
        accessibilityRole="header"
        style={{ fontSize: 30, lineHeight: 38, color: A.ink }}
      >
        Trợ lý AI
      </T>
      <T style={{ fontSize: 16, lineHeight: 24, color: A.muted }}>
        Hỏi về sổ, ghi sổ bằng lời hoặc bằng ảnh hoá đơn.
      </T>
    </View>
  );
}

/** Mở một trang của bản web (Next.js) — tải lại trang, không qua router của app. */
const openWeb = (href: string) => {
  if (typeof window !== "undefined") window.location.assign(href);
};

/** Thanh bên cố định trên máy tính, cùng màu và cùng mục với bản web. */
function WebSidebar({
  onNew,
  canReset,
  asked,
  onJump,
}: {
  onNew: () => void;
  canReset: boolean;
  asked: { id: string; text?: string }[];
  onJump: (id: string) => void;
}) {
  const links: { href: string; label: string; icon: typeof Sparkles }[] = [
    { href: "/ai", label: "Trợ lý AI", icon: Sparkles },
    { href: "/so", label: "Tổng quan", icon: LayoutDashboard },
    { href: "/customers", label: "Khách hàng", icon: UsersRound },
    { href: "/suppliers", label: "Nhà cung cấp", icon: Truck },
    { href: "/settings", label: "Cài đặt", icon: Settings2 },
  ];
  return (
    <View
      testID="ai-web-sidebar"
      accessibilityRole="navigation"
      accessibilityLabel="Menu Modebt"
      style={{
        width: 248,
        backgroundColor: SIDEBAR,
        paddingHorizontal: 16,
        paddingTop: 20,
        paddingBottom: 18,
        gap: 6,
      }}
    >
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Modebt"
        onPress={() => openWeb("/ai")}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          paddingHorizontal: 8,
          paddingBottom: 18,
        }}
      >
        <Image
          source={{ uri: "/modebt-icon.svg" }}
          accessibilityIgnoresInvertColors
          style={{ width: 40, height: 40 }}
        />
        <T weight="heavy" style={{ color: "white", fontSize: 21 }}>
          Modebt
        </T>
      </Pressable>

      <Pressable
        testID="ai-new-chat"
        accessibilityRole="button"
        accessibilityLabel="Cuộc trò chuyện mới"
        disabled={!canReset}
        onPress={onNew}
        style={({ pressed }) => ({
          minHeight: 48,
          borderRadius: 14,
          backgroundColor: A.brand,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          paddingHorizontal: 16,
          marginBottom: 14,
          opacity: pressed ? 0.85 : canReset ? 1 : 0.7,
        })}
      >
        <SquarePen size={19} color="white" />
        <T weight="bold" style={{ color: "white", fontSize: 16 }}>
          Trò chuyện mới
        </T>
      </Pressable>

      {links.map(({ href, label, icon: Icon }) => {
        const active = href === "/ai";
        return (
          <Pressable
            key={href}
            accessibilityRole="link"
            accessibilityLabel={label}
            accessibilityState={{ selected: active }}
            onPress={() => (active ? undefined : openWeb(href))}
            style={({ pressed }) => ({
              minHeight: 46,
              borderRadius: 12,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 14,
              backgroundColor: active
                ? "#fbeff5"
                : pressed
                  ? "rgba(255,255,255,0.08)"
                  : "transparent",
            })}
          >
            <Icon size={20} color={active ? A.brand : "#f6eaf1"} />
            <T
              weight={active ? "bold" : "medium"}
              style={{ fontSize: 16, color: active ? A.brand : "#f6eaf1" }}
            >
              {label}
            </T>
          </Pressable>
        );
      })}

      {asked.length > 0 && (
        <View style={{ marginTop: 18, gap: 2, flexShrink: 1 }}>
          <T
            weight="semi"
            style={{ fontSize: 14, color: "#cdb6c5", paddingHorizontal: 14 }}
          >
            Đã hỏi trong cuộc này
          </T>
          <ScrollView style={{ flexGrow: 0 }}>
            {asked
              .slice()
              .reverse()
              .slice(0, 8)
              .map((t) => (
                <Pressable
                  key={t.id}
                  accessibilityRole="button"
                  accessibilityLabel={t.text ?? ""}
                  onPress={() => onJump(t.id)}
                  style={({ pressed }) => ({
                    minHeight: 42,
                    borderRadius: 10,
                    paddingHorizontal: 14,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    backgroundColor: pressed
                      ? "rgba(255,255,255,0.08)"
                      : "transparent",
                  })}
                >
                  <MessageSquare size={16} color="#cdb6c5" />
                  <T
                    numberOfLines={1}
                    style={{ flex: 1, fontSize: 15, color: "#f6eaf1" }}
                  >
                    {t.text}
                  </T>
                </Pressable>
              ))}
          </ScrollView>
        </View>
      )}

      <View style={{ flex: 1 }} />
      <T
        style={{
          fontSize: 13,
          lineHeight: 19,
          color: "#cdb6c5",
          paddingHorizontal: 8,
        }}
      >
        Trợ lý chỉ ghi sổ khi bạn bấm Xác nhận.
      </T>
    </View>
  );
}
