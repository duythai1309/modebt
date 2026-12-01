import { AgentProvider } from "../../lib/agent-state";
import AiShell from "../../ai/AiShell";
import { useKeyboardVisible } from "../../lib/keyboard";
import { OfferProvider } from "../../lib/offer-state";
import { ChatProvider } from "../../lib/chat-state";
import { useEffect } from "react";
import {
  View,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { Slot, router, usePathname, useGlobalSearchParams } from "expo-router";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import {
  Home,
  UserRound,
  Sparkles,
  Truck,
  ChartNoAxesColumn,
} from "lucide-react-native";
import { syncDueAlerts } from "../../lib/notifications";
import { LedgerProvider, useLedger } from "../../lib/state";
import { T, Btn, C, s, ErrorNote } from "../../components/ui";
import { Logo } from "../../components/Logo";
const tabs = [
  { path: "/", label: "Hôm nay", Icon: Home },
  { path: "/customers", label: "Khách", Icon: UserRound },
  { path: "/entry", label: "Trợ lý AI", Icon: Sparkles },
  { path: "/suppliers", label: "Cần trả", Icon: Truck },
  { path: "/reports", label: "Báo cáo", Icon: ChartNoAxesColumn },
];
function Shell() {
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const path = usePathname();
  const { mode } = useGlobalSearchParams<{ mode?: string }>();
  const { data, loading, error, refresh, canWrite, notify } = useLedger();
  useEffect(() => {
    if (data)
      void syncDueAlerts(
        data.shop.id,
        data.me.role,
        data.reports.payableSchedule,
      ).catch((e) =>
        notify(e instanceof Error ? e.message : "Chưa cập nhật được nhắc hạn."),
      );
  }, [data, notify]);
  const writeRoute =
    [
      "/promise",
      "/manual",
      "/review",
      "/listening",
      "/entry",
      "/scan-book",
      "/scan-invoice",
      "/scan-review",
      "/remind",
    ].includes(path) && !(path === "/listening" && mode === "ask");
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{
        flex: 1,
        backgroundColor: C.bg,
        maxWidth: 460,
        width: "100%",
        alignSelf: "center",
      }}
    >
      <StatusBar style="dark" />
      <View
        style={[
          s.row,
          {
            paddingTop: insets.top + 10,
            paddingHorizontal: 16,
            paddingBottom: 10,
            justifyContent: "space-between",
            backgroundColor: "white",
            borderBottomWidth: 1,
            borderColor: C.line,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Modebt, Hôm nay"
          onPress={() => router.replace("/")}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Logo />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Thông tin cửa hàng"
          onPress={() => router.push("/settings")}
          style={{ minHeight: 44, justifyContent: "center", maxWidth: "51%" }}
        >
          <T weight="bold" numberOfLines={2} style={{ textAlign: "right" }}>
            {data?.shop.name ?? "Sổ riêng của bạn"}
          </T>
        </Pressable>
      </View>
      {loading ? (
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
          }}
        >
          <ActivityIndicator color={C.brand} />
          <T>Đang mở sổ…</T>
        </View>
      ) : error && !data ? (
        <View style={{ flex: 1, padding: 24, justifyContent: "center" }}>
          <ErrorNote text={error} />
          <Btn onPress={() => void refresh()}>Thử lại</Btn>
        </View>
      ) : (
        <View style={{ flex: 1, minHeight: 0 }}>
          {Boolean(error) && (
            <View style={{ paddingHorizontal: 16 }}>
              <ErrorNote text={error} />
              <Btn tone="link" onPress={() => void refresh()}>
                Tải lại sổ
              </Btn>
            </View>
          )}
          {!canWrite && writeRoute ? (
            <View style={{ padding: 24 }}>
              <T>Bạn chỉ có quyền xem sổ.</T>
              <Btn onPress={() => router.replace("/")}>Về Hôm nay</Btn>
            </View>
          ) : (
            <Slot />
          )}
        </View>
      )}
      {!keyboardVisible && (
        <View
          accessibilityRole="tablist"
          style={{
            flexDirection: "row",
            backgroundColor: "white",
            borderTopWidth: 1,
            borderColor: C.line,
            paddingTop: 5,
            paddingHorizontal: 2,
            paddingBottom: Math.max(insets.bottom, 6),
          }}
        >
          {tabs.map(({ path: href, label, Icon }) => {
            const voice = [
              "/entry",
              "/listening",
              "/review",
              "/manual",
              "/ask",
              "/scan-book",
              "/scan-invoice",
              "/scan-review",
            ].includes(path);
            const active =
              href === "/entry"
                ? voice
                : href === "/customers"
                  ? path === "/customers" ||
                    path === "/remind" ||
                    path === "/party"
                  : path === href;
            return (
              <Pressable
                key={href}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: active }}
                onPress={() => router.replace(href)}
                style={{
                  flex: 1,
                  minHeight: 76,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 3,
                }}
              >
                <View
                  style={{
                    alignItems: "center",
                    justifyContent: "center",
                    width: href === "/entry" ? 46 : 38,
                    height: 30,
                    borderRadius: 12,
                    backgroundColor:
                      href === "/entry"
                        ? C.brand
                        : active
                          ? "#F9D8EA"
                          : "transparent",
                  }}
                >
                  <Icon
                    size={22}
                    color={
                      href === "/entry" ? "white" : active ? C.brand : "#594650"
                    }
                  />
                </View>
                <T
                  weight="bold"
                  style={{
                    fontSize: 16,
                    lineHeight: 19,
                    color: active ? C.brand : "#594650",
                    textAlign: "center",
                  }}
                >
                  {label}
                </T>
              </Pressable>
            );
          })}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
export default function RootLayout() {
  const [loaded, error] = useFonts({
    Momo400: require("../../assets/fonts/momo-trust-sans-400.ttf"),
    Momo500: require("../../assets/fonts/momo-trust-sans-500.ttf"),
    Momo600: require("../../assets/fonts/momo-trust-sans-600.ttf"),
    Momo700: require("../../assets/fonts/momo-trust-sans-700.ttf"),
    Momo800: require("../../assets/fonts/momo-trust-sans-800.ttf"),
  });
  useEffect(() => {
    if (Platform.OS === "web" && typeof document !== "undefined")
      document.title =
        process.env.EXPO_PUBLIC_APP_VARIANT === "ai" ? "Modebt AI" : "Modebt";
  }, []);
  if (!loaded && !error) return null;
  return (
    <SafeAreaProvider>
      <LedgerProvider>
        {process.env.EXPO_PUBLIC_APP_VARIANT === "ai" ? (
          <AgentProvider>
            <AiShell />
          </AgentProvider>
        ) : (
          <OfferProvider>
            <ChatProvider>
              <Shell />
            </ChatProvider>
          </OfferProvider>
        )}
      </LedgerProvider>
    </SafeAreaProvider>
  );
}
