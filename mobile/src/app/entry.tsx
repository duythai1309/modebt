import { Pressable, View } from "react-native";
import { router } from "expo-router";
import {
  BookOpen,
  Camera,
  ChevronRight,
  Keyboard as KeyboardIcon,
  Mic,
  ReceiptText,
  Sparkles,
} from "lucide-react-native";
import { Page, Title, H, Card, T, Btn, C, s } from "../../components/ui";
import { VoiceHero } from "../../components/cards";
import { useLedger, emptyDraft } from "../../lib/state";
import { useChat } from "../../lib/chat-state";
import { CHAT_PROMPTS } from "../../lib/chat";

/** "Trợ lý AI": every AI entry point in one place — speak, ask, scan, or type. */
export default function Assistant() {
  const { data, canWrite, setDraft, setScan } = useLedger();
  const { session } = useChat();
  const overdue = (data?.reports.overdueCollect ?? 0) > 0;
  const prompts = [
    ...(overdue ? ["Khách nào quá hẹn lâu nhất?"] : []),
    ...CHAT_PROMPTS,
  ].slice(0, 5);
  function ask(q: string) {
    session.send(q);
    router.push("/ask");
  }
  return (
    <Page>
      <Title
        title="Trợ lý AI"
        kicker="Nói, hỏi hoặc chụp — Modebt lo phần sổ"
      />
      {canWrite && <VoiceHero />}

      <H>Hỏi về sổ của bạn</H>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hỏi AI"
        onPress={() => router.push("/ask")}
        style={({ pressed }) => [
          s.card,
          {
            padding: 14,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            minHeight: 56,
          },
          pressed && { opacity: 0.85 },
        ]}
      >
        <Sparkles size={20} color={C.brand} />
        <T style={{ flex: 1, color: C.muted }}>Anh/chị muốn hỏi điều gì?</T>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hỏi bằng giọng nói"
          onPress={() =>
            router.push({ pathname: "/listening", params: { mode: "ask" } })
          }
          style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            backgroundColor: C.tint,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Mic size={20} color={C.brand} />
        </Pressable>
      </Pressable>
      <View style={{ gap: 8, marginTop: 10 }}>
        {prompts.map((q) => (
          <Pressable
            key={q}
            accessibilityRole="button"
            accessibilityLabel={q}
            onPress={() => ask(q)}
            style={({ pressed }) => [
              {
                minHeight: 48,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: "#EBCFE0",
                backgroundColor: "white",
                paddingHorizontal: 14,
                paddingVertical: 10,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              },
              pressed && { backgroundColor: C.tint },
            ]}
          >
            <T
              weight="semi"
              style={{ flex: 1, color: C.brand, fontSize: 15, lineHeight: 21 }}
            >
              {q}
            </T>
            <ChevronRight size={16} color={C.brand} />
          </Pressable>
        ))}
      </View>

      {canWrite && (
        <>
          <H>Chụp để ghi nhanh</H>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {(
              [
                [
                  "Chụp sổ cũ",
                  "AI đọc từng dòng trong sổ giấy",
                  "/scan-book",
                  BookOpen,
                ],
                [
                  "Chụp hóa đơn",
                  "Nhập hàng chịu từ phiếu giao",
                  "/scan-invoice",
                  ReceiptText,
                ],
              ] as const
            ).map(([label, hint, path, Icon]) => (
              <Pressable
                key={path}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => {
                  setScan(null);
                  router.push(path);
                }}
                style={({ pressed }) => [
                  { flex: 1 },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Card style={{ padding: 14, gap: 6, minHeight: 124 }}>
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 12,
                      backgroundColor: C.tint,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon size={20} color={C.brand} />
                  </View>
                  <T weight="bold" style={{ fontSize: 16, lineHeight: 22 }}>
                    {label}
                  </T>
                  <T style={{ fontSize: 13, lineHeight: 18, color: C.muted }}>
                    {hint}
                  </T>
                </Card>
              </Pressable>
            ))}
          </View>
          <View style={{ marginTop: 6 }}>
            <Btn
              tone="link"
              onPress={() => {
                setDraft(emptyDraft());
                router.push("/manual");
              }}
            >
              Nhập bằng tay
            </Btn>
          </View>
          <Card
            style={{ backgroundColor: C.tint, borderColor: "#F3D3E5", gap: 6 }}
          >
            <View
              style={{ flexDirection: "row", gap: 8, alignItems: "center" }}
            >
              <KeyboardIcon size={16} color="#755368" />
              <T weight="bold" style={{ color: "#755368", fontSize: 13 }}>
                MẸO KHI NÓI
              </T>
            </View>
            <T style={{ fontSize: 17, lineHeight: 25 }}>
              “Quán cơm Bình Dân trả bảy mươi nghìn.”
            </T>
            <T style={{ fontSize: 14, lineHeight: 20, color: C.muted }}>
              Nói tên, việc (mua chịu / trả / nhập hàng) và số tiền. Modebt tách
              sẵn để bạn kiểm tra trước khi lưu.
            </T>
          </Card>
          <View
            style={{
              flexDirection: "row",
              gap: 6,
              alignItems: "center",
              marginTop: 8,
            }}
          >
            <Camera size={14} color={C.muted} />
            <T style={{ fontSize: 13, color: C.muted, flex: 1 }}>
              AI chỉ gợi ý; số tiền luôn do bạn xác nhận trước khi ghi vào sổ.
            </T>
          </View>
        </>
      )}
    </Page>
  );
}
