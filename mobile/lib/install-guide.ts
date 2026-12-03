/**
 * "Cài ra màn hình chính" on iPhone with Safari (the default we support). Safari's menus changed
 * in iOS 26, so pick the steps by version and always offer the other version's steps too.
 *
 * Facts (checked 2026-12):
 * - iOS 26 Safari: "Chia sẻ" is inside the "•••" menu next to the address bar; the add sheet has an
 *   "Open as Web App" switch, on by default.
 * - iOS 18 and earlier: Share button (square with an up arrow) in the toolbar; iPad: top right.
 * - Safari 26 freezes the OS version in its user agent, so "Version/NN" decides iOS 26.
 * - Zalo/Facebook in-app browsers and Chrome on old iOS cannot add to Home Screen: open in Safari.
 */
export type GuideKind = "ios-26" | "ios-18";
export type Guide = { kind: GuideKind; title: string; steps: string[]; note?: string };
export type Device = { kind: GuideKind; ipad: boolean; safari: boolean; app: string | null };

const NOT_SAFARI: [RegExp, string][] = [
  [/Zalo/i, "Zalo"],
  [/FBAN|FBAV|FB_IAB|Messenger/i, "Facebook"],
  [/Instagram/i, "Instagram"],
  [/musical_ly|TikTok|BytedanceWebview/i, "TikTok"],
  [/CriOS/, "Chrome"],
  [/EdgiOS/, "Edge"],
  [/FxiOS/, "Firefox"],
  [/GSA\//, "Google"],
];

export function detectDevice(ua: string, maxTouchPoints = 0): Device {
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
  const os = Number(ua.match(/OS (\d+)[_.]\d+/)?.[1] ?? 0);
  const safari = Number(ua.match(/Version\/(\d+)/)?.[1] ?? 0);
  const app = NOT_SAFARI.find(([re]) => re.test(ua))?.[1] ?? null;
  return { kind: Math.max(os, safari) >= 26 ? "ios-26" : "ios-18", ipad, safari: !app, app };
}

export function guideFor(kind: GuideKind, ipad = false): Guide {
  const where = ipad
    ? "ở góc trên bên phải"
    : "ở thanh dưới cùng (hoặc trên cùng nếu bạn để thanh địa chỉ ở trên)";
  return kind === "ios-26"
    ? {
        kind,
        title: "iOS 26 trở lên",
        steps: [
          `Bấm nút ••• cạnh ô địa chỉ ${where}.`,
          "Chọn “Chia sẻ”.",
          "Kéo danh sách xuống, chọn “Thêm vào MH chính” (chưa thấy thì bấm “Xem thêm”).",
          "Để bật công tắc “Mở dưới dạng ứng dụng web”, rồi bấm “Thêm”.",
          "Mở Modebt AI từ biểu tượng mới trên màn hình chính.",
        ],
      }
    : {
        kind,
        title: "iOS 18 trở xuống",
        steps: [
          `Bấm nút Chia sẻ (hình vuông có mũi tên đi lên) ${where}.`,
          "Kéo danh sách xuống, chọn “Thêm vào MH chính”.",
          "Bấm “Thêm” ở góc trên bên phải.",
          "Mở Modebt AI từ biểu tượng mới trên màn hình chính.",
        ],
        note: "Không thấy nút Chia sẻ? Chạm vào ô địa chỉ hoặc cuộn trang lên nhẹ để thanh công cụ hiện ra.",
      };
}

export const otherKind = (kind: GuideKind): GuideKind => (kind === "ios-26" ? "ios-18" : "ios-26");

export const openInSafari = (app: string) =>
  `Bạn đang mở trong ${app}, nơi không cài được ra màn hình chính. Bấm ••• → “Mở bằng Safari” (hoặc “Sao chép liên kết” bên dưới rồi dán vào Safari), sau đó làm theo các bước.`;

export const VERSION_HINT = "Xem phiên bản: Cài đặt → Cài đặt chung → Giới thiệu → Phiên bản iOS.";

export const UPDATE_ICON_NOTE =
  "Đã cài từ trước mà biểu tượng chưa đổi? Nhấn giữ biểu tượng Modebt AI cũ → “Xoá Bookmark”, rồi cài lại theo các bước trên.";
