import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Pressable,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import {
  Camera,
  Image as ImageIcon,
  Mic,
  SendHorizontal,
  Square,
  X,
} from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { T, font } from "../components/ui";
import { A } from "./theme";

const BARS = 28;

/** Full-screen listening mode: pulsing mic + waveform that follows the voice level. */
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
  // Waveform: each new level pushes one bar (state adjusted during render, no effect).
  const [wave, setWave] = useState(() => ({
    last: level,
    bars: Array<number>(BARS).fill(0.05),
  }));
  if (state === "listening" && wave.last !== level)
    setWave({
      last: level,
      bars: [...wave.bars.slice(1), Math.max(0.05, Math.min(1, level))],
    });
  const history = wave.bars;
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!visible) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [visible, pulse]);
  const ring = {
    transform: [
      {
        scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }),
      },
    ],
    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
  };
  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={false}
      onRequestClose={onCancel}
    >
      <LinearGradient
        colors={[A.brandDeep, A.brand]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          flex: 1,
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 24,
        }}
      >
        <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Huỷ ghi âm"
            onPress={onCancel}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: "rgba(255,255,255,0.15)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={22} color="white" />
          </Pressable>
        </View>
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            gap: 28,
          }}
        >
          <T
            weight="bold"
            style={{
              color: "white",
              fontSize: 26,
              lineHeight: 34,
              textAlign: "center",
            }}
          >
            {state === "transcribing"
              ? "Đang nhận diện…"
              : state === "error"
                ? "Chưa nghe rõ"
                : "Đang nghe…"}
          </T>
          <T
            style={{
              color: "#FBE5F0",
              fontSize: 16,
              lineHeight: 24,
              textAlign: "center",
            }}
          >
            {state === "error"
              ? (error ?? "Thử nói lại gần máy hơn nhé.")
              : "Nói tự nhiên như khi bán hàng, ví dụ: “Anh Tuấn mua chịu 50 nghìn, hẹn thứ 6 trả”."}
          </T>
          <View
            style={{
              width: 168,
              height: 168,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {state === "listening" && (
              <Animated.View
                style={[
                  {
                    position: "absolute",
                    width: 168,
                    height: 168,
                    borderRadius: 84,
                    backgroundColor: "white",
                  },
                  ring,
                ]}
              />
            )}
            <View
              style={{
                width: 128,
                height: 128,
                borderRadius: 64,
                backgroundColor: "white",
                alignItems: "center",
                justifyContent: "center",
                transform: [{ scale: 1 + Math.min(0.12, level * 0.12) }],
              }}
            >
              {state === "transcribing" ? (
                <ActivityIndicator size="large" color={A.brand} />
              ) : (
                <Mic size={52} color={A.brand} />
              )}
            </View>
          </View>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              height: 64,
            }}
          >
            {history.map((v, i) => (
              <View
                key={i}
                style={{
                  width: 5,
                  borderRadius: 3,
                  height: 6 + v * 58,
                  backgroundColor: "rgba(255,255,255,0.85)",
                }}
              />
            ))}
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nói xong"
          disabled={state === "transcribing"}
          onPress={onDone}
          style={({ pressed }) => [
            {
              minHeight: 60,
              borderRadius: 20,
              backgroundColor: "white",
              flexDirection: "row",
              gap: 10,
              alignItems: "center",
              justifyContent: "center",
            },
            (pressed || state === "transcribing") && { opacity: 0.8 },
          ]}
        >
          <Square size={18} color={A.brand} fill={A.brand} />
          <T weight="bold" style={{ color: A.brand, fontSize: 18 }}>
            {state === "error" ? "Đóng" : "Nói xong"}
          </T>
        </Pressable>
      </LinearGradient>
    </Modal>
  );
}

/** Bottom composer: a big mic is the main way in; typing is one tap away. */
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
  const [text, setText] = useState("");
  const [menu, setMenu] = useState(false);
  const pick = (source: "camera" | "library") => {
    setMenu(false);
    onImage(source);
  };
  const send = () => {
    const t = text.trim();
    if (!t || busy) return;
    onSend(t);
    setText("");
  };
  return (
    <View>
      {menu && (
        <View
          testID="image-menu"
          style={{
            flexDirection: "row",
            gap: 8,
            paddingHorizontal: 12,
            paddingTop: 10,
            backgroundColor: "white",
            borderTopWidth: 1,
            borderColor: A.line,
          }}
        >
          <MenuBtn
            icon={Camera}
            label="Chụp hoá đơn / sổ"
            onPress={() => pick("camera")}
          />
          <MenuBtn
            icon={ImageIcon}
            label="Chọn ảnh có sẵn"
            onPress={() => pick("library")}
          />
        </View>
      )}
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-end",
          gap: 8,
          paddingHorizontal: 12,
          paddingTop: 10,
          paddingBottom: 10,
          backgroundColor: "white",
          borderTopWidth: 1,
          borderColor: A.line,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Gửi ảnh hoá đơn hoặc trang sổ"
          accessibilityState={{ expanded: menu }}
          disabled={busy}
          onPress={() => setMenu((m) => !m)}
          style={({ pressed }) => [
            roundBtn,
            { backgroundColor: menu ? A.brand : A.tint },
            (pressed || busy) && { opacity: 0.75 },
          ]}
        >
          <Camera size={22} color={menu ? "white" : A.brand} />
        </Pressable>
        <TextInput
          accessibilityLabel="Nhập yêu cầu cho trợ lý"
          placeholder="Nhập hoặc bấm mic để nói…"
          placeholderTextColor="#8B7E87"
          value={text}
          onChangeText={setText}
          onSubmitEditing={send}
          returnKeyType="send"
          multiline
          style={{
            flex: 1,
            minHeight: 52,
            maxHeight: 120,
            borderRadius: 18,
            backgroundColor: "#F4EEF2",
            paddingHorizontal: 16,
            paddingTop: 15,
            paddingBottom: 13,
            fontFamily: font.regular,
            fontSize: 16,
            color: A.ink,
          }}
        />
        {text.trim() ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gửi"
            disabled={busy}
            onPress={send}
            style={({ pressed }) => [
              roundBtn,
              { backgroundColor: A.brand },
              (pressed || busy) && { opacity: 0.7 },
            ]}
          >
            <SendHorizontal size={22} color="white" />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Nói với trợ lý"
            disabled={busy}
            onPress={onMic}
            style={({ pressed }) => [
              roundBtn,
              {
                width: 60,
                height: 60,
                borderRadius: 30,
                backgroundColor: A.brand,
                shadowColor: A.brand,
                shadowOpacity: 0.35,
                shadowRadius: 10,
                shadowOffset: { width: 0, height: 4 },
              },
              (pressed || busy) && { opacity: 0.8 },
            ]}
          >
            <Mic size={28} color="white" />
          </Pressable>
        )}
      </View>
    </View>
  );
}

function MenuBtn({
  icon: Icon,
  label,
  onPress,
}: {
  icon: typeof Camera;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 52,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: "#EBCFE0",
        backgroundColor: pressed ? A.tint : "white",
        flexDirection: "row",
        gap: 8,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 10,
      })}
    >
      <Icon size={20} color={A.brand} />
      <T weight="bold" style={{ fontSize: 14, color: A.brand }}>
        {label}
      </T>
    </Pressable>
  );
}

const roundBtn = {
  width: 52,
  height: 52,
  borderRadius: 26,
  alignItems: "center" as const,
  justifyContent: "center" as const,
};
