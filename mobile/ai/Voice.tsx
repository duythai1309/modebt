import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  TextInput,
  View,
} from "react-native";
import {
  ArrowUp,
  Camera,
  Image as ImageIcon,
  Mic,
  Plus,
  Sparkles,
  Square,
} from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { T, font } from "../components/ui";
import { A } from "./theme";

const BARS = 32;

/**
 * Ghi âm: một tấm nổi ở đáy màn hình, hội thoại phía trên vẫn nhìn thấy (chỉ
 * tối nhẹ). Sóng âm theo âm lượng + Huỷ / Nói xong.
 */
export function VoiceOverlay({
  visible,
  state,
  level,
  error,
  onDone,
  onCancel,
}: {
  visible: boolean;
  state: "idle" | "listening" | "transcribing" | "error";
  level: number;
  error?: string | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const insets = useSafeAreaInsets();
  // Sóng âm: mỗi mức âm lượng mới đẩy một cột (điều chỉnh state trong render, không cần effect).
  const [wave, setWave] = useState(() => ({
    last: level,
    bars: Array<number>(BARS).fill(0.06),
  }));
  if (state === "listening" && wave.last !== level)
    setWave({
      last: level,
      bars: [...wave.bars.slice(1), Math.max(0.06, Math.min(1, level))],
    });
  const title =
    state === "transcribing"
      ? "Đang chuyển thành chữ…"
      : state === "error"
        ? "Chưa nghe rõ"
        : "Đang nghe…";
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: "rgba(31,26,29,0.28)",
        }}
      >
        <View
          testID="voice-sheet"
          accessibilityViewIsModal
          style={{
            width: "100%",
            maxWidth: 720,
            alignSelf: "center",
            backgroundColor: A.surface,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            paddingTop: 20,
            paddingHorizontal: 20,
            paddingBottom: insets.bottom + 16,
            gap: 16,
            shadowColor: "#000",
            shadowOpacity: 0.12,
            shadowRadius: 24,
            shadowOffset: { width: 0, height: -4 },
          }}
        >
          <View style={{ alignItems: "center", gap: 4 }}>
            <T
              weight="semi"
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={{ fontSize: 18, lineHeight: 24 }}
            >
              {title}
            </T>
            <T
              style={{
                fontSize: 14,
                lineHeight: 20,
                color: A.muted,
                textAlign: "center",
              }}
            >
              {state === "error"
                ? (error ?? "Thử nói lại gần máy hơn nhé.")
                : "Nói tự nhiên, ví dụ “chị Lan mua chịu 200 nghìn”."}
            </T>
          </View>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
              height: 56,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 3,
            }}
          >
            {state === "transcribing" ? (
              <ActivityIndicator color={A.brand} />
            ) : (
              wave.bars.map((v, i) => (
                <View
                  key={i}
                  style={{
                    width: 4,
                    borderRadius: 2,
                    height: 4 + v * 48,
                    backgroundColor:
                      state === "error"
                        ? A.line
                        : i > BARS - 6
                          ? A.brand
                          : "#D9A5C3",
                  }}
                />
              ))
            )}
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Huỷ ghi âm"
              onPress={onCancel}
              style={({ pressed }) => [
                sheetBtn,
                {
                  backgroundColor: pressed ? A.pressed : A.surface,
                  borderWidth: 1,
                  borderColor: A.line,
                },
              ]}
            >
              <T weight="semi" style={{ fontSize: 16 }}>
                Huỷ
              </T>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Nói xong"
              disabled={state === "transcribing"}
              onPress={onDone}
              style={({ pressed }) => [
                sheetBtn,
                { backgroundColor: A.ink, flexDirection: "row", gap: 8 },
                (pressed || state === "transcribing") && { opacity: 0.8 },
              ]}
            >
              {state !== "error" && (
                <Square size={14} color="white" fill="white" />
              )}
              <T weight="semi" style={{ fontSize: 16, color: "white" }}>
                {state === "error" ? "Đóng" : "Nói xong"}
              </T>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const sheetBtn = {
  flex: 1,
  minHeight: 52,
  borderRadius: 26,
  alignItems: "center" as const,
  justifyContent: "center" as const,
};

