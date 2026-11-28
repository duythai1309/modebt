import type { Customer, Entry, Promise_, Shop } from "@/lib/contracts";
import { todayVietnam } from "./summaries";
export const DEMO_SHOP: Omit<Shop, "id"> = {
  name: "Tạp hóa Cô Ba",
  bankBin: "970422",
  bankAccount: "0123456789",
  bankAccountName: "NGUYEN THI BA",
};
export type DemoCustomer = Pick<Customer, "name" | "phone" | "note"> & {
  entries: Omit<Entry, "id" | "customerId">[];
  promises: Pick<Promise_, "amount" | "dueDate" | "status">[];
};
export function demoCustomers(now: Date): DemoCustomer[] {
  const ago = (days: number) =>
    new Date(now.getTime() - days * 86400000).toISOString();
  const fixtures = [
    {
      name: "Chị Lan",
      credits: [[20, 80000]],
      payments: [[3, 10000]],
      missed: 1,
    },
    {
      name: "Anh Tuấn",
      credits: [
        [45, 100000],
        [20, 50000],
        [12, 40000],
        [5, 30000],
      ],
      payments: [],
      missed: 2,
    },
    { name: "Cô Hoa", credits: [[2, 60000]], payments: [], missed: 0 },
    {
      name: "Em Minh",
      credits: [[5, 50000]],
      payments: [[1, 50000]],
      missed: 0,
    },
    {
      name: "Chú Bảy",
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
      name: "Bác Năm",
      credits: [[4, 120000]],
      payments: [[1, 70000]],
      missed: 0,
    },
  ];

  return fixtures.map((f) => ({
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
}
