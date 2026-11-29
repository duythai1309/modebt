import { View, Pressable } from "react-native";
import { X } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { T, Btn, s } from "./ui";
export function Toast({
  text,
  undo,
  busy,
  close,
}: {
  text: string;
  undo?: () => void;
  busy: boolean;
  close: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      testID="toast"
      style={{
        position: "absolute",
        left: 12,
        right: 12,
        bottom: 100 + insets.bottom,
        padding: 14,
        backgroundColor: "#34152A",
        borderRadius: 18,
        boxShadow: "0 6px 22px #0003",
      }}
    >
      <View style={s.row}>
        <T accessibilityLiveRegion="polite" style={{ color: "white", flex: 1 }}>
          {text}
        </T>
        <Pressable
          accessibilityLabel="Đóng thông báo"
          accessibilityRole="button"
          onPress={close}
          style={s.iconButton}
        >
          <X color="white" />
        </Pressable>
      </View>
      {undo && (
        <Btn tone="white" disabled={busy} onPress={undo}>
          {busy ? "Đang hoàn tác…" : "Hoàn tác"}
        </Btn>
      )}
    </View>
  );
}
