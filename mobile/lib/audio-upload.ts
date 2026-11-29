import { Platform } from "react-native";
import { File } from "expo-file-system";
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
export async function audioForm(uri: string) {
  const form = new FormData();
  if (Platform.OS === "web") {
    const blob = await (await fetch(uri)).blob();
    if (!blob.size || blob.size > MAX_AUDIO_BYTES)
      throw new Error(
        "Bản ghi trống hoặc vượt quá 4 MB. Bạn nói ngắn hơn nhé.",
      );
    const type = blob.type.includes("mp4") ? "audio/mp4" : "audio/webm";
    form.append(
      "audio",
      new Blob([blob], { type }),
      type === "audio/mp4" ? "ghi-am.m4a" : "ghi-am.webm",
    );
  } else {
    const file = new File(uri);
    if (!file.exists || !file.size || file.size > MAX_AUDIO_BYTES)
      throw new Error(
        "Bản ghi trống hoặc vượt quá 4 MB. Bạn nói ngắn hơn nhé.",
      );
    form.append("audio", {
      uri,
      type: "audio/mp4",
      name: "ghi-am.m4a",
    } as unknown as Blob);
  }
  return form;
}
export function discardAudio(uri: string | null) {
  if (!uri) return;
  try {
    if (Platform.OS === "web") URL.revokeObjectURL(uri);
    else {
      const f = new File(uri);
      if (f.exists) f.delete();
    }
  } catch {}
}
