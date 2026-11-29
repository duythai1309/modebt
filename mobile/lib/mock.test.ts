import { it, expect } from "vitest";
import { createMobileMock, SAMPLE_TRANSCRIPT } from "./mock";
import { SME_IDS } from "../shared/mock";
const clock = () => new Date("2026-11-29T05:00:00Z");
it("starts empty and seeds exactly the shared SME receivables and payable schedule", async () => {
  const m = createMobileMock(clock);
  expect(await m.listCustomers()).toEqual([]);
  await m.seedDemo();
  expect(await m.getReports()).toMatchObject({
    totalOutstanding: 730000,
    totalPayable: 2650000,
    dueWithin7Days: 1450000,
    aging: { d0_7: 190000, d8_30: 240000, d31plus: 300000 },
  });
  expect((await m.listCustomers({ role: "supplier" })).length).toBe(4);
  await expect(m.seedDemo()).rejects.toThrow();
});
it("transcribes the labelled mock sentence and parses payment and supplier due date", async () => {
  const m = createMobileMock(clock);
  await m.seedDemo();
  expect(await m.transcribe(new FormData())).toEqual({
    text: SAMPLE_TRANSCRIPT,
  });
  expect((await m.parseEntry(SAMPLE_TRANSCRIPT)).parsed).toMatchObject({
    kind: "payment",
    amount: 70000,
  });
  expect(
    (
      await m.parseEntry(
        "Nhập hàng Đại lý nước giải khát Thành Công 600k hẹn 15 ngày",
      )
    ).parsed,
  ).toMatchObject({ kind: "purchase", amount: 600000, dueDate: "2026-12-14" });
});
it("saves purchase/payment, updates reminder balance and supports non-destructive undo", async () => {
  const m = createMobileMock(clock);
  await m.seedDemo();
  const e = await m.createEntry({
    customerId: SME_IDS.supplier,
    kind: "payout",
    amount: 400000,
  });
  expect((await m.getReports()).dueWithin7Days).toBe(1050000);
  await m.voidEntry(e.id, { reason: "Hoàn tác" });
  expect((await m.getReports()).dueWithin7Days).toBe(1450000);
  await m.createEntry({
    customerId: SME_IDS.riceShop,
    kind: "credit",
    amount: 85000,
  });
  expect((await m.draftReminder(SME_IDS.riceShop, "gentle")).message).toContain(
    "155.000đ",
  );
  await expect(
    m.createEntry({
      customerId: SME_IDS.supplier,
      kind: "credit",
      amount: 1000,
    }),
  ).rejects.toThrow();
  await expect(m.draftReminder(SME_IDS.supplier, "gentle")).rejects.toThrow();
});

it("reproduces the real-backend misheard name with a ranked candidate", async () => {
  const { MISHEARD_TRANSCRIPT } = await import("./mock");
  const m = createMobileMock(clock, { misheard: true });
  await m.seedDemo();
  const { text } = await m.transcribe(new FormData());
  expect(text).toBe(MISHEARD_TRANSCRIPT);
  const parsed = await m.parseEntry(text);
  expect(parsed.parsed).toMatchObject({
    customerName: "Ăn cơm bìm dân",
    kind: "payment",
    amount: 70000,
    confidence: 0.94,
  });
  expect(parsed.candidates).toEqual([
    { id: SME_IDS.riceShop, name: "Quán cơm Bình Dân" },
  ]);
});
