import { describe, expect, it } from "vitest";
import { PageContext } from "@/lib/contracts";
import {
  assistantVisible,
  cleanContext,
  maskPhones,
  routeContext,
  sanitizeContext,
  summarizeVisibleText,
} from "./page-context";

describe("page assistant context privacy and routing", () => {
  it("masks local, spaced and international phone numbers but preserves amounts", () => {
    for (const phone of [
      "0901234567",
      "090 123 4567",
      "+84 901 234 567",
      "84.901.234.567",
      "024 1234 5678",
    ])
      expect(maskPhones(`Liên hệ ${phone}`)).toBe(
        `Liên hệ •••••••${phone.replace(/\D/g, "").slice(-3)}`,
      );
    expect(maskPhones("Còn 1000000000đ, đã trả 1.200.000đ, 50.000đ")).toBe(
      "Còn 1000000000đ, đã trả 1.200.000đ, 50.000đ",
    );
  });
  it("extracts visible text without hidden nodes or editable/control text", () => {
    expect(
      summarizeVisibleText([
        { text: "  Khách hàng\n Chị Lan " },
        { text: "0901234567" },
        { text: "Mật khẩu bí mật", hidden: true },
        { text: "Gửi", interactive: true },
        { text: "  Còn 50.000đ " },
      ]),
    ).toBe("Khách hàng Chị Lan •••••••567 Còn 50.000đ");
  });
  it("strips controls and limits all outbound context, including registered data", () => {
    const result = sanitizeContext({
      path: "/customers",
      kind: "customers",
      title: "0901234567\u0000Tên",
      summary: "x".repeat(5000),
      selection: "0901234567 " + "y".repeat(600),
      view: { search: "0901234567 " + "z".repeat(100) },
    });
    expect(result.title).not.toContain("0901234567");
    expect(result.summary).toHaveLength(4000);
    expect(result.selection).toHaveLength(500);
    expect(result.view?.search).toHaveLength(80);
    expect(PageContext.safeParse(result).success).toBe(true);
    expect(cleanContext("\n  A\u0001 B  ")).toBe("A B");
  });
  it("maps every supported page, identifying party and reminder by UUID", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(routeContext(`/customers/${id}`)).toMatchObject({
      kind: "customer",
      partyId: id,
    });
    expect(routeContext(`/customers/${id}/remind`)).toMatchObject({
      kind: "remind",
      partyId: id,
    });
    expect(routeContext(`/suppliers/${id}`)).toMatchObject({
      kind: "supplier",
      partyId: id,
    });
    expect(routeContext("/customers/not-a-uuid").partyId).toBeUndefined();
    for (const name of [
      "so",
      "customers",
      "suppliers",
      "cashflow",
      "reports",
      "import",
      "settings",
      "ask",
    ]) {
      expect(assistantVisible(`/${name}`)).toBe(true);
      expect(
        PageContext.safeParse({ ...routeContext(`/${name}`), summary: "" })
          .success,
      ).toBe(true);
    }
    for (const path of [
      "/",
      "/s/secret",
      "/login",
      "/join",
      "/ai",
      "/ai/foo",
      "/customers-fake",
    ])
      expect(assistantVisible(path)).toBe(false);
  });
});

describe("window context", () => {
  it("keeps only intersecting viewport/scroll rectangles, including partial visibility", async () => {
    const { intersectRect } = await import("./page-context");
    const viewport = { top: 0, left: 0, right: 390, bottom: 844 };
    expect(
      intersectRect({ top: 830, left: 10, right: 100, bottom: 860 }, viewport),
    ).toEqual({ top: 830, left: 10, right: 100, bottom: 844 });
    expect(
      intersectRect({ top: 844, left: 0, right: 100, bottom: 900 }, viewport),
    ).toBeUndefined();
    expect(
      intersectRect({ top: 0, left: -50, right: 0, bottom: 20 }, viewport),
    ).toBeUndefined();
    const scroll = intersectRect(viewport, {
      top: 100,
      left: 20,
      right: 300,
      bottom: 200,
    })!;
    expect(
      intersectRect({ top: 210, left: 30, right: 80, bottom: 240 }, scroll),
    ).toBeUndefined();
  });
  it("masks phones and bounds all three window fields without requiring them on legacy requests", () => {
    const result = sanitizeContext({
      path: "/so",
      kind: "overview",
      title: "Tổng quan",
      summary: "",
      window: {
        viewport: "0901234567 " + "v".repeat(2100),
        dialog: "+84 901 234 567 " + "d".repeat(1600),
        focus: "090 123 4567 " + "f".repeat(250),
      },
    });
    expect([
      result.window?.viewport?.length,
      result.window?.dialog?.length,
      result.window?.focus?.length,
    ]).toEqual([2000, 1500, 200]);
    for (const value of Object.values(result.window!))
      expect(value).toMatch(/^•••••••567 /);
    expect(PageContext.safeParse(result).success).toBe(true);
    expect(
      sanitizeContext({
        path: "/so",
        kind: "overview",
        title: "Tổng quan",
        summary: "",
      }).window,
    ).toBeUndefined();
  });
});
