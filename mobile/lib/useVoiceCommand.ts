import { useEffect, useState, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import {
  RecordingPresets,
  useAudioRecorder,
  useAudioRecorderState,
  setAudioModeAsync,
} from "expo-audio";
import { beginRecording } from "./recording-start";
import { audioForm, discardAudio } from "./audio-upload";
import {
  VoiceCommand,
  voiceLevel,
  type VoiceCommandState,
} from "./voice-command";
import { webVoiceLevel, WebVoiceRecorder } from "./web-voice";
import { api, MOCK } from "./client";
export type VoiceCommandValue = {
  state: VoiceCommandState;
  level: number;
  start(): Promise<void>;
  stop(): Promise<string>;
};
export function useVoiceCommand(): VoiceCommandValue {
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  });
  const status = useAudioRecorderState(recorder, 100);
  const [webRecorder] = useState(() => new WebVoiceRecorder());
  const [voice] = useState(
    () =>
      new VoiceCommand({
        begin: (signal) =>
          MOCK
            ? Promise.resolve(true)
            : Platform.OS === "web"
              ? webRecorder.begin(signal)
              : beginRecording(recorder, signal),
        finish: async () => {
          if (MOCK) return "mock://voice";
          if (Platform.OS === "web") return webRecorder.finish();
          if (recorder.isRecording) await recorder.stop();
          if (!recorder.uri)
            throw new Error("Chưa có bản ghi. Bạn thử nói lại nhé.");
          return recorder.uri;
        },
        transcribe: async (uri, signal) => {
          const form = MOCK ? new FormData() : await audioForm(uri);
          if (signal.aborted) throw new Error("Đã hủy lần ghi này.");
          return (await api.transcribe(form, signal)).text;
        },
        discard: (uri) => {
          if (!MOCK) discardAudio(uri);
        },
        release: async () => {
          if (!MOCK) {
            if (Platform.OS === "web") {
              await webRecorder.release();
              return;
            }
            if (recorder.isRecording) await recorder.stop().catch(() => {});
            await setAudioModeAsync({ allowsRecording: false });
            discardAudio(recorder.uri);
          }
        },
      }),
  );
  const state = useSyncExternalStore(
    voice.subscribe,
    voice.getSnapshot,
    voice.getSnapshot,
  );
  useEffect(() => {
    voice.activate();
    const listener = AppState.addEventListener("change", (s) => {
      if (s === "background" && voice.getSnapshot() !== "idle")
        voice.interrupt();
    });
    return () => {
      listener.remove();
      voice.close();
    };
  }, [voice]);
  const [tick, setTick] = useState(0);
  const needsWave =
    state === "listening" &&
    Platform.OS === "web" &&
    (MOCK ||
      typeof status.metering !== "number" ||
      !Number.isFinite(status.metering));
  useEffect(() => {
    if (!needsWave) return;
    const timer = setInterval(() => setTick((t) => t + 1), 120);
    return () => clearInterval(timer);
  }, [needsWave]);
  return {
    state,
    level:
      state === "listening"
        ? needsWave
          ? webVoiceLevel(tick)
          : MOCK
            ? 0.45
            : voiceLevel(status.metering)
        : 0,
    start: voice.start,
    stop: voice.stop,
  };
}

export type { VoiceCommandState } from "./voice-command";
