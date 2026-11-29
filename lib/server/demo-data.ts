import type { Customer, Entry, Promise_, Shop } from "@/lib/contracts";
import { todayVietnam } from "./summaries";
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
  const ago = (days: number) =>
    new Date(now.getTime() - days * 86400000).toISOString();
  const fixtures = [
    {
      name: "Quán cơm Bình Dân",
      credits: [[20, 80000]],
      payments: [[3, 10000]],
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
      credits: [[2, 60000]],
      payments: [],
      missed: 0,
    },
    {
      name: "Nhà sách Tri Thức",
      credits: [[5, 50000]],
      payments: [[1, 50000]],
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
  ];

  const customers: DemoCustomer[] = fixtures.map((f) => ({
    role: "customer",
    name: f.name,
    phone: null,
    note: "Dữ liệu mẫu",
    entries: [
      ...f.credits.map(([day, amount]) => ({
        kind: "credit" as const,
        amount,
        occurredAt: ago(day),
      })),
      ...f.payments.map(([day, amount]) => ({
        kind: "payment" as const,
        amount,
        occurredAt: ago(day),
      })),
    ].map((e) => ({
      ...e,
      dueDate: null,
      items: [],
      note: null,
      source: "manual",
      voidedAt: null,
      voidReason: null,
      replacesEntryId: null,
    })),
    promises: Array.from({ length: f.missed }, () => ({
      amount: 20000,
      dueDate: todayVietnam(new Date(ago(2))),
      status: "missed",
    })),
  }));
  const future = (day: number) =>
    todayVietnam(new Date(now.getTime() + day * 86400000));
  const supplier = (
    name: string,
    lots: [number, number, number][],
    paid: number,
  ): DemoCustomer => ({
    role: "supplier",
    name,
    phone: null,
    note: "Dữ liệu mẫu",
    promises: [],
    entries: [
      ...lots.map(([day, amount, due]) => ({
        kind: "purchase" as const,
        amount,
        occurredAt: ago(day),
        dueDate: future(due),
      })),
      ...(paid
        ? [
            {
              kind: "payout" as const,
              amount: paid,
              occurredAt: ago(8),
              dueDate: null,
            },
          ]
        : []),
    ].map((e) => ({
      ...e,
      items: [],
      note: null,
      source: "manual",
      voidedAt: null,
      voidReason: null,
      replacesEntryId: null,
    })),
  });
  return [
    ...customers,
    supplier(
      "Đại lý nước giải khát Thành Công",
      [
        [12, 1000000, 3],
        [0, 600000, 15],
      ],
      400000,
    ),
    supplier("Nhà phân phối mì Sao Mai", [[8, 850000, 7]], 0),
    supplier("Gạo Đồng Xanh", [[4, 600000, 14]], 0),
    supplier("Dầu ăn Phương Nam", [[10, 400000, 2]], 400000),
  ];
}
