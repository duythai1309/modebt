import { correctVoiceNames } from "@/lib/core/voice-text";
import OpenAI from "openai";
import type { TranscribeResponse } from "@/lib/contracts";
import { HttpError } from "../http";
import { logAiFallback } from "./client";

type Transcriber = {
  model: string;
  create: (input: {
    file: File;
    model: string;
    language: string;
    prompt?: string;
  }) => Promise<{ text: string }>;
};
function getTranscriber(): Transcriber | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  const client = new OpenAI({ apiKey, timeout: 60000, maxRetries: 0 });
  return {
    model: process.env.OPENAI_TRANSCRIBE_MODEL?.trim() || "gpt-transcribe",
    create: (input) => client.audio.transcriptions.create(input),
  };
}
export async function transcribe(
  audio: FormDataEntryValue | null,
  ai: Transcriber | null = getTranscriber(),
  names: string[] = [],
): Promise<TranscribeResponse> {
  if (!(audio instanceof File) || audio.size === 0)
    throw new HttpError(400, "Vui lòng chọn tệp âm thanh");
  if (audio.size > 4 * 1024 * 1024)
    throw new HttpError(413, "Tệp âm thanh tối đa 4 MB");
  const mime = audio.type.split(";", 1)[0].trim().toLowerCase();
  if (
    !/\.(m4a|aac|mp4|webm|wav)$/i.test(audio.name) ||
    ![
      "audio/m4a",
      "audio/x-m4a",
      "audio/aac",
      "audio/mp4",
      "video/mp4",
      "audio/webm",
      "video/webm",
      "audio/wav",
      "audio/x-wav",
      "audio/wave",
    ].includes(mime)
  )
    throw new HttpError(
      400,
      "Chỉ hỗ trợ âm thanh m4a, aac, mp4, webm hoặc wav",
    );
  if (!ai) throw new HttpError(503, "Chưa cấu hình dịch vụ chuyển giọng nói");
  try {
    const result = await ai.create({
      file: new File([audio], audio.name, {
        type: mime,
        lastModified: audio.lastModified,
      }),
      model: ai.model,
      language: "vi",
      prompt:
        "Ghi sổ cửa hàng: mua chịu, trả, nhập hàng, hẹn, nghìn, triệu, thùng, két. Tên đối tác: " +
        names.slice(0, 50).join(", "),
    });
    return { text: correctVoiceNames(result.text, names) };
  } catch (error) {
    logAiFallback("transcribe", error);
    throw new HttpError(502, "Chưa chuyển được giọng nói. Vui lòng thử lại.");
  }
}
