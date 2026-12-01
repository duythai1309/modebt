import type { Customer, Entry, Promise_, Shop } from "@/lib/contracts";
import { calendarToday, shiftDay } from "@/lib/core/calendar";
export const DEMO_SHOP: Omit<Shop, "id"> = {
  name: "Tạp hóa Phú Lộc",
  bankBin: "970422",
  bankAccount: "0123456789",
  bankAccountName: "TAP HOA PHU LOC",
};
export type DemoCustomer = Pick<
  Customer,
  "name" | "phone" | "note" | "role"
> & {
  entries: Omit<Entry, "id" | "customerId">[];
  promises: Pick<Promise_, "amount" | "dueDate" | "status">[];
};
export function demoCustomers(now: Date): DemoCustomer[] {
  const today = calendarToday(now);
  const monthStart = today.slice(0, 8) + "01";
  const first = new Date(monthStart + "T00:00:00Z");
  const nextMonth = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1),
  )
    .toISOString()
    .slice(0, 10);
  const lastDay = shiftDay(nextMonth, -1);
  const inMonth = (offset: number) =>
    [shiftDay(today, offset), lastDay].sort()[0];
  const at = (offset: number) =>
    new Date(now.getTime() + offset * 86400000).toISOString();
  const entry = (
    kind: Entry["kind"],
    amount: number,
    offset: number,
    note: string,
    dueDate: string | null = null,
    source: Entry["source"] = "manual",
  ): Omit<Entry, "id" | "customerId"> => ({
    kind,
    amount,
    occurredAt: at(offset),
    note,
    dueDate,
    source,
    items:
      kind === "credit" || kind === "purchase"
        ? [{ name: note, qty: 1, unitPrice: amount }]
        : [],
    voidedAt: null,
    voidReason: null,
    replacesEntryId: null,
  });
  const specs = [
    {
      name: "Quán cơm Bình Dân",
      credits: [[20, 80000]],
      payments: [[0, 10000]],
      missed: 1,
    },
    {
      name: "Tiệm sửa xe 24h",
      credits: [
        [45, 100000],
        [20, 50000],
        [12, 40000],
        [5, 30000],
      ],
      payments: [],
      missed: 2,
    },
    {
      name: "Tiệm bánh Ngọt Ngào",
      credits: [[0, 60000]],
      payments: [],
      missed: 0,
    },
    {
      name: "Nhà sách Tri Thức",
      credits: [[5, 50000]],
      payments: [[0, 50000]],
      missed: 0,
    },
    {
      name: "Quán cà phê Góc Phố",
      credits: [
        [50, 200000],
        [20, 40000],
        [12, 40000],
        [4, 50000],
      ],
      payments: [],
      missed: 2,
    },
    {
      name: "Văn phòng phẩm Sao Việt",
      credits: [[4, 120000]],
      payments: [[1, 70000]],
      missed: 0,
    },
    {
      name: "Tạp hóa Chị Lan",
      credits: [[6, 450000]],
      payments: [[0, 150000]],
      missed: 0,
    },
    {
      name: "Anh Tuấn giao hàng",
      credits: [[18, 240000]],
      payments: [],
      missed: 0,
    },
    {
      name: "Quầy trái cây Minh Anh",
      credits: [[35, 650000]],
      payments: [[0, 200000]],
      missed: 0,
    },
    {
      name: "Bếp ăn Hương Việt",
      credits: [
        [0, 180000],
        [9, 170000],
      ],
      payments: [],
      missed: 0,
    },
    {
      name: "Gia dụng An Phát",
      credits: [
        [50, 1200000],
        [17, 300000],
        [9, 200000],
        [2, 100000],
      ],
      payments: [[0, 100000]],
      missed: 2,
    },
    { name: "Tiệm chè Cô Hoa", credits: [[2, 90000]], payments: [], missed: 0 },
  ];
  const customers: DemoCustomer[] = specs.map((s, i) => ({
    role: "customer",
    name: s.name,
    phone: "090312" + String(4100 + i),
    note:
      i % 2
        ? "Giao hàng buổi chiều · Dữ liệu mẫu"
        : "Khách quen trong khu phố · Dữ liệu mẫu",
    entries: [
      ...s.credits.map(([ago, amount]) =>
        entry("credit", amount, -ago, "Gạo, mì và hàng tiêu dùng"),
      ),
      ...s.payments.map(([ago, amount]) =>
        entry(
          "payment",
          amount,
          -ago,
          "Đã nhận thanh toán",
          null,
          i === 6 ? "bank" : "manual",
        ),
      ),
    ],
    promises: Array.from({ length: s.missed }, (_, j) => ({
      amount: 20000,
      dueDate: shiftDay(today, -2 - j * 4),
      status: "missed" as const,
    })),
  }));
  function promise(
    index: number,
    amount: number,
    date: string,
    status: Promise_["status"] = "open",
  ) {
    customers[index].promises.push({ amount, dueDate: date, status });
  }
  promise(0, 70000, today);
  promise(1, 60000, today);
  promise(1, 60000, shiftDay(today, 1));
  promise(1, 100000, shiftDay(nextMonth, 4));
  promise(2, 60000, today);
  promise(3, 50000, shiftDay(today, -1), "kept");
  promise(4, 80000, inMonth(3));
  promise(6, 200000, inMonth(7));
  promise(6, 100000, nextMonth);
  promise(7, 80000, shiftDay(today, 1));
  promise(7, 160000, shiftDay(nextMonth, 14));
  promise(8, 150000, shiftDay(today, -3));
  promise(8, 300000, lastDay);
  promise(8, 100000, shiftDay(today, -1), "kept");
  promise(9, 350000, inMonth(5));
  promise(10, 500000, shiftDay(nextMonth, 4));
  promise(11, 90000, today);
  function supplier(
    name: string,
    index: number,
    lots: [number, number, string][],
    paid: number,
  ): DemoCustomer {
    return {
      role: "supplier",
      name,
      phone: "091845" + String(3200 + index),
      note: "Nhà cung cấp giao hàng định kỳ · Dữ liệu mẫu",
      promises: [],
      entries: [
        ...lots.map(([ago, amount, due]) =>
          entry("purchase", amount, -ago, "Lô hàng giao cho cửa hàng", due),
        ),
        ...(paid
          ? [entry("payout", paid, 0, "Chuyển khoản thanh toán một phần")]
          : []),
      ],
    };
  }
  return [
    ...customers,
    supplier(
      "Đại lý nước giải khát Thành Công",
      0,
      [
        [12, 1200000, shiftDay(today, -3)],
        [2, 300000, shiftDay(today, 3)],
      ],
      400000,
    ),
    supplier(
      "Nhà phân phối mì Sao Mai",
      1,
      [[5, 500000, shiftDay(today, 3)]],
      0,
    ),
    supplier("Gạo Đồng Xanh", 2, [[4, 700000, shiftDay(today, 14)]], 0),
    supplier(
      "Dầu ăn Phương Nam",
      3,
      [[10, 400000, shiftDay(today, 7)]],
      100000,
    ),
    supplier("Bao bì Minh Long", 4, [[1, 500000, shiftDay(nextMonth, 9)]], 0),
  ];
}

