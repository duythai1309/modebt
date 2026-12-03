import { describe, expect, it } from "vitest";
import { detectDevice, guideFor, otherKind } from "./install-guide";

const IOS26_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const IOS17_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15";
const ZALO =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo iOS/598";
const CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1";

describe("detectDevice", () => {
  it("Safari 26 freezes the OS as 18_6: Version/26 means iOS 26", () => {
    expect(detectDevice(IOS26_SAFARI)).toMatchObject({ kind: "ios-26", safari: true, ipad: false });
  });
  it("iOS 17 Safari uses the Share-button steps", () => {
    expect(detectDevice(IOS17_SAFARI)).toMatchObject({ kind: "ios-18", safari: true });
  });
  it("iPad reporting a Mac user agent is still an iPad", () => {
    expect(detectDevice(IPAD_DESKTOP_UA, 5)).toMatchObject({ ipad: true, kind: "ios-18" });
    expect(detectDevice(IPAD_DESKTOP_UA, 0).ipad).toBe(false);
  });
  it("Zalo and Chrome are flagged so the guide asks to open Safari", () => {
    expect(detectDevice(ZALO)).toMatchObject({ safari: false, app: "Zalo", kind: "ios-26" });
    expect(detectDevice(CHROME)).toMatchObject({ safari: false, app: "Chrome" });
  });
});

describe("guideFor", () => {
  it("iOS 26 goes through ••• → Chia sẻ and keeps the web-app switch on", () => {
    const g = guideFor("ios-26");
    expect(g.steps.join(" ")).toMatch(/•••.*Chia sẻ.*Thêm vào MH chính.*Mở dưới dạng ứng dụng web/s);
  });
  it("older iOS uses the Share button; iPad says top right", () => {
    expect(guideFor("ios-18").steps[0]).toMatch(/Chia sẻ.*thanh dưới cùng/);
    expect(guideFor("ios-18", true).steps[0]).toMatch(/góc trên bên phải/);
  });
  it("always offers the other version", () => {
    expect(otherKind("ios-26")).toBe("ios-18");
    expect(otherKind("ios-18")).toBe("ios-26");
  });
});
