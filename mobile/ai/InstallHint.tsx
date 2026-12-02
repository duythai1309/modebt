import { useEffect, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { Download, Menu, Share, SquarePlus, X } from "lucide-react-native";
import { T } from "../components/ui";
import { A } from "./theme";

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
    if (standalone || readHidden()) return null;
    const ua = navigator.userAgent;
    const ios =
      /iPhone|iPad|iPod/.test(ua) ||
      (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    return { ios };
  });
  const [hidden, setHidden] = useState(false);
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
  if (!env || hidden || (!env.ios && !prompt)) return null;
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
      {env.ios ? (
        <View style={{ gap: 6 }}>
          <Step n={1}>
            Bấm nút <Menu size={15} color={A.brand} /> bên trái ô địa chỉ ở
            dưới cùng (máy cũ: nút Chia sẻ <Share size={15} color={A.brand} />)
          </Step>
          <Step n={2}>
            Chọn Chia sẻ → “Thêm vào MH chính” (kéo xuống nếu chưa thấy)
          </Step>
          <Step n={3}>Bấm Thêm, rồi mở Modebt AI từ màn hình chính</Step>
        </View>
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
