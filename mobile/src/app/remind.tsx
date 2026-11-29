import { AiNote } from "../../components/r3";
import { useState, useEffect } from "react";
import { View, Share, Linking, Modal, Platform } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Page,
  Title,
  Card,
  T,
  Btn,
  Field,
  Choice,
  ErrorNote,
  C,
  s,
} from "../../components/ui";
import { PartyRow } from "../../components/cards";
import { useLedger } from "../../lib/state";
import { api, MOCK } from "../../lib/client";
import { day, today } from "../../lib/format";
import { shareReminder } from "../../lib/reminders";
import type { ReminderResponse, Tone, Channel } from "../../shared/contracts";
export default function Remind() {
  const params = useLocalSearchParams<{ id?: string }>();
  const { data, notify } = useLedger();
  const id =
    params.id ||
    data?.customers.find((c) => c.name === "Quán cơm Bình Dân")?.id ||
    data?.customers[0]?.id;
  const c = data?.customers.find((c) => c.id === id);
  const [tone, setTone] = useState<Tone>("gentle");
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState<ReminderResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Channel | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    if (!id) return;
    Promise.resolve().then(() => {
      if (live) {
        setLoading(true);
        setError("");
      }
    });
    api
      .draftReminder(id, tone)
      .then((r) => {
        if (live) {
          setMessage(r.message);
          setDraft(r);
        }
      })
      .catch((e) => {
        if (live)
          setError(e instanceof Error ? e.message : "Chưa soạn được lời nhắc.");
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [id, tone]);
  async function send(channel: Channel, confirmed = false) {
    if (busy || !id || !draft || !message.trim()) return;
    setBusy(true);
    setError("");
    try {
      const key = `modebt:last-reminder:${id}`;
      const last = Number(await AsyncStorage.getItem(key));
      if (!confirmed && last && Date.now() - last < 86400000) {
        setPending(channel);
        return;
      }
      setPending(null);
      const result = await shareReminder(channel, {
        copy: async () => {
          const ok = await Clipboard.setStringAsync(message.trim());
          if (!ok) throw new Error("Chưa sao chép được. Bạn thử lại nhé.");
        },
        share: async () => {
          try {
            const result = await Share.share({
              message: message.trim(),
              title: `Thông tin sổ · ${data?.shop.name ?? "Modebt"}`,
            });
            return (
              Platform.OS === "web" || result?.action === Share.sharedAction
            );
          } catch (e) {
            if (e instanceof Error && e.name === "AbortError") return false;
            throw e;
          }
        },
        remember: () => AsyncStorage.setItem(key, String(Date.now())),
        log: () =>
          api.logReminder({
            customerId: id,
            tone,
            channel,
            message: message.trim(),
          }),
      });
      if (result.completed)
        notify(
          result.logged
            ? channel === "copy"
              ? "Đã sao chép lời nhắc."
              : "Đã mở chia sẻ. Bạn chọn ứng dụng để gửi."
            : "Đã chia sẻ/sao chép; chưa ghi được nhật ký.",
        );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Chưa mở được chia sẻ. Bạn thử sao chép nhé.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page>
      <Title title="Nhắc thanh toán" kicker={`Sổ cửa hàng · ${day(today())}`} />
      {!c ? (
        <Card>
          <T>Chọn một khách trong sổ để soạn lời nhắc.</T>
          <Btn tone="link" onPress={() => router.push("/customers")}>
            Về sổ khách →
          </Btn>
        </Card>
      ) : (
        <Card>
          <AiNote />
          <T weight="bold" style={{ color: "#755368" }}>
            ĐỐI CHIẾU TRƯỚC KHI NHẮC
          </T>
          <PartyRow
            name={c.name}
            note={c.balance <= 0 ? "Đã thanh toán đủ" : "Khoản chưa thanh toán"}
            value={c.balance}
          />
          <View style={{ marginTop: 12 }}>
            <Field
              label="Nội dung gửi khách"
              value={message}
              onChangeText={setMessage}
              multiline
              maxLength={1000}
              editable={!loading && !busy}
            />
          </View>
          <Choice
            label="Giọng lời nhắc"
            value={tone}
            options={[
              { value: "gentle", label: "Nhẹ nhàng" },
              { value: "clear", label: "Rõ ràng" },
              { value: "firm", label: "Nghiêm túc" },
            ]}
            onChange={(v) => setTone(v as Tone)}
          />
          {loading && <T>Đang soạn lời nhắc…</T>}
          <ErrorNote text={error} />
          <Btn
            disabled={loading || busy || !message.trim()}
            onPress={() => void send("zalo")}
          >
            Chia sẻ qua Zalo
          </Btn>
          <Btn
            tone="outline"
            disabled={loading || busy || !message.trim()}
            onPress={() => void send("sms")}
          >
            Chia sẻ qua tin nhắn
          </Btn>
          <Btn
            tone="link"
            disabled={loading || busy || !message.trim()}
            onPress={() => void send("copy")}
          >
            Sao chép lời nhắc
          </Btn>
          <T style={{ color: C.muted }}>
            Chọn ứng dụng trong bảng chia sẻ của iPhone để gửi. Modebt không tự
            gửi tin.
          </T>
          {MOCK && (
            <T style={{ color: C.muted, marginTop: 8 }}>
              Chế độ mẫu: liên kết chỉ minh họa, không dùng để đối chiếu thật.
            </T>
          )}
          <Btn
            tone="link"
            disabled={!draft || MOCK}
            onPress={() => {
              if (draft)
                void Linking.openURL(draft.statementUrl).catch(() =>
                  setError("Chưa mở được bản đối chiếu."),
                );
            }}
          >
            Mở bản đối chiếu trên web
          </Btn>
          <Btn tone="link" onPress={() => router.replace("/customers")}>
            Về sổ khách →
          </Btn>
        </Card>
      )}
      <Modal
        visible={pending !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPending(null)}
      >
        <View style={[s.backdrop, { justifyContent: "center", padding: 20 }]}>
          <Card>
            <T weight="bold" style={{ fontSize: 20, lineHeight: 28 }}>
              Khách đã được nhắc trong 24 giờ qua. Bạn vẫn muốn nhắc tiếp?
            </T>
            <Btn
              onPress={() => {
                if (pending) void send(pending, true);
              }}
            >
              Vẫn nhắc tiếp
            </Btn>
            <Btn tone="outline" onPress={() => setPending(null)}>
              Để sau
            </Btn>
          </Card>
        </View>
      </Modal>
    </Page>
  );
}
