import { expect, it } from "vitest";
import { createMobileMock } from "./mock";
const instant = "2026-12-02T05:00:00Z";
const request = (text: string) => ({
  messages: [{ role: "user" as const, text }],
  source: "text" as const,
});
it("mock proposes without mutation, confirms edited amount once and supports undo", async () => {
  const m = createMobileMock(() => new Date(instant));
  await m.seedDemo();
  const rice = (await m.listCustomers()).find(
    (c) => c.name === "Quán cơm Bình Dân",
  )!;
  const response = await m.agent(request("Quán cơm Bình Dân trả 70k"));
  const a = response.actions[0];
  expect(a.entry?.amount).toBe(70000);
  expect((await m.getCustomer(rice.id)).customer.balance).toBe(70000);
  const result = await m.confirmAction(a.id, { amount: 60000 });
  const duplicate = await m.confirmAction(a.id, { amount: 1000 });
  expect(duplicate.entry?.id).toBe(result.entry?.id);
  expect((await m.getCustomer(rice.id)).customer.balance).toBe(10000);
  await m.voidEntry(result.undo!.entryId, { reason: "Hoàn tác" });
  expect((await m.getCustomer(rice.id)).customer.balance).toBe(70000);
});
it("mock ambiguous names require selection; supplier purchase keeps its role/date", async () => {
  const m = createMobileMock(() => new Date(instant));
  await m.seedDemo();
  await m.createCustomer({ name: "Anh Tuấn A" });
  const b = await m.createCustomer({ name: "Anh Tuấn B" });
  const a = (await m.agent(request("Ghi Anh Tuấn mua chịu 50k"))).actions[0];
  expect(a.candidates).toHaveLength(2);
  await expect(m.confirmAction(a.id, {})).rejects.toThrow("chọn");
  const result = await m.confirmAction(a.id, { partyId: b.id, amount: 40000 });
  expect(result.entry?.customerId).toBe(b.id);
  const buy = (
    await m.agent(
      request("Nhập của Đại lý nước giải khát Thành Công 600k hạn 15 ngày"),
    )
  ).actions[0];
  expect(buy.entry).toMatchObject({
    role: "supplier",
    kind: "purchase",
    amount: 600000,
    dueDate: "2026-12-17",
  });
});
it("cancel, expiration and foreign action IDs never mutate the ledger", async () => {
  let now = new Date(instant);
  const m = createMobileMock(() => now);
  await m.seedDemo();
  const before = (await m.getReports()).totalOutstanding;
  const a = (await m.agent(request("Quán cơm Bình Dân trả 70k"))).actions[0];
  await m.cancelAction(a.id);
  await expect(m.confirmAction(a.id, {})).rejects.toThrow();
  const b = (await m.agent(request("Quán cơm Bình Dân trả 70k"))).actions[0];
  now = new Date(now.getTime() + 16 * 60000);
  await expect(m.confirmAction(b.id, {})).rejects.toThrow("hết hạn");
  const other = createMobileMock(() => now);
  await expect(other.confirmAction(b.id, {})).rejects.toThrow("sổ này");
  expect((await m.getReports()).totalOutstanding).toBe(before);
});
it("viewer gets read cards and cannot propose or confirm writes; reminder confirmation only drafts", async () => {
  const m = createMobileMock(() => new Date(instant));
  await m.seedDemo();
  const a = (await m.agent(request("Nhắc Quán cơm Bình Dân"))).actions[0];
  const before = (await m.getReports()).totalOutstanding;
  const r = await m.confirmAction(a.id, {
    message: "Bạn kiểm tra khoản 70.000đ giúp em nhé.",
  });
  expect(r.reminder?.message).toContain("70.000đ");
  expect(r.entry).toBeUndefined();
  expect((await m.getReports()).totalOutstanding).toBe(before);
  const viewer = createMobileMock(() => new Date(instant));
  await viewer.joinShop({ code: "135790" });
  expect(
    (await viewer.agent(request("Tiền đang có bao nhiêu?"))).cards[0].type,
  ).toBe("totals");
  const blocked = await viewer.agent(request("Quán cơm Bình Dân trả 70k"));
  expect(blocked.actions).toEqual([]);
  expect(blocked.reply).toContain("chỉ có quyền xem");
  await expect(viewer.confirmAction(a.id, {})).rejects.toThrow();
});
it("unknown customer becomes an explicit new-party credit proposal, with parsed Friday promise", async () => {
  const m = createMobileMock(() => new Date(instant));
  await m.seedDemo();
  const before = (await m.listCustomers()).length;
  const a = (
    await m.agent(request("Anh Tuấn mua chịu 50 nghìn, hẹn thứ 6 trả"))
  ).actions[0];
  expect(a.entry).toMatchObject({
    partyId: null,
    partyName: "Anh Tuấn",
    role: "customer",
    kind: "credit",
    amount: 50000,
    dueDate: "2026-12-04",
  });
  expect(a.title).toBe("Ghi Anh Tuấn mua chịu 50.000đ");
  expect(a.candidates).toEqual([]);
  expect((await m.listCustomers()).length).toBe(before);
  const result = await m.confirmAction(a.id, {});
  expect(result.party?.name).toBe("Anh Tuấn");
  expect(result.entry?.kind).toBe("credit");
  expect(result.promise?.dueDate).toBe("2026-12-04");
  const detail = await m.getCustomer(result.entry!.customerId);
  expect(detail.customer.balance).toBe(50000);
  expect(detail.promises).toHaveLength(1);
  const again = await m.confirmAction(a.id, {});
  expect(again.entry?.id).toBe(result.entry?.id);
  expect((await m.listCustomers()).length).toBe(before + 1);
});
it("a similar name stays unselected and can explicitly create the spoken name", async () => {
  const m = createMobileMock(() => new Date(instant));
  await m.seedDemo();
  const similar = await m.createCustomer({ name: "Anh Tuấn A" });
  const a = (
    await m.agent(request("Anh Tuấn mua chịu 50 nghìn, hẹn thứ 6 trả"))
  ).actions[0];
  expect(a.entry?.partyId).toBeNull();
  expect(a.entry?.partyName).toBe("Anh Tuấn");
  expect(a.candidates.map((c) => c.partyId)).toEqual([similar.id]);
  await expect(m.confirmAction(a.id, {})).rejects.toThrow("chọn");
  const result = await m.confirmAction(a.id, {
    createParty: true,
    partyId: null,
  });
  expect(result.party?.name).toBe("Anh Tuấn");
  expect(result.entry?.customerId).not.toBe(similar.id);
  expect((await m.getCustomer(similar.id)).customer.balance).toBe(0);
});
it("image mock returns a typed document and pending supplier purchase; confirmation is required and idempotent", async () => {
  const m = createMobileMock(() => new Date(instant));
  await m.seedDemo();
  const before = (await m.getReports()).totalPayable;
  const form = new FormData();
  form.set("text", "Ghi hoá đơn hạn 15 ngày");
  const response = await m.agentImage(form),
    a = response.actions[0];
  const card = response.cards[0];
  expect(card.type).toBe("document");
  if (card.type === "document") {
    expect(card.doc.total.value).toBe(600000);
    expect(card.doc.checks.every((c) => c.ok)).toBe(true);
  }
  expect(a.entry).toMatchObject({
    role: "supplier",
    kind: "purchase",
    amount: 600000,
    dueDate: "2026-12-17",
  });
  expect((await m.getReports()).totalPayable).toBe(before);
  const result = await m.confirmAction(a.id, {});
  expect(result.entry?.amount).toBe(600000);
  expect((await m.getReports()).totalPayable).toBe(before + 600000);
  expect((await m.confirmAction(a.id, {})).entry?.id).toBe(result.entry?.id);
});

