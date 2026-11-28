import { expect, it } from "vitest";
import { fallbackParse, parseEntry } from "./parse-entry";
it("understands supplier purchases and relative due dates without AI", () => {
  expect(
    fallbackParse(
      "nhập nước của đại lý Thành Công 600k hẹn 15 ngày",
      new Date("2026-11-28T17:30:00Z"),
    ),
  ).toMatchObject({
    kind: "purchase",
    amount: 600000,
    customerName: "Thành Công",
    dueDate: "2026-12-14",
  });
  expect(fallbackParse("lấy hàng của đại lý Thành Công 600k").kind).toBe(
    "purchase",
  );
  expect(fallbackParse("trả nhà cung cấp Sao Mai 850k")).toMatchObject({
    kind: "payout",
    customerName: "Sao Mai",
    amount: 850000,
  });
});
it("filters candidates by kind role", async () => {
  const r = await parseEntry(
    "trả đại lý Thành Công 100k",
    [
      { id: "c", name: "Thành Công", role: "customer" },
      { id: "s", name: "Thành Công", role: "supplier" },
    ],
    null,
  );
  expect(r.candidates.map((c) => c.id)).toEqual(["s"]);
});
