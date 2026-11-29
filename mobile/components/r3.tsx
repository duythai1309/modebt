import { useEffect, useState, useCallback, type ReactNode } from "react";
import { View, Pressable } from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { T, Card, Btn, C, ErrorNote, s } from "./ui";
import { useLedger } from "../lib/state";
import { formatVnd, day } from "../lib/format";
import type { CashflowDay } from "../shared/contracts";
export const BUY_QUESTION = "Nhập thêm 8 triệu bánh kẹo Tết được không?";
export function AiNote() {
  return (
    <T style={{ color: "#755368", marginVertical: 10 }}>
      AI gợi ý, bạn kiểm tra lại
    </T>
  );
}
export function Hero({ label, value }: { label: string; value: string }) {
  return (
    <LinearGradient
      colors={["#481333", "#850852"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ padding: 20, borderRadius: 23, marginBottom: 14 }}
    >
      <T style={{ color: "white", marginBottom: 8 }}>{label}</T>
      <T
        weight="bold"
        style={{
          fontSize: 28,
          lineHeight: 35,
          color: "white",
          letterSpacing: -0.7,
        }}
      >
        {value}
      </T>
    </LinearGradient>
  );
}
export function Row({
  name,
  value,
  color,
}: {
  name: string;
  value: string;
  color?: string;
}) {
  return (
    <View
      style={[
        s.row,
        {
          justifyContent: "space-between",
          alignItems: "flex-start",
          borderBottomWidth: 1,
          borderColor: C.line,
          paddingVertical: 12,
        },
      ]}
    >
      <T style={{ flex: 1 }}>{name}</T>
      <T
        weight="bold"
        style={{ color: color ?? C.ink, maxWidth: "49%", textAlign: "right" }}
      >
        {value}
      </T>
    </View>
  );
}
export function Fold({
  label,
  children,
  initial = false,
}: {
  label: string;
  children: ReactNode;
  initial?: boolean;
}) {
  const [open, setOpen] = useState(initial);
  return (
    <View style={{ marginVertical: 6 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={label}
        onPress={() => setOpen((v) => !v)}
        style={{
          minHeight: 48,
          backgroundColor: "#F7E9F1",
          borderRadius: 12,
          padding: 12,
          justifyContent: "center",
        }}
      >
        <T weight="bold" style={{ color: C.brand }}>
          {open ? "▾" : "▸"} {label}
        </T>
      </Pressable>
      {open && <View style={{ paddingTop: 12 }}>{children}</View>}
    </View>
  );
}
export function useResource<T>(load: () => Promise<T>, version?: unknown) {
  const [value, setValue] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(true);
  const [rev, setRev] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.resolve()
      .then(() => {
        if (live) {
          setPending(true);
          setError("");
        }
        return load();
      })
      .then((v) => {
        if (live) setValue(v);
      })
      .catch((e) => {
        if (live)
          setError(e instanceof Error ? e.message : "Chưa tải được dữ liệu.");
      })
      .finally(() => {
        if (live) setPending(false);
      });
    return () => {
      live = false;
    };
  }, [load, rev, version]);
  return {
    value,
    error,
    pending,
    reload: useCallback(() => setRev((v) => v + 1), []),
  };
}
export function ResourceState({
  pending,
  error,
  retry,
}: {
  pending: boolean;
  error: string;
  retry: () => void;
}) {
  return (
    <>
      {pending && <T>Đang tải…</T>}
      <ErrorNote text={error} />
      {!!error && (
        <Btn tone="outline" onPress={retry}>
          Thử lại
        </Btn>
      )}
    </>
  );
}
export function Nav({ label, path }: { label: string; path: string }) {
  return (
    <Btn tone="outline" onPress={() => router.push(path)}>
      {label} →
    </Btn>
  );
}
export function Cashflow({ days }: { days: CashflowDay[] }) {
  const max = Math.max(1, ...days.map((d) => Math.max(d.outflow, d.inflow)));
  return (
    <Card>
      <T weight="bold" style={{ fontSize: 20 }}>
        Dòng tiền 14 ngày tới
      </T>
      <T style={{ color: C.muted, marginVertical: 10 }}>
        Tiền chi theo hạn trả. Khoản khách hẹn chưa phải tiền đang có.
      </T>
      <View
        accessibilityLabel="Biểu đồ dòng tiền 14 ngày"
        style={{
          flexDirection: "row",
          alignItems: "flex-end",
          gap: 3,
          height: 96,
        }}
      >
        {days.map((d) => (
          <View
            key={d.date}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "flex-end",
              height: 90,
              gap: 1,
            }}
          >
            <View
              style={{
                flex: 1,
                height: Math.max(3, (d.outflow / max) * 90),
                backgroundColor: C.payable,
                borderRadius: 3,
              }}
            />
            <View
              style={{
                flex: 1,
                height: Math.max(2, (d.inflow / max) * 90),
                backgroundColor: "#24756C",
                borderRadius: 3,
              }}
            />
          </View>
        ))}
      </View>
      {days.length > 0 && (
        <Row name={day(days[0].date)} value={day(days[days.length - 1].date)} />
      )}
      {days
        .filter((d) => d.outflow > 0 || d.inflow > 0)
        .map((d) => (
          <Row
            key={d.date}
            name={day(d.date)}
            value={`Chi ${formatVnd(d.outflow)} · Hẹn ${formatVnd(d.inflow)}`}
          />
        ))}
    </Card>
  );
}
export function OwnerOnly({ children }: { children: ReactNode }) {
  const { data } = useLedger();
  return data?.me.role === "owner" ? (
    children
  ) : (
    <T>Chỉ chủ tiệm quản lý mục này.</T>
  );
}
