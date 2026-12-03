import { describe, expect, it } from "vitest";
import { dayPart, greetShop, pickWish, wishesFor } from "./wishes";

describe("wishes", () => {
  it("chọn lời chúc đúng buổi (giờ Việt Nam) và không lặp câu lần trước", () => {
    expect(dayPart(new Date("2026-12-03T01:00:00Z"))).toBe("sang"); // 8h
    expect(dayPart(new Date("2026-12-03T05:30:00Z"))).toBe("trua"); // 12h30
    expect(dayPart(new Date("2026-12-03T09:00:00Z"))).toBe("chieu"); // 16h
    expect(dayPart(new Date("2026-12-03T14:00:00Z"))).toBe("toi"); // 21h
    const night = new Date("2026-12-03T14:00:00Z");
    const a = pickWish(night, () => 0);
    const b = pickWish(night, () => 0);
    expect(wishesFor("toi")).toContain(a);
    expect(b).not.toBe(a);
    for (const part of ["sang", "trua", "chieu", "toi"] as const)
      expect(wishesFor(part).length).toBeGreaterThanOrEqual(15);
  });
  it("ghép lời chào với tên quán", () => {
    expect(greetShop("Chào buổi tối", "Tạp hóa Phú Lộc")).toBe("Chào buổi tối, Tạp hóa Phú Lộc");
    expect(greetShop("Chào buổi tối", "  ")).toBe("Chào buổi tối");
    expect(greetShop("Chào buổi tối", "Tiệm của tôi")).toBe("Chào buổi tối");
  });
});
