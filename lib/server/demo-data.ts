import type { Customer, Entry, Promise_, Shop } from "@/lib/contracts";
import { calendarToday, shiftDay } from "@/lib/core/calendar";
import { balance } from "@/lib/core/ledger";

export const DEMO_SHOP: Omit<Shop, "id"> = {
  name: "Tạp hóa Phú Lộc",
  bankBin: "971025",
  bankAccount: "PSP2633718500000117",
  bankAccountName: "PHAM DUY THAI",
};
export type DemoCustomer = Pick<
  Customer,
  "name" | "phone" | "note" | "role"
> & {
  entries: Omit<Entry, "id" | "customerId">[];
  promises: Pick<Promise_, "amount" | "dueDate" | "status">[];
};
const CUSTOMER_NAMES = [
  "Quán cơm Bình Dân",
  "Tiệm sửa xe 24h",
  "Tiệm bánh Ngọt Ngào",
  "Nhà sách Tri Thức",
  "Quán cà phê Góc Phố",
  "Văn phòng phẩm Sao Việt",
  "Tạp hóa Chị Lan",
  "Anh Tuấn giao hàng",
  "Quầy trái cây Minh Anh",
  "Bếp ăn Hương Việt",
  "Gia dụng An Phát",
  "Tiệm chè Cô Hoa",
  "Bún bò Cô Hạnh",
  "Phở Anh Hùng",
  "Cơm tấm Thu Hà",
  "Tiệm tóc Thanh Mai",
  "Chị Ngọc bán xôi",
  "Anh Bình thợ điện",
  "Quán chay An Nhiên",
  "Bánh mì Sáu Tâm",
  "Trà sữa Mây Hồng",
  "Quán ốc Hoàng Gia",
  "Tiệm giặt ủi Ánh Dương",
  "Chị Thảo nội trợ",
  "Anh Hải tài xế",
  "Quầy rau Cô Liên",
  "Hải sản Tư Phước",
  "Đại lý gạo Thuận Phát",
  "Cháo dinh dưỡng Bé Yêu",
  "Cửa hàng Mẹ và Bé",
  "Quán nước Chú Sơn",
  "Bánh cuốn Cô Dung",
  "Anh Dũng xây dựng",
  "Tiệm hoa Hương Sắc",
  "Chị Yến bán bánh",
  "Cà phê Sân Vườn",
  "Quán lẩu Gia Đình",
  "Đại lý thực phẩm Kim Anh",
  "Tạp hóa Hồng Nhung",
  "Quán mì Chú Ba",
];
const SUPPLIER_NAMES = [
  "Đại lý nước giải khát Thành Công",
  "Nhà phân phối mì Sao Mai",
  "Gạo Đồng Xanh",
  "Dầu ăn Phương Nam",
  "Bao bì Minh Long",
  "Thực phẩm Tân Bình",
  "Sữa Hạnh Phúc",
  "Gia vị Bếp Việt",
  "Bánh kẹo Hưng Thịnh",
  "Đồ gia dụng Nam Sơn",
  "Hóa phẩm An Khang",
  "Nông sản Miền Tây",
];
const GOODS = [
  "Gạo thơm 1kg",
  "Mì gói 10 gói",
  "Nước ngọt 6 lon",
  "Sữa hộp",
  "Đường cát 1kg",
  "Nước mắm",
  "Bánh quy",
  "Dầu ăn 1 lít",
];

