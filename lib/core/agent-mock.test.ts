import { expect, it } from "vitest";
import { mockAgent, agentDate } from "./agent-mock";
const ctx = { now: "2026-12-02T17:01:00Z", parties: [] };
it("parses Friday, relative dates and month end in Vietnam", () => {
  expect(
    ["hẹn thứ 6", "hạn 15 ngày", "cuối tháng"].map((s) =>
      agentDate(s, "2026-12-03"),
    ),
  ).toEqual(["2026-12-04", "2026-12-18", "2026-12-31"]);
});
it.each([
  ["ghi anh Tuấn mua chịu 50k hẹn thứ 6", "credit", 50000],
  [
    "nhập 2 thùng nước của đại lý Thành Công 600k hạn 15 ngày",
    "purchase",
    600000,
  ],
  ["nhận tiền từ cô Lan 100k", "payment", 100000],
  ["trả NCC Thành Công 90k", "payout", 90000],
])("đề xuất %s", (text, kind, amount) => {
  const req = {
    messages: [{ role: "user" as const, text: String(text) }],
    source: "text" as const,
  };
  expect(mockAgent(req, ctx).actions[0].entry).toMatchObject({ kind, amount });
  expect(mockAgent(req, { ...ctx, viewer: true }).actions).toEqual([]);
});
