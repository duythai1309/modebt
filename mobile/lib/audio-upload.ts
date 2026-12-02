import { Platform } from "react-native";
import { File } from "expo-file-system";
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
export async function audioForm(uri: string) {
  const form = new FormData();
  if (Platform.OS === "web") {
    const response = await fetch(uri);
    if (!response.ok)
      throw new Error("Chưa đọc được bản ghi. Bạn thử nói lại nhé.");
    const blob = await response.blob();
    if (!blob.size || blob.size > MAX_AUDIO_BYTES)
      throw new Error(
        "Bản ghi trống hoặc vượt quá 4 MB. Bạn nói ngắn hơn nhé.",
      );
    const type = blob.type.split(";")[0].trim().toLowerCase();
    if (!["audio/mp4", "audio/webm"].includes(type))
      throw new Error(
        "Trình duyệt chưa hỗ trợ định dạng ghi âm này. Bạn nhập bằng tay nhé.",
      );
    form.append(
      "audio",
      blob,
      type === "audio/mp4" ? "voice.mp4" : "voice.webm",
    );
  } else {
    const file = new File(uri);
    if (!file.exists || !file.size || file.size > MAX_AUDIO_BYTES)
      throw new Error(
        "Bản ghi trống hoặc vượt quá 4 MB. Bạn nói ngắn hơn nhé.",
      );
    form.append("audio", file, "ghi-am.m4a");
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
