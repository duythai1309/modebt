import { it, expect } from "vitest";
import { createMobileMock } from "./mock";
const now = () => new Date("2026-11-29T05:00:00Z");
it("seeds the designed cash, monthly figures, incoming and shared devices", async () => {
  const m = createMobileMock(now);
  await m.seedDemo();
  expect(await m.getCash()).toMatchObject({
    total: 4200000,
    cash: 1800000,
    bank: 2400000,
    reserveForSuppliers: 2650000,
    profitEstimate: 500000,
    capital: 1050000,
    dueWithin7Days: 1450000,
  });
  expect(await m.getProfit()).toMatchObject({
    profit: 6300000,
    previousProfit: null,
  });
  expect((await m.getMembers()).members.map((m) => m.role)).toEqual([
    "owner",
    "editor",
    "viewer",
  ]);
  expect((await m.getIncoming()).length).toBe(2);
  expect(
    await m.askBuy({ question: "Nhập thêm 8 triệu bánh kẹo Tết được không?" }),
  ).toMatchObject({
    verdict: "partial",
    requestedAmount: 8000000,
    suggestedAmount: 3000000,
    paylaterSuggested: true,
  });
});
it("recalculates cash shortfall, profit and prior month without inventing missing data", async () => {
  const m = createMobileMock(now);
  expect((await m.getProfit()).profit).toBeNull();
  await m.seedDemo();
  expect(await m.updateCash({ cash: 100000, bank: 200000 })).toMatchObject({
    total: 300000,
    reserveForSuppliers: 300000,
    capital: 0,
    profitEstimate: 0,
    shortfall: 2350000,
  });
  await m.updateProfit({
    month: "2026-10",
    revenue: 100,
    cogs: 200,
    expenses: 100,
  });
  expect((await m.getProfit("2026-11")).previousProfit).toBe(-200);
});
it("imports only reviewed valid lines, atomically rejects role errors, tags scan source", async () => {
  const m = createMobileMock(now);
  await m.seedDemo();
  const scan = await m.scan(new FormData(), "invoice");
  const line = scan.lines[0];
  expect(line.items.reduce((s, i) => s + i.qty * (i.unitPrice ?? 0), 0)).toBe(
    850000,
  );
  const body = {
    partyName: line.partyName,
    partyId: line.partyId,
    role: line.role,
    kind: line.kind,
    amount: 850000,
    items: line.items,
    dueDate: line.dueDate,
  };
  const before = (await m.getReports()).totalPayable;
  await expect(
    m.importEntries({ lines: [body, { ...body, kind: "credit" }] }),
  ).rejects.toThrow();
  expect((await m.getReports()).totalPayable).toBe(before);
  const r = await m.importEntries({ lines: [body] });
  expect(r.createdEntries).toBe(1);
  expect((await m.getCustomer(line.partyId!)).entries[0]).toMatchObject({
    source: "scan",
    createdByLabel: "Máy chủ tiệm",
    dueDate: line.dueDate,
  });
});
it("requires explicit matching; confirms once, void restores pending and balances", async () => {
  const m = createMobileMock(now);
  await m.seedDemo();
  const rows = await m.getIncoming();
  const exact = rows.find((r) => r.memo === "GOC PHO TT")!;
  expect(exact.confident).toBe(true);
  const ambiguous = rows.find((r) => r.memo === "CK")!;
  expect(ambiguous.confident).toBe(false);
  expect(ambiguous.candidates).toHaveLength(2);
  const { entry } = await m.confirmIncoming(exact.id, {
    customerId: exact.candidates[0].customerId,
  });
  expect(entry?.source).toBe("bank");
  expect((await m.getReports()).totalOutstanding).toBe(400000);
  await expect(
    m.confirmIncoming(exact.id, { customerId: exact.candidates[0].customerId }),
  ).rejects.toThrow();
  await m.voidEntry(entry!.id, { reason: "Hoàn tác" });
  expect((await m.getIncoming()).map((i) => i.id)).toContain(exact.id);
  expect((await m.getReports()).totalOutstanding).toBe(730000);
  expect(
    (await m.confirmIncoming(ambiguous.id, { customerId: null })).entry,
  ).toBeNull();
  expect((await m.getReports()).totalOutstanding).toBe(730000);
});
it("invites join once with expiry; viewer cannot write or manage members", async () => {
  const owner = createMobileMock(now);
  await owner.seedDemo();
  const invite = await owner.createInvite({ role: "viewer", label: "Máy mới" });
  const other = createMobileMock(now);
  const joined = await other.joinShop({ code: invite.code });
  expect(joined.me.role).toBe("viewer");
  await expect(other.updateCash({ cash: 1, bank: 1 })).rejects.toThrow(
    "quyền xem",
  );
  await expect(
    other.createEntry({
      customerId: (await other.listCustomers())[0].id,
      kind: "credit",
      amount: 100,
    }),
  ).rejects.toThrow("quyền xem");
  await expect(
    other.createInvite({ role: "editor", label: "Máy nữa" }),
  ).rejects.toThrow("chủ tiệm");
  await expect(
    createMobileMock(now).joinShop({ code: invite.code }),
  ).rejects.toThrow("đã dùng");
  const exp = await owner.createInvite({
    role: "editor",
    label: "Máy hết hạn",
  });
  await expect(
    createMobileMock(() => new Date("2026-12-01T06:00:00Z")).joinShop({
      code: exp.code,
    }),
  ).rejects.toThrow("hết hạn");
});
it("weekly uses ledger figures and actual due schedule", async () => {
  const m = createMobileMock(now);
  await m.seedDemo();
  const w = await m.getWeekly();
  expect(w.collectFirst.reduce((s, c) => s + c.balance, 0)).toBe(550000);
  expect(w.dueSoon.reduce((s, d) => s + d.amount, 0)).toBe(1450000);
  expect(w.weekStart).toBe("2026-11-23");
  expect(w.attention).toHaveLength(3);
});
