import { addDays, today } from "../lib/format";

export const A = {
  brand: "#A50064",
  brandDeep: "#5A0A3B",
  tint: "#FDF2F8",
  ink: "#21141D",
  muted: "#6B5F68",
  line: "#E8DCE3",
  bg: "#F7F4F6",
  in: "#15803D",
  inSoft: "#E7F5EC",
  out: "#B54708",
  outSoft: "#FDEEE6",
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

/** Example commands grouped by job — what people actually say at the counter. */
export const EXAMPLES: { group: string; items: string[] }[] = [
  {
    group: "Ghi sổ",
    items: [
      "Anh Tuấn mua chịu 50 nghìn, hẹn thứ 6 trả",
      "Quán cơm Bình Dân trả 70 nghìn",
    ],
  },
  {
    group: "Nhập hàng",
    items: [
      "Nhập 2 thùng nước của đại lý Thành Công 600 nghìn, hạn 15 ngày",
      "Đã trả Gạo Đồng Xanh 170 nghìn",
    ],
  },
  {
    group: "Nhắc & hẹn",
    items: ["Nhắc cô Lan trả 200 nghìn", "Hẹn Tiệm sửa xe 24h trả cuối tháng"],
  },
  {
    group: "Hỏi sổ",
    items: [
      "Hôm nay ai hẹn trả?",
      "Tuần này cần trả nhà cung cấp bao nhiêu?",
      "Quán ốc Hoàng Gia còn bao nhiêu chưa thu?",
    ],
  },
];