/**
 * Ô soạn ở đáy: một khung bo tròn nổi nhẹ. Trái "+" (chụp / chọn ảnh), phải
 * micro; có chữ thì micro đổi thành nút gửi. Ô chữ tự giãn tới ~6 dòng.
 */
export function Composer({
  busy,
  onSend,
  onMic,
  onImage,
}: {
  busy: boolean;
  onSend: (text: string) => void;
  onMic: () => void;
  onImage: (source: "camera" | "library") => void;
}) {
  const insets = useSafeAreaInsets();
  const [text, setTextState] = useState("");
  // Bản mới nhất của ô gõ, không chờ React render lại (Enter đến ngay sau ký tự cuối).
  const textRef = useRef("");
  const setText = (value: string) => {
    textRef.current = value;
    setTextState(value);
  };
  // Chặn cùng một câu bị gửi 2 lần liền (Enter lặp, bấm nút ngay sau Enter).
  const lastSent = useRef<{ text: string; at: number } | null>(null);
  const [height, setHeight] = useState(24);
  const [menu, setMenu] = useState(false);
  const pick = (source: "camera" | "library") => {
    setMenu(false);
    onImage(source);
  };
  const send = (raw: string = textRef.current) => {
    const t = raw.trim();
    if (!t || busy) return;
    const now = Date.now();
    const last = lastSent.current;
    if (last && last.text === t && now - last.at < 2000) {
      setText("");
      return;
    }
    lastSent.current = { text: t, at: now };
    onSend(t);
    setText("");
    setHeight(24);
  };
  const hasText = !!text.trim();
  return (
    <View
      style={{
        paddingHorizontal: 12,
        paddingTop: 6,
        paddingBottom: insets.bottom + 10,
      }}
    >
      <View
        testID="composer"
        style={{
          backgroundColor: A.surface,
          borderRadius: 26,
          borderWidth: 1,
          borderColor: A.line,
          paddingHorizontal: 8,
          paddingTop: 10,
          paddingBottom: 8,
          gap: 4,
          shadowColor: "#2B1B24",
          shadowOpacity: 0.07,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 4 },
          elevation: 3,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
          {busy && !hasText ? (
            <Sparkles
              testID="composer-busy-icon"
              size={18}
              color="#C2188B"
              style={{ marginLeft: 10, marginTop: 3 }}
            />
          ) : null}
          <TextInput
            accessibilityLabel="Nhập yêu cầu cho trợ lý"
            placeholder={busy ? "Đang xử lý..." : "Hỏi hoặc ghi sổ bằng lời…"}
            placeholderTextColor={busy ? "#9A8F95" : A.faint}
            value={text}
            onChangeText={setText}
            onContentSizeChange={(e) =>
              setHeight(
                Math.min(144, Math.max(24, e.nativeEvent.contentSize.height)),
              )
            }
            onKeyPress={(e) => {
              // Web: Enter gửi, Shift+Enter xuống dòng.
              const ev = e.nativeEvent as unknown as {
                key: string;
                shiftKey?: boolean;
                isComposing?: boolean;
                keyCode?: number;
              };
              if (Platform.OS !== "web" || ev.key !== "Enter" || ev.shiftKey)
                return;
              // Bộ gõ tiếng Việt (Telex/VNI) dùng Enter để chốt chữ đang gõ dở:
              // Chrome báo isComposing, Safari báo keyCode 229. Lúc đó chưa gửi,
              // nếu không câu gửi đi thiếu chữ cuối và chữ đó còn lại trong ô.
              if (ev.isComposing || ev.keyCode === 229) return;
              (e as unknown as { preventDefault(): void }).preventDefault();
              const target = (e as unknown as { target?: { value?: string } })
                .target;
              send(
                typeof target?.value === "string" ? target.value : undefined,
              );
            }}
            multiline
            style={[
              {
                flex: 1,
                height,
                minHeight: 24,
                maxHeight: 144,
                paddingHorizontal: 10,
                paddingVertical: 0,
                fontFamily: font.regular,
                fontSize: 16,
                lineHeight: 24,
                color: A.ink,
              },
              Platform.OS === "web" &&
                ({ outlineStyle: "none" } as unknown as object),
            ]}
          />
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Thêm ảnh"
            accessibilityHint="Chụp ảnh hoặc chọn ảnh hoá đơn, trang sổ"
            accessibilityState={{ expanded: menu }}
            disabled={busy}
            onPress={() => setMenu(true)}
            style={({ pressed }) => [
              iconBtn,
              {
                borderWidth: 1,
                borderColor: A.line,
                backgroundColor: pressed || menu ? A.pressed : A.surface,
              },
              busy && { opacity: 0.5 },
            ]}
          >
            <Plus size={22} color={A.ink} />
          </Pressable>
          {hasText ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Gửi"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={() => send()}
              style={({ pressed }) => [
                iconBtn,
                { backgroundColor: A.brand },
                pressed && { opacity: 0.7 },
                busy && { opacity: 0.35 },
              ]}
            >
              <ArrowUp size={22} color="white" strokeWidth={2.5} />
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Nói với trợ lý"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={onMic}
              style={({ pressed }) => [
                iconBtn,
                { backgroundColor: pressed ? A.pressed : A.tint },
                busy && { opacity: 0.35 },
              ]}
            >
              <Mic size={22} color={A.brand} />
            </Pressable>
          )}
        </View>
      </View>
      <PlusMenu
        open={menu}
        onClose={() => setMenu(false)}
        onPick={pick}
        bottom={insets.bottom + 10 + 64 + 8}
      />
    </View>
  );
}

