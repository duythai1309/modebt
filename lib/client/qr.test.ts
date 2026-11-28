import { expect, it } from "vitest";
import { vietqrPayload } from "@/lib/core/vietqr";
import { qrField, qrMemo } from "./qr";
it("đọc số tiền và nội dung từ đúng QR hiện tại", () => {
  const payload = vietqrPayload({
    bin: "970422",
    account: "0123456789",
    amount: 65000,
    memo: "TRA NO LAN",
  });
  expect(qrField(payload, "54")).toBe("65000");
  expect(qrMemo(payload)).toBe("TRA NO LAN");
  expect(qrField("6208bad", "62")).toBeNull();
  expect(qrMemo("malformed")).toBeNull();
});
