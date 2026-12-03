import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { ChevronDown, Copy, Download, SquarePlus, X } from "lucide-react-native";
import { T } from "../components/ui";
import { A } from "./theme";
import {
  detectDevice,
  guideFor,
  openInSafari,
  otherKind,
  UPDATE_ICON_NOTE,
  VERSION_HINT,
  type Device,
} from "../lib/install-guide";

const KEY = "modebt-ai-install-hint-hidden";
type InstallPrompt = Event & { prompt(): Promise<void> };

function readHidden() {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Web only: invites the person to put Modebt AI on the home screen so it opens
 * full-screen like the iPhone app. Hidden once installed (standalone) or dismissed.
 */
export function InstallHint() {
  const [env] = useState(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return null;
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return null;
    const ua = navigator.userAgent;
    const ios =
      /iPhone|iPad|iPod/.test(ua) ||
      (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    return { ios, device: ios ? detectDevice(ua, navigator.maxTouchPoints) : null };
  });
  // Dismissed once: keep a one-line link so the guide can be reopened later.
  const [hidden, setHidden] = useState(() => (env ? readHidden() : false));
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    if (!env || env.ios) return;
    const on = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", on);
    return () => window.removeEventListener("beforeinstallprompt", on);
  }, [env]);
  if (!env || (!env.ios && !prompt)) return null;
  if (hidden)
    return env.ios ? (
      <Pressable
        testID="install-hint-reopen"
        accessibilityRole="button"
        onPress={() => {
          setHidden(false);
          try {
            window.localStorage.removeItem(KEY);
          } catch {
            /* ignore */
          }
        }}
        style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10 }}
      >
        <SquarePlus size={19} color={A.ink} />
        <T style={{ fontSize: 15 }}>Cách cài ra màn hình chính</T>
      </Pressable>
    ) : null;
  const hide = () => {
    setHidden(true);
    try {
      window.localStorage.setItem(KEY, "1");
    } catch {
      /* private mode: hide for this visit only */
    }
  };
  return (
    <View
      testID="install-hint"
      style={{
        backgroundColor: A.surface,
        borderRadius: 16,
        padding: 12,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            backgroundColor: A.tint,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <SquarePlus size={20} color={A.brand} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T weight="semi" style={{ fontSize: 15 }}>
            Cài ra màn hình chính
          </T>
          <T style={{ fontSize: 13, lineHeight: 18, color: A.muted }}>
            Mở toàn màn hình như app.
          </T>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ẩn gợi ý cài đặt"
          onPress={hide}
          style={{
            width: 44,
            height: 44,
            marginTop: -8,
            marginRight: -8,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <X size={18} color={A.muted} />
        </Pressable>
      </View>
      {env.ios && env.device ? (
        <IosSteps device={env.device} />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cài app"
          onPress={async () => {
            await prompt?.prompt();
            setPrompt(null);
          }}
          style={({ pressed }) => [
            {
              minHeight: 44,
              borderRadius: 22,
              backgroundColor: A.ink,
              flexDirection: "row",
              gap: 8,
              alignItems: "center",
              justifyContent: "center",
            },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Download size={18} color="white" />
          <T weight="semi" style={{ color: "white" }}>
            Cài app
          </T>
        </Pressable>
      )}
    </View>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          backgroundColor: A.brand,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <T weight="bold" style={{ color: "white", fontSize: 12 }}>
          {n}
        </T>
      </View>
      <T style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>{children}</T>
    </View>
  );
}

function IosSteps({ device }: { device: Device }) {
  const [other, setOther] = useState(false);
  const [copied, setCopied] = useState(false);
  const main = guideFor(device.kind, device.ipad);
  const alt = guideFor(otherKind(device.kind), device.ipad);
  return (
    <ScrollView testID="install-guide" style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 8 }}>
      {device.app ? (
        <View style={{ gap: 8 }}>
          <T testID="install-open-safari" style={{ fontSize: 14, lineHeight: 20, color: A.danger }}>
            {openInSafari(device.app)}
          </T>
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              await Clipboard.setStringAsync(window.location.href);
              setCopied(true);
            }}
            style={({ pressed }) => ({
              minHeight: 44,
              borderRadius: 22,
              borderWidth: 1,
              borderColor: A.line,
              backgroundColor: pressed ? A.pressed : A.bg,
              flexDirection: "row",
              gap: 8,
              alignItems: "center",
              justifyContent: "center",
            })}
          >
            <Copy size={17} color={A.ink} />
            <T weight="semi">{copied ? "Đã sao chép, dán vào Safari" : "Sao chép liên kết"}</T>
          </Pressable>
        </View>
      ) : null}
      <T testID="install-guide-title" weight="semi" style={{ fontSize: 14, color: A.muted }}>
        Safari · {main.title}
      </T>
      {main.steps.map((step, i) => (
        <Step key={i} n={i + 1}>
          {step}
        </Step>
      ))}
      {main.note ? <T style={{ fontSize: 13, lineHeight: 18, color: A.muted }}>{main.note}</T> : null}
      <Pressable
        testID="install-guide-other"
        accessibilityRole="button"
        accessibilityState={{ expanded: other }}
        onPress={() => setOther((v) => !v)}
        style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 }}
      >
        <T weight="semi" style={{ fontSize: 14, color: A.brand }}>
          Máy dùng {alt.title}? Xem cách làm
        </T>
        <ChevronDown
          size={16}
          color={A.brand}
          style={{ transform: [{ rotate: other ? "180deg" : "0deg" }] }}
        />
      </Pressable>
      {other ? (
        <View testID="install-guide-alt" style={{ gap: 8 }}>
          {alt.steps.map((step, i) => (
            <Step key={i} n={i + 1}>
              {step}
            </Step>
          ))}
          {alt.note ? <T style={{ fontSize: 13, lineHeight: 18, color: A.muted }}>{alt.note}</T> : null}
        </View>
      ) : null}
      <T style={{ fontSize: 13, lineHeight: 18, color: A.muted }}>{VERSION_HINT}</T>
      <T style={{ fontSize: 13, lineHeight: 18, color: A.muted }}>{UPDATE_ICON_NOTE}</T>
    </ScrollView>
  );
}
