import { expect, it } from "vitest";
import { collectionPriority, type LedgerDetail } from "./collection";
const now = new Date("2026-11-28T10:00:00+07:00");
function detail(
  id: string,
  days: number,
  level: "low" | "medium" | "high",
  due?: string,
): LedgerDetail {
  return {
    customer: {
      role: "customer",
      nextDue: null,
      id,
      name: id,
      phone: null,
      note: null,
      createdAt: now.toISOString(),
      balance: 100000,
      oldestUnpaidAt: new Date(now.getTime() - days * 86400000).toISOString(),
      lastPaymentAt: null,
      risk: {
        score: level === "high" ? 80 : 0,
        level,
        reasons: [],
        explanation: "",
      },
    },
    entries: [],
    promises: due
      ? [
          {
            id: "p",
            customerId: id,
            amount: 100000,
            dueDate: due,
            status: "open",
          },
        ]
      : [],
  };
}
it("hẹn đến hạn đứng trước rủi ro cao và nợ cũ, tối đa 3 khách", () => {
  const result = collectionPriority(
    [
      detail("cũ", 90, "medium"),
      detail("cao", 45, "high"),
      detail("hẹn", 3, "low", "2026-11-28"),
      detail("khác", 2, "low"),
    ],
    now,
  );
  expect(result.map((x) => x.customer.id)).toEqual(["hẹn", "cao", "cũ"]);
  expect(result[0].reason).toBe("Đến hẹn trả tiền");
  expect(result[1].reason).toBe("Chưa thu 45 ngày");
});
it("loại khách đã hết nợ và hẹn tương lai không được ưu tiên trước khách cao", () => {
  const paid = detail("hết", 100, "high");
  paid.customer.balance = 0;
  expect(
    collectionPriority(
      [paid, detail("mai", 2, "low", "2026-11-29"), detail("cao", 40, "high")],
      now,
    ).map((x) => x.customer.id),
  ).toEqual(["cao", "mai"]);
});
