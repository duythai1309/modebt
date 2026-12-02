import type { RiskReason } from "@/lib/contracts";
import { explainRisk } from "@/lib/core/ledger";
import { numericValues } from "./reminder";
import { plainText } from "./persona";
import { redactPhones, getAi, type Ai, logAiFallback } from "./client";
export async function explainRiskAi(
  reasons: RiskReason[],
  name: string,
  ai: Ai | null = getAi(),
): Promise<string> {
  const fallback = explainRisk(reasons, name);
  if (!ai || !reasons.length) return fallback;
  try {
    const response = await ai.client.responses.create({
      model: ai.model,
      store: false,
      instructions:
        "Viết đúng một câu giải thích rủi ro công nợ bằng tiếng Việt, dưới 300 ký tự. Chỉ diễn đạt lại dữ kiện JSON, giữ nguyên tên và số, không dùng chữ 'nợ' (dùng 'chưa thu', 'chưa thanh toán'), không thêm dự đoán hay xúc phạm.",
      input: redactPhones(JSON.stringify({ name, reasons, fallback })),
      max_output_tokens: 300,
    });
    const text = plainText(response.output_text);
    const allowed = reasons.map((r) => r.value);
    if (
      text &&
      text.length <= 300 &&
      text.includes(name) &&
      numericValues(text).every((v) => allowed.includes(v))
    )
      return text;
  } catch (error) {
    logAiFallback("risk", error);
    /* Keep the rule-based explanation. */
  }
  return fallback;
}
