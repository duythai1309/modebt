import { expect, it } from "vitest";
import {
  monthCells,
  monthRange,
  shiftMonth,
  dueLabel,
  groupDays,
  swipeMonth,
  buildMockCalendar,
} from "./calendar";
import { today } from "./format";
import { createMobileMock } from "./mock";
it("Monday-first month, leap year and year transitions", () => {
  expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  expect(monthRange("2024-02").to).toBe("2024-02-29");
  const cells = monthCells("2026-12");
  expect(cells[0]).toBeNull();
  expect(cells[1]).toBe("2026-12-01");
  expect(cells.length % 7).toBe(0);
});
it("date labels use VN date boundaries and swipe ignores vertical scrolling", () => {
  const vn = today(new Date("2026-11-30T17:30:00Z"));
  expect(vn).toBe("2026-12-01");
  expect(dueLabel(null, vn)).toBe("Chưa hẹn ngày");
  expect(dueLabel(vn, vn)).toBe("Hôm nay");
  expect(dueLabel("2026-12-04", vn)).toBe("Còn 3 ngày");
  expect(dueLabel("2026-11-26", vn)).toBe("Quá hạn 5 ngày");
  expect(swipeMonth(-80, 2)).toBe(1);
  expect(swipeMonth(80, 2)).toBe(-1);
  expect(swipeMonth(25, 100)).toBe(0);
});
it("calendar returns today, missed before range, next week and next month with live balances", async () => {
  const m = createMobileMock(() => new Date("2026-12-01T05:00:00Z"));
  await m.seedDemo();
  const cal = await m.getCalendar("2026-12-01", "2027-01-31");
  expect(
    cal.events.some((e) => e.status === "today" && e.amount === 70000),
  ).toBe(true);
  expect(cal.overdue).toHaveLength(2);
  expect(cal.events.some((e) => e.date === "2027-01-02")).toBe(true);
  expect(cal.events.some((e) => e.kind === "pay")).toBe(true);
  const groups = groupDays(cal.events);
  expect(groups[0][0]).toBe("2026-12-01");
  const rice = (await m.listCustomers()).find(
    (c) => c.name === "Quán cơm Bình Dân",
  )!;
  await m.createEntry({ customerId: rice.id, kind: "payment", amount: 70000 });
  expect(
    (await m.getCalendar("2026-12-01", "2026-12-31")).events.some(
      (e) => e.partyId === rice.id,
    ),
  ).toBe(false);
});
it("bounds date range and excludes settled/missed promises; respects payable FIFO result", async () => {
  const m = createMobileMock(() => new Date("2026-12-01T05:00:00Z"));
  await m.seedDemo();
  const cs = await m.listCustomers();
  const c = cs[0];
  const cal = buildMockCalendar({
    from: "2026-12-01",
    to: "2026-12-31",
    now: "2026-12-01",
    customers: cs,
    promises: [
      {
        id: "p",
        customerId: c.id,
        amount: c.balance + 1,
        dueDate: "2026-12-01",
        status: "open",
      },
    ],
    payableSchedule: [
      {
        supplierId: "s",
        supplierName: "NCC",
        dueDate: "2026-12-01",
        amount: 100,
      },
    ],
  });
  expect(cal.events.map((e) => e.kind)).toEqual(["collect", "pay"]);
  expect(cal.events[0].amount).toBe(c.balance);
  expect(() =>
    buildMockCalendar({
      customers: [],
      promises: [],
      payableSchedule: [],
      from: "2026-02-30",
      to: "2026-03-01",
    }),
  ).toThrow();
  await expect(m.getCalendar("2026-01-01", "2026-04-01")).rejects.toThrow(
    "62 ngày",
  );
  const report = await m.getReports();
  expect(report.overdueCollect).toBe(100000);
  expect(report.collectWithin7Days).toBe(120000);
});
