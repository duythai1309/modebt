import { expect, it } from "vitest";
import { normalizePhone, phoneEmail, phoneFromEmail, formatPhone } from "./phone-login";
it("normalizes Vietnamese mobile numbers in the usual spellings", () => {
  for (const v of ["0912345678", "0912 345 678", "+84912345678", "84 912.345.678", "(091) 234-5678"])
    expect(normalizePhone(v)).toBe("0912345678");
  for (const v of ["", "12345", "0212345678", "09123456789", "abc"]) expect(normalizePhone(v)).toBeNull();
});
it("maps a number to one stable account email and back", () => {
  expect(phoneEmail("0912345678")).toBe("sdt0912345678@phone.modebt.test");
  expect(phoneFromEmail(phoneEmail("0912345678"))).toBe("0912345678");
  expect(phoneFromEmail("demo@so-no.test")).toBeNull();
  expect(phoneFromEmail(null)).toBeNull();
  expect(formatPhone("0912345678")).toBe("0912 345 678");
});
