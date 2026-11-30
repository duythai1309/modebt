import { expect, it } from "vitest";
import { normalizePhone, hasPhone } from "./phone";
it.each(["0912 345 678", "+84 912.345.678", "84912345678", "(0912)-345-678"])(
  "normalizes %s to one account key",
  (v) => expect(normalizePhone(v)).toBe("+84912345678"),
);
it.each([
  null,
  123,
  "",
  "+12025550123",
  "02912345678",
  "091234567",
  "09123456789",
  "abc0912345678",
  "0912345678<script>",
])("rejects invalid %s", (v) => expect(normalizePhone(v)).toBeNull());
it("gate requires canonical metadata", () => {
  expect(hasPhone({ user_metadata: { modebt_phone: "+84912345678" } })).toBe(
    true,
  );
  expect(hasPhone({ user_metadata: { modebt_phone: "0912345678" } })).toBe(
    false,
  );
});
