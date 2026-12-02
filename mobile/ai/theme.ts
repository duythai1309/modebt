import { addDays, today } from "../lib/format";

export const A = {
  brand: "#A50064",
  brandDeep: "#5A0A3B",
  tint: "#FBEFF5",
  ink: "#1F1A1D",
  muted: "#6A6266",
  faint: "#8C8388",
  line: "#E7E1DC",
  bg: "#F8F6F3", // nền ấm trung tính
  surface: "#FFFFFF",
  userBubble: "#ECE7E2",
  pressed: "#EFEAE5",
  in: "#15803D",
  inSoft: "#E7F5EC",
  // trả: xanh dương như trang Tổng quan web
  out: "#1D4ED8",
  outSoft: "#E8EFFD",
  warn: "#92400E",
  warnSoft: "#FFF7E6",
  danger: "#B42318",
  dangerSoft: "#FDECEA",
};

export const vnd = (n: number) =>
  new Intl.NumberFormat("vi-VN").format(Math.round(n)) + "đ";

/** Quick due-date choices, all computed in Vietnam time. */
export function dateChoices(): { label: string; value: string }[] {
  const t = today();
  const dow = new Date(t + "T00:00:00Z").getUTCDay(); // 0 = CN
  const toFri = (5 - dow + 7) % 7 || 7;
  const toSat = (6 - dow + 7) % 7 || 7;
  return [
    { label: "Hôm nay", value: t },
    { label: "Ngày mai", value: addDays(1) },
    { label: "Thứ 6", value: addDays(toFri) },
    { label: "Thứ 7", value: addDays(toSat) },
    { label: "+7 ngày", value: addDays(7) },
    { label: "+15 ngày", value: addDays(15) },
    { label: "+30 ngày", value: addDays(30) },
  ];
}

export const shortDate = (iso: string) =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Gợi ý trên màn trống: ngắn, thứ người bán hay hỏi / nói nhất. */
export const STARTERS: {
  label: string;
  hint: string;
  kind: "ask" | "write" | "photo";
}[] = [
  { label: "Hôm nay cần thu ai?", hint: "Xem khách hẹn trả", kind: "ask" },
  {
    label: "Ghi: chị Lan mua chịu 200k",
    hint: "Ghi sổ bằng một câu",
    kind: "write",
  },
  {
    label: "Chụp hoá đơn nhập hàng",
    hint: "Đọc hoá đơn, ghi giúp",
    kind: "photo",
  },
  { label: "Tuần này lời bao nhiêu?", hint: "Hỏi về sổ", kind: "ask" },
];

/** "Chào buổi chiều" theo giờ Việt Nam. */
export function greeting(now = new Date()) {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hour12: false,
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(now),
  );
  return hour < 11
    ? "Chào buổi sáng"
    : hour < 14
      ? "Chào buổi trưa"
      : hour < 18
        ? "Chào buổi chiều"
        : "Chào buổi tối";
}
