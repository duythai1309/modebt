import { describe, expect, it } from "vitest";
import { crc16, vietqrPayload } from "./vietqr";

describe("crc16", () => {
  it("matches the CCITT-FALSE check value", () =>
    expect(crc16("123456789")).toBe("29B1"));
});

describe("vietqrPayload", () => {
  const p = vietqrPayload({
    bin: "970422",
    account: "0123456789",
    amount: 85_000,
    memo: "Trả nợ chị Lan",
  });
  it("is dynamic with amount", () =>
    expect(p.startsWith("000201010212")).toBe(true));
  it("has the NAPAS merchant block", () =>
    expect(p).toContain(
      "38540010A00000072701240006970422011001234567890208QRIBFTTA",
    ));
  it("has currency, amount, country", () => {
    expect(p).toContain("5303704");
    expect(p).toContain("540585000");
    expect(p).toContain("5802VN");
  });
  it("has an ascii memo", () => expect(p).toContain("62180814TRA NO CHI LAN"));
  it("ends with a valid CRC", () =>
    expect(p.slice(-4)).toBe(crc16(p.slice(0, -4))));
  it("is static without amount", () =>
    expect(
      vietqrPayload({ bin: "970422", account: "0123456789" }).startsWith(
        "000201010211",
      ),
    ).toBe(true));
});

it("supports aggregated ledger balances above the per-entry limit", () => {
  expect(
    vietqrPayload({
      bin: "970422",
      account: "0123456789",
      amount: 20_000_000_000,
    }),
  ).toContain("20000000000");
});
