import { useChat } from "../../lib/chat-state";
import { useEffect, useRef, useState } from "react";
import { View, AppState, AccessibilityInfo, Animated } from "react-native";
import {
  AudioModule,
  useAudioRecorder,
  useAudioRecorderState,
  RecordingPresets,
  setAudioModeAsync,
} from "expo-audio";
import { BUY_QUESTION } from "../../components/r3";
import { router, useLocalSearchParams } from "expo-router";
import { Page, Title, T, Card, Btn, ErrorNote } from "../../components/ui";
import { useLedger, emptyDraft } from "../../lib/state";
import { api, MOCK } from "../../lib/client";
import {
  SAMPLE_TRANSCRIPT,
  MISHEARD_TRANSCRIPT,
  MOCK_MISHEARD,
} from "../../lib/mock";
import { audioForm, discardAudio } from "../../lib/audio-upload";
const heights = [
  8, 16, 11, 25, 38, 20, 48, 26, 54, 36, 15, 32, 46, 24, 18, 43, 28, 12, 35, 21,
  9,
];
function Wave({ active }: { active: boolean }) {
  const [fade] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let animation: Animated.CompositeAnimation | undefined;
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!reduced && active && mounted) {
        animation = Animated.loop(
          Animated.sequence([
            Animated.timing(fade, {
              toValue: 0.45,
              duration: 700,
              useNativeDriver: true,
            }),
            Animated.timing(fade, {
              toValue: 1,
              duration: 700,
              useNativeDriver: true,
            }),
          ]),
        );
        animation.start();
      }
    });
    return () => {
      mounted = false;
      animation?.stop();
    };
  }, [active, fade]);
  return (
    <Animated.View
      accessibilityLabel={active ? "Đang ghi âm" : "Âm thanh"}
      style={{
        opacity: fade,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
        height: 90,
        marginBottom: 10,
      }}
    >
      {heights.map((h, i) => (
        <View
          key={i}
          style={{
            height: h,
            width: 5,
            borderRadius: 3,
            backgroundColor: "#F3A8D0",
          }}
        />
      ))}
    </Animated.View>
  );
}
export default function Listening() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const askMode = mode === "ask";
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const status = useAudioRecorderState(recorder, 200);
  const { acceptParsed, setDraft } = useLedger();
  const { session: chat } = useChat();
  const [phase, setPhase] = useState<
    "permission" | "recording" | "transcribe" | "parse" | "error"
  >("permission");
  const [error, setError] = useState("");
  const active = useRef(true);
  const working = useRef(false);
  const started = useRef(false);
  const stopRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    active.current = true;
    let cancelled = false;
    async function start() {
      try {
        if (!MOCK) {
          const grant = await AudioModule.requestRecordingPermissionsAsync();
          if (!grant.granted)
            throw new Error(
              "Chưa có quyền micrô. Cho phép Modebt trong Cài đặt hoặc nhập bằng tay.",
            );
          if (cancelled) return;
          await setAudioModeAsync({
            allowsRecording: true,
            playsInSilentMode: true,
            allowsBackgroundRecording: false,
          });
          await recorder.prepareToRecordAsync();
          if (cancelled) return;
          recorder.record({ forDuration: 60 });
          started.current = true;
        }
        if (!cancelled) {
          if (!askMode) setDraft(emptyDraft());
          setPhase("recording");
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Chưa bật được micrô.");
          setPhase("error");
        }
      }
    }
    void start();
    const listener = AppState.addEventListener("change", (s) => {
      if (s !== "active" && started.current) {
        started.current = false;
        void recorder
          .stop()
          .catch(() => {})
          .finally(() => discardAudio(recorder.uri));
        if (active.current) {
          setError("Đã dừng ghi khi rời ứng dụng. Bạn có thể nói lại.");
          setPhase("error");
        }
      }
    });
    return () => {
      cancelled = true;
      active.current = false;
      listener.remove();
      if (started.current) {
        started.current = false;
        void recorder
          .stop()
          .catch(() => {})
          .finally(() => discardAudio(recorder.uri));
      } else if (!working.current) discardAudio(recorder.uri);
      if (!MOCK)
        void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    };
  }, [recorder, setDraft, askMode]);
  async function finish() {
    if (working.current || phase !== "recording") return;
    working.current = true;
    setError("");
    setPhase("transcribe");
    let uri: string | null = null;
    try {
      if (!MOCK) {
        await recorder.stop();
        started.current = false;
        uri = recorder.uri;
        if (!uri) throw new Error("Chưa có bản ghi. Bạn thử nói lại nhé.");
      }
      if (!active.current) return;
      const form = MOCK ? new FormData() : await audioForm(uri!);
      if (!active.current) return;
      const transcription = await api.transcribe(form);
      if (!active.current) return;
      const text = askMode && MOCK ? BUY_QUESTION : transcription.text.trim();
      if (!text)
        throw new Error("Chưa nghe rõ. Bạn nói lại hoặc nhập bằng tay nhé.");
      setPhase("parse");
      if (askMode) {
        if (!chat.send(text))
          throw new Error("AI đang trả lời câu trước. Bạn thử lại sau nhé.");
        router.replace("/ask");
        return;
      }
      const parsed = await api.parseEntry(text);
      if (!active.current) return;
      await acceptParsed(text, parsed);
      if (!active.current) return;
      router.replace("/review");
    } catch (e) {
      if (active.current) {
        setError(e instanceof Error ? e.message : "Chưa xử lý được bản ghi.");
        setPhase("error");
      }
    } finally {
      discardAudio(uri);
      working.current = false;
    }
  }
  useEffect(() => {
    stopRef.current = finish;
  });
  useEffect(() => {
    if (!MOCK && status.durationMillis >= 59000 && phase === "recording")
      void stopRef.current();
  }, [status.durationMillis, phase]);
  const processing = phase === "transcribe" || phase === "parse";
  return (
    <Page>
      <Title
        title={
          phase === "recording"
            ? "Đang nghe…"
            : phase === "permission"
              ? "Mở micrô…"
              : processing
                ? "Đang hiểu lời nói…"
                : "Ghi giọng nói"
        }
        kicker={askMode ? "Hỏi AI · Giọng nói" : "Ghi giọng nói · Bước 1/2"}
      />
      <Card
        style={{
          backgroundColor: "#48132F",
          borderWidth: 0,
          paddingVertical: 24,
        }}
      >
        <Wave active={phase === "recording"} />
        <T style={{ color: "#FBE5F0", textAlign: "center", marginBottom: 10 }}>
          {MOCK
            ? "Lời vừa nghe · Mẫu minh họa"
            : phase === "recording"
              ? `Đang ghi · ${Math.floor(status.durationMillis / 1000)} / 60 giây`
              : "Ghi âm để chuyển thành khoản ghi"}
        </T>
        <T
          weight="bold"
          style={{
            color: "white",
            fontSize: 23,
            lineHeight: 31,
            textAlign: "center",
            marginBottom: 24,
          }}
        >
          {MOCK
            ? `“${askMode ? BUY_QUESTION : MOCK_MISHEARD ? MISHEARD_TRANSCRIPT : SAMPLE_TRANSCRIPT}”`
            : "Nói tên đối tác, loại khoản và số tiền. Nội dung sẽ hiện sau khi chuyển thành chữ."}
        </T>
        <Btn
          tone="white"
          disabled={phase !== "recording"}
          onPress={() => void finish()}
        >
          {phase === "transcribe"
            ? "Đang chuyển thành chữ…"
            : phase === "parse"
              ? "Đang tách khoản ghi…"
              : phase === "permission"
                ? "Đang xin quyền micrô…"
                : askMode
                  ? "Nói xong · Hỏi"
                  : "Nói xong · Kiểm tra"}
        </Btn>
      </Card>
      <ErrorNote text={error} />
      {phase === "error" && (
        <Btn
          tone="outline"
          onPress={() => {
            router.replace(askMode ? "/ask" : "/entry");
          }}
        >
          Nói lại
        </Btn>
      )}
      <Btn
        tone="link"
        disabled={processing}
        onPress={() => router.replace(askMode ? "/ask" : "/entry")}
      >
        Hủy lần ghi này
      </Btn>
      <Card style={{ marginTop: 8 }}>
        <T weight="bold">Không dùng được micrô?</T>
        <T style={{ marginVertical: 6 }}>
          {askMode
            ? "Modebt dùng micrô để chuyển câu hỏi thành chữ. Bạn cũng có thể gõ trong Hỏi AI."
            : "Modebt dùng micrô để chuyển lời nói thành khoản ghi. Bạn luôn kiểm tra trước khi lưu."}
        </T>
        <Btn
          tone="link"
          disabled={processing}
          onPress={() => {
            if (askMode) router.replace("/ask");
            else {
              setDraft(emptyDraft());
              router.replace("/manual");
            }
          }}
        >
          {askMode ? "Gõ câu hỏi" : "Nhập bằng tay"}
        </Btn>
      </Card>
    </Page>
  );
}
