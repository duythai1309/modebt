import { it, expect } from "vitest";
import { notificationPlan, dueWeeks } from "./notification-plan";
const d = {
  supplierId: "s",
  supplierName: "Thành Công",
  dueDate: "2027-01-01",
  amount: 600000,
};
it("schedules at 08:00 Vietnam one day before due, combines same supplier/date and skips past reminders", () => {
  const p = notificationPlan(
    [d, { ...d, amount: 400000 }, { ...d, dueDate: "2026-11-01" }],
    "shop",
    new Date("2026-12-30T05:00:00Z"),
  );
  expect(p).toHaveLength(1);
  expect(p[0].date.toISOString()).toBe("2026-12-31T01:00:00.000Z");
  expect(p[0].body).toContain("1.000.000đ");
  expect(p[0].identifier).toContain("shop:s:2027-01-01");
  expect(
    notificationPlan([d], "shop", new Date("2026-12-31T02:00:00Z")),
  ).toEqual([]);
});
it("groups by Vietnam calendar weeks across a year boundary", () => {
  expect(
    dueWeeks([d, { ...d, dueDate: "2027-01-04" }]).map(([w]) => w),
  ).toEqual(["2026-12-28", "2027-01-04"]);
});
