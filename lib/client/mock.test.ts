import { expect, it } from "vitest";
import { mock } from "./mock";
import { qrField } from "./qr";
it("sổ mới trống, chỉ thêm mẫu một lần và không ghi đè dữ liệu", async () => {
  expect(await mock.listCustomers()).toHaveLength(0);
  expect(await mock.seedDemo()).toEqual({ created: 6 });
  await expect(mock.seedDemo()).rejects.toMatchObject({
    status: 409,
    message: "Sổ đã có khách",
  });
  expect(await mock.listCustomers()).toHaveLength(6);
});
it("ghi nợ rồi nhận tiền tăng số dư 30.000đ", async () => {
  const c = (await mock.listCustomers({ q: "lan" }))[0];
  await mock.createEntry({
    customerId: c.id,
    kind: "credit",
    amount: 50000,
    items: [],
    source: "manual",
  });
  await mock.createEntry({
    customerId: c.id,
    kind: "payment",
    amount: 20000,
    items: [],
    source: "manual",
  });
  expect((await mock.getCustomer(c.id)).customer.balance).toBe(
    c.balance + 30000,
  );
});
it("tìm không dấu", async () =>
  expect((await mock.listCustomers({ q: "chi lan" }))[0].name).toBe("Chị Lan"));
it("hủy và ghi lại giữ dấu vết, thu hồi link chặn xem sổ", async () => {
  const c = await mock.createCustomer({ name: "Khách sửa sai" });
  const old = await mock.createEntry({
    customerId: c.id,
    kind: "credit",
    amount: 50000,
    items: [],
    source: "manual",
  });
  const corrected = await mock.voidEntry(old.id, {
    reason: "Nhầm tiền",
    replacement: { kind: "credit", amount: 40000, items: [], source: "manual" },
  });
  expect(corrected.replacement?.replacesEntryId).toBe(old.id);
  const detail = await mock.getCustomer(c.id);
  expect(detail.customer.balance).toBe(40000);
  expect(detail.entries).toHaveLength(2);
  expect(detail.entries.find((e) => e.id === old.id)?.voidReason).toBe(
    "Nhầm tiền",
  );
  const { token } = await mock.getShareLink(c.id);
  expect((await mock.getStatement(token)).entries).toHaveLength(1);
  await mock.revokeShareLink(token);
  await expect(mock.getStatement(token)).rejects.toThrow(
    "Link không còn hiệu lực",
  );
});
it("lời nhắc của mọi giọng luôn khớp số dư mới nhất sau nợ, trả và hoàn tác", async () => {
  const c = await mock.createCustomer({ name: "Khách kiểm tra số dư" });
  const credit = await mock.createEntry({
    customerId: c.id,
    kind: "credit",
    amount: 85000,
    items: [],
    source: "manual",
  });
  const payment = await mock.createEntry({
    customerId: c.id,
    kind: "payment",
    amount: 20000,
    items: [],
    source: "manual",
  });
  for (const tone of ["gentle", "clear", "firm"] as const) {
    const draft = await mock.draftReminder(c.id, tone);
    expect(draft.balance).toBe((await mock.getCustomer(c.id)).customer.balance);
    expect(draft.message).toContain("65.000đ");
  }
  const link=await mock.getShareLink(c.id);
  const statement=await mock.getStatement(link.token);
  expect(statement.balance).toBe(65000);
  expect(qrField(statement.vietqr!.payload,'54')).toBe('65000');
  await mock.voidEntry(payment.id, { reason: "Hoàn tác" });
  expect((await mock.draftReminder(c.id, "gentle")).message).toContain(
    "85.000đ",
  );
  await mock.voidEntry(credit.id, { reason: "Hoàn tác" });
  expect((await mock.draftReminder(c.id, "gentle")).balance).toBe(0);
});