export function demoSupportingData(now: Date) {
  const today = calendarToday(now),
    month = today.slice(0, 7);
  const start = new Date(month + "-01T00:00:00Z");
  const previous = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 1, 1),
  )
    .toISOString()
    .slice(0, 7);
  return {
    cash: { cash: 3000000, bank: 5000000, updated_at: now.toISOString() },
    monthlyFigures: [
      { month, revenue: 62400000, cogs: 53000000, expenses: 3100000 },
      { month: previous, revenue: 58000000, cogs: 49800000, expenses: 2800000 },
    ],
    incoming: [
      {
        amount: 70000,
        memo: "Quan com Binh Dan thanh toan",
        status: "pending",
        received_at: now.toISOString(),
        customerIndex: null,
      },
      {
        amount: 125000,
        memo: "CHUYEN KHOAN",
        status: "pending",
        received_at: now.toISOString(),
        customerIndex: null,
      },
      {
        amount: 150000,
        memo: "Tap hoa Chi Lan thanh toan",
        status: "matched",
        received_at: now.toISOString(),
        customerIndex: 6,
      },
      {
        amount: 25000,
        memo: "Khoan thu khac · Du lieu mau",
        status: "ignored",
        received_at: now.toISOString(),
        customerIndex: null,
      },
    ],
    reminders: [
      {
        customerIndex: 0,
        tone: "gentle",
        channel: "copy",
        message: "Dữ liệu mẫu · Nhắc lịch thanh toán của Quán cơm Bình Dân.",
        balance_at_send: 80000,
        created_at: new Date(now.getTime() - 2 * 86400000).toISOString(),
      },
      {
        customerIndex: 4,
        tone: "clear",
        channel: "copy",
        message:
          "Dữ liệu mẫu · Nhờ Quán cà phê Góc Phố đối chiếu các khoản mua hàng.",
        balance_at_send: 330000,
        created_at: new Date(now.getTime() - 3 * 86400000).toISOString(),
      },
    ],
  };
}