it("plan selection, retries, scoped IDs and batch undo are safe in the demo ledger", async () => {
  const m = createMobileMock(() => new Date(instant));
  await m.seedDemo();
  const before = (await m.getReports()).totalPayable;
  const r = await m.agent(request("Lập kế hoạch trả nhà cung cấp"));
  const c = r.cards.find((c) => c.type === "plan");
  expect(c?.type).toBe("plan");
  if (c?.type !== "plan") return;
  expect(c.plan.items.length).toBeGreaterThan(1);
  const ids = [c.plan.items[0].id];
  await expect(
    m.confirmPlan(c.plan.id, {
      itemIds: ["00000000-0000-4000-8000-000000000099"],
    }),
  ).rejects.toThrow();
  const result = await m.confirmPlan(c.plan.id, { itemIds: ids });
  expect(result.results).toHaveLength(1);
  expect(result.failed).toEqual([]);
  const again = await m.confirmPlan(c.plan.id, { itemIds: ids });
  expect(again.results[0].entry?.id).toBe(result.results[0].entry?.id);
  expect((await m.getReports()).totalPayable).toBe(
    before - result.results[0].entry!.amount,
  );
  await m.undoPlan(c.plan.id);
  await m.undoPlan(c.plan.id);
  expect((await m.getReports()).totalPayable).toBe(before);
  const other = createMobileMock(() => new Date(instant));
  await expect(
    other.confirmPlan(c.plan.id, { itemIds: ids }),
  ).rejects.toThrow();
});
it.each([
  "Hôm nay nên thu ai trước?",
  "Chốt sổ cuối ngày",
  "Đối chiếu với Quán cơm Bình Dân",
  "Tuần tới có đủ tiền không",
  "Dọn sổ giúp mình",
  "Xếp hạng khách",
  "Dự báo dòng tiền",
  "Tuổi khoản chưa thu",
  "Lời lỗ tháng này",
  "So sánh tuần",
  "Tìm giao dịch",
])(
  "new skill/read mock %s has no suggestion chips or premature write",
  async (text) => {
    const m = createMobileMock(() => new Date(instant));
    await m.seedDemo();
    const before = await m.getReports();
    const r = await m.agent(request(text));
    expect(r.cards.length).toBeGreaterThan(0);
    expect(r.suggestions).toEqual([]);
    expect(r.reply).not.toMatch(/Anh\/chị|(?<![\p{L}])nợ(?![\p{L}])|Đã ghi/iu);
    expect((await m.getReports()).totalPayable).toBe(before.totalPayable);
  },
);