/** Menu của nút "+": nổi ngay trên ô soạn, bấm ra ngoài để đóng. */
function PlusMenu({
  open,
  onClose,
  onPick,
  bottom,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (source: "camera" | "library") => void;
  bottom: number;
}) {
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (open)
      Animated.timing(fade, {
        toValue: 1,
        duration: 140,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    else fade.setValue(0);
  }, [open, fade]);
  return (
    <Modal
      visible={open}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <Pressable
        accessibilityLabel="Đóng menu"
        onPress={onClose}
        style={{ flex: 1 }}
      >
        <View
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom,
            alignItems: "center",
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: 720,
              paddingHorizontal: 12,
            }}
          >
            <Animated.View
              testID="image-menu"
              accessibilityRole="menu"
              style={{
                opacity: fade,
                transform: [
                  {
                    translateY: fade.interpolate({
                      inputRange: [0, 1],
                      outputRange: [8, 0],
                    }),
                  },
                ],
                alignSelf: "flex-start",
                minWidth: 220,
                backgroundColor: A.surface,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: A.line,
                paddingVertical: 6,
                shadowColor: "#2B1B24",
                shadowOpacity: 0.12,
                shadowRadius: 20,
                shadowOffset: { width: 0, height: 6 },
                elevation: 6,
              }}
            >
              <MenuItem
                icon={Camera}
                label="Chụp ảnh"
                hint="Hoá đơn hoặc trang sổ"
                onPress={() => onPick("camera")}
              />
              <MenuItem
                icon={ImageIcon}
                label="Chọn ảnh có sẵn"
                hint="Từ thư viện ảnh"
                onPress={() => onPick("library")}
              />
            </Animated.View>
          </View>
        </View>
      </Pressable>
    </Modal>
  );
}

function MenuItem({
  icon: Icon,
  label,
  hint,
  onPress,
}: {
  icon: typeof Camera;
  label: string;
  hint: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 52,
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: pressed ? A.pressed : "transparent",
      })}
    >
      <Icon size={20} color={A.ink} />
      <View>
        <T weight="medium" style={{ fontSize: 16 }}>
          {label}
        </T>
        <T style={{ fontSize: 13, color: A.muted }}>{hint}</T>
      </View>
    </Pressable>
  );
}

const iconBtn = {
  width: 44,
  height: 44,
  borderRadius: 22,
  alignItems: "center" as const,
  justifyContent: "center" as const,
};