export function demoCustomers(now: Date): DemoCustomer[] {
  const today = calendarToday(now);
  const first = new Date(today.slice(0, 8) + "01T00:00:00Z");
  const nextMonth = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1),
  )
    .toISOString()
    .slice(0, 10);
  const at = (ago: number) =>
    new Date(now.getTime() - ago * 86400000).toISOString();
  function entry(
    kind: Entry["kind"],
    amount: number,
    ago: number,
    index: number,
    dueDate: string | null = null,
    source: Entry["source"] = "manual",
  ): Omit<Entry, "id" | "customerId"> {
    const goods = kind === "credit" || kind === "purchase";
    return {
      kind,
      amount,
      occurredAt: at(ago),
      dueDate,
      source,
      note: goods ? "Giao hàng đợt " + (index + 1) : "Thanh toán tiền hàng",
      items: goods
        ? [
            {
              name: GOODS[index % GOODS.length],
              qty: 1,
              unitPrice: amount - 10000,
            },
            { name: "Khăn giấy", qty: 2, unitPrice: 5000 },
          ]
        : [],
      voidedAt: null,
      voidReason: null,
      replacesEntryId: null,
    };
  }
  const prefixes = [
    "090",
    "091",
    "093",
    "096",
    "097",
    "098",
    "032",
    "035",
    "070",
    "079",
  ];
  const customers: DemoCustomer[] = CUSTOMER_NAMES.map((name, i) => {
    const count = 3 + (i % 8);
    const hasPayment = i % 5 !== 1 || i === 6;
    const creditCount = count - Number(hasPayment);
    const entries = Array.from({ length: creditCount }, (_, j) => {
      const ago =
        j === creditCount - 1
          ? i % 3
          : 89 - Math.round((j * 75) / Math.max(1, creditCount - 2));
      const amount = 25000 + ((i * 7 + j * 5) % 16) * 5000;
      return entry(
        "credit",
        amount,
        ago,
        i + j,
        null,
        i % 7 === 0 ? "voice" : i % 9 === 0 ? "scan" : "manual",
      );
    });
    const total = entries.reduce((sum, e) => sum + e.amount, 0);
    if (hasPayment) {
      const paid =
        i === 3
          ? total
          : i === 6
            ? 150000
            : i % 5 === 0
              ? total - entries.at(-1)!.amount
              : Math.floor((total * 0.4) / 1000) * 1000;
      entries.push(
        entry("payment", paid, i % 3, i, null, i === 6 ? "bank" : "manual"),
      );
    }
    if (i === 0)
      entries.splice(
        0,
        entries.length,
        entry("credit", 30000, 89, 0),
        entry("credit", 50000, 8, 1),
        entry("payment", 10000, 0, 0),
      );
    return {
      role: "customer",
      name,
      phone: prefixes[i % prefixes.length] + String(2100000 + i * 7919),
      note:
        i % 2
          ? "Giao hàng buổi chiều · Dữ liệu mẫu"
          : "Khách quen trong khu phố · Dữ liệu mẫu",
      entries,
      promises: [],
    };
  });
  function promise(
    i: number,
    offset: number,
    status: Promise_["status"] = "open",
  ) {
    const amount = Math.min(
      balance(customers[i].entries),
      40000 + (i % 5) * 15000,
    );
    if (amount > 0)
      customers[i].promises.push({
        amount,
        dueDate: shiftDay(today, offset),
        status,
      });
  }
  customers.forEach((c, i) => {
    if (i === 3) {
      c.promises.push({
        amount: 50000,
        dueDate: shiftDay(today, -1),
        status: "kept",
      });
      return;
    }
    if (i === 5) return; // One positive balance deliberately has no appointment.
    for (let j = 0; j < 3; j++) {
      const offset = -20 + ((i * 3 + j * 11) % 66);
      const status =
        offset < 0
          ? i % 3 === 1
            ? "missed"
            : i % 6 === 0 && j === 0
              ? "kept"
              : "open"
          : "open";
      promise(i, offset, status);
    }
    if (i % 5 === 1) {
      promise(i, -4, "missed");
      promise(i, -12, "missed");
    }
  });
  [0, 1, 2, 11].forEach((i) => promise(i, 0));
  [7, 9, 13, 18].forEach((i) => promise(i, 1));
  [20, 21, 22, 23].forEach((i) => promise(i, 4));
  promise(12, -20);
  promise(10, 45);
  // Explicit next-month appointments remain present even at month/year edges.
  [6, 14, 25].forEach((i, j) =>
    customers[i].promises.push({
      amount: Math.min(balance(customers[i].entries), 60000),
      dueDate: [shiftDay(nextMonth, j * 8), shiftDay(today, 45)].sort()[0],
      status: "open",
    }),
  );

  const suppliers: DemoCustomer[] = SUPPLIER_NAMES.map((name, i) => {
    const count = 3 + (i % 8),
      lots = count - 1;
    const entries = Array.from({ length: lots }, (_, j) => {
      let ago =
        j === lots - 1
          ? i % 4
          : 89 - Math.round((j * 70) / Math.max(1, lots - 2));
      let due = shiftDay(
        today,
        -20 + Math.round((j * 65) / Math.max(1, lots - 1)),
      );
      if (i === 0) {
        due = shiftDay(today, -20 + j * 2);
        ago = Math.max(ago, 25);
      }
      if (i === 1 || i === 2) due = today;
      if (i === 3) due = shiftDay(today, 2);
      if (i === 4 && j === lots - 1) due = shiftDay(nextMonth, -1);
      if (i === 5 && j === lots - 1) due = shiftDay(nextMonth, 4);
      if (i === 6 && j === lots - 1) due = shiftDay(nextMonth, 18);
      return entry(
        "purchase",
        75000 + ((i * 3 + j * 5) % 9) * 25000,
        ago,
        i + j,
        due,
        j % 3 === 0 ? "scan" : "manual",
      );
    });
    const total = entries.reduce((sum, e) => sum + e.amount, 0);
    entries.push(entry("payout", total - (150000 + i * 10000), 0, i));
    return {
      role: "supplier",
      name,
      phone: prefixes[(i + 2) % prefixes.length] + String(4300000 + i * 3677),
      note: "Nhà cung cấp giao hàng định kỳ · Dữ liệu mẫu",
      entries,
      promises: [],
    };
  });
  return [...customers, ...suppliers];
}

