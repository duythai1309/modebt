import { View, Image, Pressable } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Mic } from "lucide-react-native";
import { router } from "expo-router";
import { T, C, Btn, s } from "./ui";
import { formatVnd } from "../lib/format";
export function VoiceHero() {
  return (
    <LinearGradient
      colors={["#540936", "#A50064"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: 24, padding: 20 }}
    >
      <View style={[s.row, { gap: 3, alignItems: "flex-end" }]}>
        <View style={{ flex: 1 }}>
          <T
            weight="bold"
            style={{
              fontSize: 26,
              lineHeight: 30,
              letterSpacing: -0.9,
              color: "white",
            }}
          >
            Ghi sổ bằng giọng nói
          </T>
          <T style={{ color: "#FBE5F0", marginTop: 9, marginBottom: 13 }}>
            Nói tên khách hoặc nhà cung cấp, loại khoản và số tiền.
          </T>
        </View>
        <Image
          source={require("../assets/voice-owner.webp")}
          accessibilityIgnoresInvertColors
          style={{ width: "32%", height: 142, resizeMode: "contain" }}
        />
      </View>
      <Btn tone="white" onPress={() => router.push("/listening")}>
        <Mic size={22} color={C.brand} /> Bắt đầu nói
      </Btn>
    </LinearGradient>
  );
}
export function Summary({
  label,
  value,
  detail,
  payable = false,
}: {
  label: string;
  value: number;
  detail: string;
  payable?: boolean;
}) {
  return (
    <LinearGradient
      colors={payable ? ["#713216", "#944217"] : ["#620A42", "#A50064"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ padding: 20, borderRadius: 23, overflow: "hidden" }}
    >
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          width: 360,
          height: 360,
          borderRadius: 180,
          borderWidth: 2,
          borderColor: "#FFFFFF13",
          right: -140,
          top: -215,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          width: 450,
          height: 450,
          borderRadius: 225,
          borderWidth: 2,
          borderColor: "#FFFFFF13",
          right: -140,
          top: -225,
        }}
      />
      <T
        weight="heavy"
        style={{
          color: "white",
          textTransform: "uppercase",
          letterSpacing: 0.7,
        }}
      >
        {label}
      </T>
      <T
        weight="heavy"
        testID="summary-amount"
        style={{
          fontSize: 40,
          lineHeight: 50,
          color: "white",
          letterSpacing: -1.8,
          marginVertical: 12,
        }}
      >
        {formatVnd(value)}
      </T>
      <T weight="semi" style={{ color: "white" }}>
        {detail}
      </T>
    </LinearGradient>
  );
}
export function PartyRow({
  name,
  note,
  value,
  onPress,
  payable = false,
}: {
  name: string;
  note?: string;
  value: number;
  onPress?: () => void;
  payable?: boolean;
}) {
  const inner = (
    <>
      <View style={{ flex: 1, gap: 3 }}>
        <T weight="bold">{name}</T>
        {Boolean(note) && <T style={{ color: C.muted }}>{note}</T>}
      </View>
      <T weight="bold" style={{ color: payable ? C.payable : C.receivable }}>
        {formatVnd(value)}
      </T>
    </>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${formatVnd(value)}`}
      onPress={onPress}
      style={[
        s.row,
        { paddingVertical: 12, borderBottomWidth: 1, borderColor: "#F0E8EC" },
      ]}
    >
      {inner}
    </Pressable>
  ) : (
    <View
      style={[
        s.row,
        { paddingVertical: 12, borderBottomWidth: 1, borderColor: "#F0E8EC" },
      ]}
    >
      {inner}
    </View>
  );
}
