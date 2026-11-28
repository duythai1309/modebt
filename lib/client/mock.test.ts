import { beforeEach, expect, it } from "vitest";
import { createMock, SME_IDS } from "./mock";
import { qrField } from "./qr";
let mock: ReturnType<typeof createMock>;
beforeEach(() => {
  mock = createMock(() => new Date("2026-11-28T10:00:00+07:00"));
});
it("mở sổ trống, seed 6 khách + 4 nhà cung cấp đúng số liệu artboard", async () => {
  expect(await mock.listCustomers()).toHaveLength(0);
  expect(await mock.seedDemo()).toEqual({ created: 10 });
  const r = await mock.getReports();
  expect(r.totalOutstanding).toBe(730000);
  expect(r.aging).toEqual({ d0_7: 190000, d8_30: 240000, d31plus: 300000 });
  expect(r.totalPayable).toBe(2650000);
  expect(r.dueWithin7Days).toBe(1450000);
  expect(await mock.listCustomers({ role: "supplier" })).toHaveLength(4);
  await expect(mock.seedDemo()).rejects.toMatchObject({ status: 409 });
});
it("Thành Công chia hai kỳ đúng sau thanh toán FIFO và hoàn tác", async () => {
  await mock.seedDemo();
  const id = SME_IDS.supplier;
  let r = await mock.getCustomer(id);
  expect(r.customer.balance).toBe(1200000);
  expect(r.customer.nextDue).toEqual({ dueDate: "2026-12-01", amount: 600000 });
  expect(
    (await mock.getReports()).payableSchedule
      .filter((x) => x.supplierId === id)
      .map((x) => x.amount),
  ).toEqual([600000, 600000]);
  const e = await mock.createEntry({
    customerId: id,
    kind: "payout",
    amount: 700000,
  });
  r = await mock.getCustomer(id);
  expect(r.customer.balance).toBe(500000);
  expect(r.customer.nextDue).toEqual({ dueDate: "2026-12-13", amount: 500000 });
  await mock.voidEntry(e.id, { reason: "Hoàn tác" });
  expect((await mock.getCustomer(id)).customer.balance).toBe(1200000);
});
it("ràng buộc role/kind và link chỉ cho khách hàng", async () => {
  await mock.seedDemo();
  await expect(
    mock.createEntry({
      customerId: SME_IDS.supplier,
      kind: "credit",
      amount: 50000,
    }),
  ).rejects.toThrow("Loại giao dịch");
  await expect(
    mock.createEntry({
      customerId: SME_IDS.coffee,
      kind: "purchase",
      amount: 50000,
    }),
  ).rejects.toThrow("Loại giao dịch");
  await expect(mock.getShareLink(SME_IDS.supplier)).rejects.toThrow(
    "Chỉ khách",
  );
  await expect(mock.draftReminder(SME_IDS.supplier, "gentle")).rejects.toThrow(
    "Không nhắc",
  );
});
it("ghi mua chịu, nhận tiền, sửa bằng hủy và ghi lại; nhắc và QR khớp số dư", async () => {
  await mock.seedDemo();
  const id = SME_IDS.riceShop;
  const e = await mock.createEntry({
    customerId: id,
    kind: "credit",
    amount: 50000,
  });
  await mock.createEntry({ customerId: id, kind: "payment", amount: 20000 });
  expect((await mock.getCustomer(id)).customer.balance).toBe(100000);
  for (const tone of ["gentle", "clear", "firm"] as const) {
    const r = await mock.draftReminder(id, tone);
    expect(r.message).toContain("100.000đ");
    expect(r.message).toContain("Kính gửi Quán cơm Bình Dân");
  }
  const { token } = await mock.getShareLink(id);
  expect(qrField((await mock.getStatement(token)).vietqr!.payload, "54")).toBe(
    "100000",
  );
  const corrected = await mock.voidEntry(e.id, {
    reason: "Ghi nhầm",
    replacement: { kind: "credit", amount: 40000, items: [], source: "manual" },
  });
  expect(corrected.replacement?.replacesEntryId).toBe(e.id);
  expect((await mock.getCustomer(id)).customer.balance).toBe(90000);
  await mock.revokeShareLink(token);
  await expect(mock.getStatement(token)).rejects.toThrow("Link không còn");
});
it("tìm không dấu theo role và nhập giọng nói nhận đúng nhà cung cấp", async () => {
  await mock.seedDemo();
  expect((await mock.listCustomers({ q: "goc pho" }))[0].name).toBe(
    "Quán cà phê Góc Phố",
  );
  expect(await mock.listCustomers({ q: "thanh cong" })).toHaveLength(0);
  expect(
    (await mock.parseEntry("nhập của Đại lý nước giải khát Thành Công 600k"))
      .parsed.kind,
  ).toBe("purchase");
  expect(
    (await mock.parseEntry("trả Đại lý nước giải khát Thành Công 200k")).parsed
      .kind,
  ).toBe("payout");
});
