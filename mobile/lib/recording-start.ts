import { AppState, Platform } from "react-native";
import { AudioModule, setAudioModeAsync } from "expo-audio";

import { webMicError } from "./web-voice";

type Recorder = {
  prepareToRecordAsync(): Promise<void>;
  record(options: { forDuration: number }): void;
};

// iOS permission sheets temporarily make the app inactive. Do not start (and
// immediately stop via the lifecycle listener) until the sheet has gone away.
export function waitForForeground(signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);
  if (AppState.currentState === "active") return Promise.resolve(true);
  return new Promise((resolve) => {
    const finish = (ready: boolean) => {
      listener.remove();
      signal.removeEventListener("abort", cancel);
      resolve(ready);
    };
    const cancel = () => finish(false);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") finish(true);
    });
    signal.addEventListener("abort", cancel, { once: true });
    if (signal.aborted) cancel();
    else if (AppState.currentState === "active") finish(true);
  });
}

export async function beginRecording(recorder: Recorder, signal: AbortSignal) {
  let grant;
  try {
    grant = await AudioModule.requestRecordingPermissionsAsync();
  } catch (error) {
    if (Platform.OS === "web")
      throw new Error(webMicError(navigator.userAgent));
    throw error;
  }
  if (signal.aborted) return false;
  if (!grant.granted)
    throw new Error(
      Platform.OS === "web"
        ? webMicError(navigator.userAgent)
        : "Chưa có quyền micrô. Cho phép Modebt trong Cài đặt hoặc nhập bằng tay.",
    );
  if (!(await waitForForeground(signal))) return false;
  await setAudioModeAsync({
    allowsRecording: true,
    playsInSilentMode: true,
    allowsBackgroundRecording: false,
  });
  if (signal.aborted) return false;
  await recorder.prepareToRecordAsync();
  if (!(await waitForForeground(signal))) return false;
  recorder.record({ forDuration: 60 });
  return true;
}
