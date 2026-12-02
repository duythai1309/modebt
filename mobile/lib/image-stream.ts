import type { AgentImageEvent, AgentResponse } from "../shared/contracts";
export class ImageStreamError extends Error {}
function event(raw: unknown): AgentImageEvent {
  if (!raw || typeof raw !== "object" || !("stage" in raw))
    throw new ImageStreamError("Phản hồi ảnh chưa hợp lệ.");
  const e = raw as AgentImageEvent;
  if (e.stage === "error") {
    if (typeof e.error !== "string")
      throw new ImageStreamError("Phản hồi ảnh chưa hợp lệ.");
    return e;
  }
  if (
    (e.stage !== "draft" && e.stage !== "final") ||
    !e.response ||
    typeof e.response.reply !== "string" ||
    !Array.isArray(e.response.actions) ||
    !Array.isArray(e.response.cards)
  )
    throw new ImageStreamError("Phản hồi ảnh chưa hợp lệ.");
  if (e.stage === "draft")
    return {
      ...e,
      response: {
        ...e.response,
        actions: e.response.actions.map((a) => ({ ...a, draft: true })),
      },
    };
  if (
    e.response.actions.some((a) => a.draft) ||
    e.response.cards.some((c) => c.type === "document" && c.doc.pending?.length)
  )
    throw new ImageStreamError("Ảnh chưa kiểm tra xong. Bạn gửi lại nhé.");
  return e;
}
export async function readImageStream(
  response: Response,
  onEvent: (e: AgentImageEvent) => void,
  signal?: AbortSignal,
): Promise<AgentResponse> {
  const reader = response.body?.getReader();
  if (!reader)
    throw new ImageStreamError("Trình duyệt chưa đọc được phản hồi ảnh.");
  const decoder = new TextDecoder();
  let buffer = "",
    bytes = 0,
    drafts = 0;
  const abort = () => void reader.cancel();
  signal?.addEventListener("abort", abort, { once: true });
  const line = (text: string) => {
    let e: AgentImageEvent;
    try {
      e = event(JSON.parse(text));
    } catch (error) {
      throw error instanceof ImageStreamError
        ? error
        : new ImageStreamError("Phản hồi ảnh chưa hợp lệ.");
    }
    if (e.stage === "error") throw new ImageStreamError(e.error);
    if (e.stage === "draft") {
      // Vòng 15b: server có thể gửi 2 bản nháp (đầu hoá đơn, rồi đủ dòng hàng); mỗi bản thay thẻ cũ.
      if (++drafts > 3) throw new ImageStreamError("Phản hồi ảnh bị lặp.");
    }
    onEvent(e);
    return e.stage === "final" ? e.response : undefined;
  };
  try {
    while (true) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const { done, value } = await reader.read();
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      bytes += value?.length ?? 0;
      if (bytes > 8 * 1024 * 1024)
        throw new ImageStreamError("Phản hồi ảnh quá lớn.");
      buffer += done
        ? decoder.decode()
        : decoder.decode(value, { stream: true });
      let i: number;
      while ((i = buffer.indexOf("\n")) >= 0) {
        const text = buffer.slice(0, i).trim();
        buffer = buffer.slice(i + 1);
        if (text) {
          const final = line(text);
          if (final) return final;
        }
      }
      if (done) {
        if (buffer.trim()) {
          const final = line(buffer.trim());
          if (final) return final;
        }
        throw new ImageStreamError("Chưa kiểm tra xong ảnh. Bạn gửi lại nhé.");
      }
    }
  } finally {
    signal?.removeEventListener("abort", abort);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
