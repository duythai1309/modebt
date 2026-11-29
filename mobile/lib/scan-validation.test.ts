import { it, expect } from "vitest";
import { reviewLines, importBody, validDay } from "./scan-validation";
import type { ScanLine } from "../shared/contracts";
const l: ScanLine = {
  partyName: "Quán cà phê Góc Phố",
  partyId: null,
  role: "customer",
  kind: "credit",
  amount: 330000,
  date: "2026-11-29",
  dueDate: null,
  items: [],
  confidence: 0.4,
  note: "Chữ mờ",
};
it("requires a human to check unclear lines and does not import zero amounts", () => {
  const rows = reviewLines([l, { ...l, amount: 0, confidence: 0.9 }]);
  expect(rows[1].selected).toBe(false);
  expect(() => importBody(rows)).toThrow("đối chiếu");
  rows[0].checked = true;
  const p = importBody(rows);
  expect(p.lines).toHaveLength(1);
  expect(p.lines[0].occurredAt).toBe("2026-11-29T05:00:00.000Z");
});
it("validates calendar dates and nonempty selections", () => {
  expect(validDay("2026-02-30")).toBe(false);
  expect(validDay("2028-02-29")).toBe(true);
  expect(() => importBody([])).toThrow();
  expect(() =>
    importBody(reviewLines([{ ...l, confidence: 1, date: "2026-02-30" }])),
  ).toThrow("Ngày");
});