export function demoSupportingData(now: Date) {
  const fixtures = demoCustomers(now),
    today = calendarToday(now);
  const start = new Date(today.slice(0, 8) + "01T00:00:00Z");
  const at = (ago: number) =>
    new Date(now.getTime() - ago * 86400000).toISOString();
  const monthlyFigures = Array.from({ length: 12 }, (_, i) => ({
    month: new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - i, 1),
    )
      .toISOString()
      .slice(0, 7),
    revenue: 62400000 - i * 1700000,
    cogs: 53000000 - i * 1500000,
    expenses: 3100000 - i * 50000,
  }));
  const incoming = [
    ...[0, 1, 2, 4, 7, 8, 9, 11, 13, 18, 25, 32].map((index, i) => ({
      amount: Math.min(
        balance(fixtures[index].entries),
        i === 0 ? 70000 : 75000 + (i % 4) * 25000,
      ),
      memo: fixtures[index].name + " thanh toán",
      status: "pending",
      received_at: at(i % 5),
      customerIndex: null as number | null,
    })),
    {
      amount: 125000,
      memo: "CHUYEN KHOAN",
      status: "pending",
      received_at: at(0),
      customerIndex: null,
    },
    {
      amount: 65000,
      memo: "Thanh toan hang",
      status: "pending",
      received_at: at(1),
      customerIndex: null,
    },
    {
      amount: 150000,
      memo: "Tap hoa Chi Lan thanh toan",
      status: "matched",
      received_at: at(0),
      customerIndex: 6,
    },
    ...[25000, 45000, 95000].map((amount, i) => ({
      amount,
      memo: "Khoan thu khac · Du lieu mau",
      status: "ignored",
      received_at: at(3 + i * 5),
      customerIndex: null,
    })),
  ];
  const reminders = fixtures.slice(0, 40).flatMap((c, i) =>
    i === 3
      ? []
      : Array.from({ length: 1 + (i % 3) }, (_, j) => {
          const created_at = at(2 + j * 6 + (i % 5));
          return {
            customerIndex: i,
            tone: (["gentle", "clear", "firm"] as const)[j],
            channel: (["copy", "zalo", "sms"] as const)[j],
            message:
              "Dữ liệu mẫu · Nhờ " + c.name + " đối chiếu các khoản mua hàng.",
            balance_at_send: balance(
              c.entries.filter((e) => e.occurredAt <= created_at),
            ),
            created_at,
          };
        }),
  );
  return {
    cash: { cash: 2500000, bank: 3500000, updated_at: now.toISOString() },
    monthlyFigures,
    incoming,
    reminders,
  };
}
