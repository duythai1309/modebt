import { expect, it, vi } from "vitest";
vi.mock("expo-crypto", () => ({ randomUUID: () => "x" }));
import { historyText } from "./agent-session";

it("carries OCR document and pending proposals into the next request", () => {
  const f = (value: unknown) => ({ value, confidence: 1 });
  const text = historyText({
    reply: "Bạn kiểm tra hoá đơn rồi xác nhận nhé.",
    cards: [
      {
        type: "document",
        doc: {
          seller: { name: f("NPP Hoàng Long") },
          total: f(1250000),
          issueDate: f("2026-12-01"),
          items: [{}, {}],
        },
      },
    ],
    actions: [{ title: "Nhập hàng NPP Hoàng Long 1.250.000đ" }],
    toolsUsed: [],
    suggestions: [],
    usedAi: true,
  } as never);
  expect(text).toContain("NPP Hoàng Long");
  expect(text).toContain("1250000");
  expect(text).toContain(
    "Đề xuất chờ xác nhận: Nhập hàng NPP Hoàng Long 1.250.000đ",
  );
});
