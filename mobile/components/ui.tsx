import { useState, type ReactNode } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  Modal,
  type TextProps,
  type ViewStyle,
  type StyleProp,
  type TextInputProps,
} from "react-native";
import { ChevronDown, X } from "lucide-react-native";
export const C = {
  brand: "#A50064",
  ink: "#281923",
  muted: "#665A62",
  bg: "#FAF7F9",
  line: "#E5D8DF",
  tint: "#FDF2F8",
  payable: "#843710",
  receivable: "#872157",
  paid: "#15803D",
};
export const font = {
  regular: "Momo400",
  medium: "Momo500",
  bold: "Momo700",
  heavy: "Momo800",
  semi: "Momo600",
};
export function T({
  weight = "regular",
  style,
  ...p
}: TextProps & { weight?: keyof typeof font }) {
  return (
    <Text
      {...p}
      style={[
        {
          fontFamily: font[weight],
          fontSize: 16,
          lineHeight: 24,
          color: C.ink,
        },
        style,
      ]}
    />
  );
}
export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[s.card, style]}>{children}</View>;
}
export function Btn({
  children,
  onPress,
  tone = "primary",
  disabled = false,
  testID,
}: {
  children: ReactNode;
  onPress: () => void;
  tone?: "primary" | "link" | "white" | "outline";
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        tone === "primary" && { backgroundColor: C.brand },
        tone === "white" && { backgroundColor: "white" },
        tone === "outline" && {
          backgroundColor: "white",
          borderColor: C.line,
          borderWidth: 1,
        },
        tone === "link" && { backgroundColor: "transparent" },
        (pressed || disabled) && { opacity: disabled ? 0.5 : 0.8 },
      ]}
    >
      <T
        weight="bold"
        style={{
          color: tone === "primary" ? "white" : C.brand,
          textAlign: "center",
          textDecorationLine: tone === "link" ? "underline" : "none",
        }}
      >
        {children}
      </T>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6, marginBottom: 12 }}>
      <T weight="semi" style={{ color: "#654C5D" }}>
        {label}
      </T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#786C74"
        {...props}
        style={[
          s.input,
          props.multiline && { minHeight: 146, textAlignVertical: "top" },
          props.style,
        ]}
      />
    </View>
  );
}
export function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { label: string; value: string }[];
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginBottom: 12, gap: 6 }}>
      <T weight="semi" style={{ color: "#654C5D" }}>
        {label}
      </T>
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={[s.input, s.row, { justifyContent: "space-between" }]}
      >
        <T weight="bold" style={{ flex: 1 }}>
          {options.find((o) => o.value === value)?.label || "Chọn trong sổ"}
        </T>
        <ChevronDown size={20} color={C.ink} />
      </Pressable>
      <Modal
        transparent
        visible={open}
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <View style={s.backdrop}>
          <View style={s.picker}>
            <View style={s.row}>
              <T weight="bold" style={{ flex: 1, fontSize: 20 }}>
                {label}
              </T>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng lựa chọn"
                onPress={() => setOpen(false)}
                style={s.iconButton}
              >
                <X color={C.ink} />
              </Pressable>
            </View>
            <ScrollView>
              {options.map((o) => (
                <Pressable
                  key={o.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: o.value === value }}
                  onPress={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  style={{
                    paddingVertical: 14,
                    borderBottomWidth: 1,
                    borderColor: C.line,
                  }}
                >
                  <T
                    weight={o.value === value ? "bold" : "regular"}
                    style={{ color: o.value === value ? C.brand : C.ink }}
                  >
                    {o.label}
                  </T>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
export function Title({ title, kicker }: { title: string; kicker?: string }) {
  return (
    <View style={{ marginBottom: 16 }}>
      {Boolean(kicker) && (
        <T
          weight="bold"
          style={{
            color: "#755368",
            textTransform: "uppercase",
            letterSpacing: 0.6,
            marginBottom: 5,
          }}
        >
          {kicker}
        </T>
      )}
      <T
        accessibilityRole="header"
        weight="heavy"
        style={{ fontSize: 30, lineHeight: 36, letterSpacing: -1.2 }}
      >
        {title}
      </T>
    </View>
  );
}
export function H({ children }: { children: ReactNode }) {
  return (
    <T
      accessibilityRole="header"
      weight="bold"
      style={{
        fontSize: 20,
        lineHeight: 28,
        marginTop: 22,
        marginBottom: 10,
        letterSpacing: -0.5,
      }}
    >
      {children}
    </T>
  );
}
export const DISCLAIMER =
  "Ý tưởng dự thi MoMo Techday · Không phải sản phẩm chính thức của MoMo";
export function Page({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      testID="page-scroll"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        padding: 16,
        paddingTop: 20,
        flexGrow: 1,
        paddingBottom: 24,
      }}
    >
      <View style={{ flex: 1 }}>{children}</View>
      <T style={{ color: C.muted, marginTop: 28, marginHorizontal: 4 }}>
        {DISCLAIMER}
      </T>
    </ScrollView>
  );
}
export function ErrorNote({ text }: { text: string }) {
  return text ? (
    <T
      accessibilityRole="alert"
      style={{
        color: "#B42318",
        backgroundColor: "#FFF3F0",
        padding: 12,
        borderRadius: 12,
        marginVertical: 8,
      }}
    >
      {text}
    </T>
  ) : null;
}
export const s = StyleSheet.create({
  card: {
    backgroundColor: "white",
    borderColor: C.line,
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#BDA7B5",
    backgroundColor: "white",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    fontFamily: font.bold,
    fontSize: 16,
    lineHeight: 24,
    color: C.ink,
  },
  button: {
    minHeight: 50,
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 3,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "#28192388",
    justifyContent: "flex-end",
  },
  picker: {
    backgroundColor: "white",
    padding: 20,
    paddingBottom: 38,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "80%",
  },
});
