import { describe, expect, it } from "vitest";
import {
  ASSISTANT_NAME,
  ownerCallName,
  thinkingWords,
  wordDelay,
} from "./thinking-text";

describe("ownerCallName", () => {
  it("lấy tên gọi từ tên chủ tài khoản", () => {
    expect(ownerCallName("PHAM DUY THAI")).toBe("Thai");
    expect(ownerCallName("  nguyen   thi ba ")).toBe("Ba");
  });
  it("tên tiệm, thiếu tên hoặc lạ thì không đoán", () => {
    expect(ownerCallName("TAP HOA PHU LOC")).toBeNull();
    expect(ownerCallName("CONG TY ABC")).toBeNull();
    expect(ownerCallName("THAI")).toBeNull();
    expect(ownerCallName("SHOP 123")).toBeNull();
    expect(ownerCallName(null)).toBeNull();
    expect(ownerCallName("")).toBeNull();
  });
});

describe("thinkingWords", () => {
  it("in đậm tên chủ tiệm và tên trợ lý", () => {
    const w = thinkingWords("Thai");
    expect(w.map((x) => x.text).join(" ")).toBe(
      `Thai chờ ${ASSISTANT_NAME} xíu nha...`,
    );
    expect(w.filter((x) => x.bold).map((x) => x.text)).toEqual([
      "Thai",
      ASSISTANT_NAME,
    ]);
  });
  it("không có tên: câu chung", () => {
    expect(
      thinkingWords(null)
        .map((x) => x.text)
        .join(" "),
    ).toBe("Bạn chờ mình xíu nha...");
  });
  it("chờ lâu: đổi câu nhẹ nhàng", () => {
    expect(
      thinkingWords("Thai", true)
        .map((x) => x.text)
        .join(" "),
    ).toBe("Mình đang xem sổ kỹ chút nha...");
  });
  it("nghỉ một nhịp trước từ cuối", () => {
    expect(wordDelay(0, 5)).toBe(0);
    expect(wordDelay(3, 5)).toBe(420);
    expect(wordDelay(4, 5)).toBe(4 * 140 + 550);
  });
});
