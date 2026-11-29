import { createMock } from "../shared/mock";
import { dueFromText, spokenAmount } from "./format";
import type { TranscribeResponse } from "../shared/contracts";
export const SAMPLE_TRANSCRIPT = "Quán cơm Bình Dân trả bảy mươi nghìn.";
export function createMobileMock(now: () => Date = () => new Date()) {
  const store = createMock(now);
  return {
    ...store,
    async transcribe(_audio: FormData): Promise<TranscribeResponse> {
      return { text: SAMPLE_TRANSCRIPT };
    },
    async parseEntry(text: string) {
      const result = await store.parseEntry(text);
      const spoken = result.parsed.amount ?? spokenAmount(text);
      return {
        ...result,
        warnings: spoken ? [] : result.warnings,
        parsed: {
          ...result.parsed,
          amount: spoken,
          confidence: spoken ? 0.85 : result.parsed.confidence,
          dueDate:
            result.parsed.kind === "purchase" ? dueFromText(text, now()) : null,
        },
      };
    },
  };
}
export const mock = createMobileMock();
