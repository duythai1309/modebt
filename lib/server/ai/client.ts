import OpenAI from "openai";
export type Ai = { client: OpenAI; model: string };
export function getAi(): Ai | null {
  if (typeof window !== "undefined")
    throw new Error("Chỉ dùng AI trên máy chủ");
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  const model = process.env.OPENAI_MODEL?.trim();
  return apiKey && model
    ? { client: new OpenAI({ apiKey, timeout: 10000, maxRetries: 0 }), model }
    : null;
}
export function redactPhones(text: string): string {
  return text.replace(
    /(?<!\d)(?:\+?84|0)(?:[ .-]*\d){9}(?!\d)/g,
    "[đã ẩn SĐT]",
  );
}

// Every AI feature falls back to rules on error. Log why (status/code only, never user text),
// otherwise a model that rejects every call looks exactly like a working one.
export function logAiFallback(feature: string, error: unknown) {
  const e = error as { status?: number; code?: string; name?: string; message?: string };
  console.warn("[ai-fallback]", feature, e?.status ?? "", e?.code ?? e?.name ?? "", String(e?.message ?? "").slice(0, 160));
}
