import { describe, expect, it } from "vitest";
import { buildTodoPlan, buildTodoCandidates, type TodoInput } from "./todos";
import { shiftDay } from "./calendar";
import type { CalendarEvent } from "@/lib/contracts";

const today = "2026-12-01";
const base: TodoInput = {
  events: [],
  customers: [],
  openCustomerIds: [],
  cash: { total: 0, updatedAt: today },
  pendingCount: 0,
  weekly: { newCredit: 0, collected: 0 },
};
function event(
  kind: CalendarEvent["kind"],
  offset: number,
  amount: number,
  id = "store",
): CalendarEvent {
  return {
    kind,
    id: kind + id,
    partyId: id,
    partyName: "Tiệm " + id,
    amount,
    date: shiftDay(today, offset),
    status: offset < 0 ? "overdue" : offset === 0 ? "today" : "upcoming",
  };
}
const build = (input: Partial<TodoInput>) =>
  buildTodoCandidates({ ...base, ...input }, today);
describe("việc nên làm", () => {
  it.each([
    [-1, "high"],
    [0, "high"],
    [1, "high"],
    [2, "medium"],
    [3, "medium"],
    [4, undefined],
  ])("hạn trả cách %i ngày", (offset, priority) => {
    expect(
      build({ events: [event("pay", Number(offset), 100)] }).find(
        (t) => t.kind === "pay",
      )?.priority,
    ).toBe(priority);
  });
  it("gộp lời hẹn cùng ngày của một khách và giới hạn theo số dư", () => {
    const e = event("collect", 0, 80);
    const [t] = build({
      events: [e, { ...e, id: "second" }],
      customers: [
        {
          id: "store",
          name: e.partyName,
          balance: 100,
          risk: { level: "low" },
        },
      ],
    });
    expect(t).toMatchObject({
      id: "collect:store:" + today,
      amount: 100,
      priority: "high",
      action: { type: "payment", customerId: "store" },
    });
  });
  it("nhắc ba khách quá hẹn lớn nhất và gộp các khách khác", () => {
    const events = [1, 2, 3, 4, 5].map((n) =>
      event("collect", -n, 100 * n, String(n)),
    );
    const tasks = build({
      events,
      customers: events.map((e) => ({
        id: e.partyId,
        name: e.partyName,
        balance: e.amount,
        risk: { level: "low" },
      })),
    });
    expect(
      tasks.filter((t) => t.priority === "high").map((t) => t.amount),
    ).toEqual([500, 400]);
    expect(tasks.at(-1)).toMatchObject({
      title: "Nhắc 3 khách quá hẹn khác (tổng 600đ)",
      action: { type: "link", href: "/so#ov-list-title" },
    });
  });
  it("web (remind: false): khách quá hẹn thành Nhận tiền, không còn việc Nhắc", () => {
    const events = [1, 2, 3, 4, 5].map((n) =>
      event("collect", -n, 100 * n, String(n)),
    );
    const plan = buildTodoPlan(
      {
        ...base,
        events,
        customers: events.map((e) => ({
          id: e.partyId,
          name: e.partyName,
          balance: e.amount,
          risk: { level: "low" as const },
        })) as TodoInput["customers"],
      },
      today,
      { remind: false },
    );
    const tasks = plan.items;
    expect(tasks.some((t) => t.kind === "remind")).toBe(false);
    expect(tasks.some((t) => t.action.type === "remind")).toBe(false);
    expect(tasks.some((t) => /nhắc/i.test(t.title))).toBe(false);
    expect(plan.summary).not.toMatch(/nhắc/i);
    expect(tasks[0]).toMatchObject({
      kind: "collect",
      amount: 500,
      title: "Nhận tiền từ " + events[4].partyName,
      action: { type: "payment", customerId: "5" },
      impact: "Có thể thu 500đ",
    });
    expect(tasks.at(-1)).toMatchObject({
      title: "Thu 3 khách quá hẹn khác (tổng 600đ)",
      action: { type: "link", href: "/so#ov-list-title" },
    });
  });
  it("chọn tối đa hai khách rủi ro cao còn dư chưa có hẹn mở", () => {
    const customers = [0, 1, 2, 3, 4].map((n) => ({
      id: String(n),
      name: "Tiệm",
      balance: n,
      risk: { level: "high" as const },
    }));
    expect(
      build({ customers, openCustomerIds: ["4"] }).map((t) => t.partyId),
    ).toEqual(["3", "2"]);
  });
  it("tính thiếu hụt và ngày đầu thiếu từ các hạn trong bảy ngày", () => {
    const todos = build({
      events: [
        event("pay", 0, 100),
        event("pay", 2, 150),
        event("pay", 6, 20),
        event("pay", 7, 1000),
      ],
      cash: { total: 180, updatedAt: today },
    });
    expect(todos.find((t) => t.kind === "cash")).toMatchObject({
      amount: 90,
      dueDate: "2026-12-03",
      priority: "high",
      reason: expect.stringContaining("03/12"),
    });
  });
  it("nhắc cập nhật ngăn kéo sau ba ngày theo giờ Việt Nam hoặc khi chưa nhập", () => {
    for (const updatedAt of [null, "2026-11-27T16:59:59Z"])
      expect(build({ cash: { total: 0, updatedAt } })[0]?.priority).toBe("low");
    expect(
      build({ cash: { total: 0, updatedAt: "2026-11-27T17:00:00Z" } }),
    ).toEqual([]);
  });
  it("gợi ý gạch sổ và xem lại bán chịu theo đúng điều kiện", () => {
    expect(
      build({ pendingCount: 3, weekly: { newCredit: 5, collected: 4 } }).map(
        (t) => t.action,
      ),
    ).toEqual([
      { type: "link", href: "/so#incoming" },
      { type: "link", href: "/customers" },
    ]);
    expect(build({ weekly: { newCredit: 5, collected: 5 } })).toEqual([]);
  });
  it("cắt tám việc sau khi xếp hạn và số tiền, ổn định khi đổi thứ tự đầu vào", () => {
    const events = Array.from({ length: 12 }, (_, i) =>
      event("pay", 0, i + 1, String(i)),
    );
    const cash = { total: 100, updatedAt: today };
    const tasks = build({ events, cash });
    expect(tasks.map((t) => t.amount)).toEqual([12, 11, 10]);
    expect(build({ events: events.reverse(), cash })).toEqual(tasks);
  });
});

it("keeps the cash update and shortfall distinct for stale cash", () => {
  const tasks = build({
    events: [event("pay", 0, 100)],
    cash: { total: 10, updatedAt: "2026-11-25" },
  }).filter((t) => t.kind === "cash");
  expect(tasks.map((t) => t.priority)).toEqual(["high", "low"]);
  expect(new Set(tasks.map((t) => t.id)).size).toBe(2);
});

it("scores lateness and imminent dates; caps high and retains distinct actions", () => {
  const events = [
    event("pay", -10, 100, "old"),
    event("pay", 0, 500, "today"),
    event("pay", 1, 610, "tomorrow"),
    event("pay", -1, 200, "late"),
    event("collect", 0, 20, "bakery"),
  ];
  const plan = buildTodoPlan(
    {
      ...base,
      events,
      cash: { total: 99999, updatedAt: today },
      customers: [
        {
          id: "bakery",
          name: "Tiệm bakery",
          balance: 20,
          risk: { level: "low" },
        },
      ],
      pendingCount: 1,
    },
    today,
  );
  expect(
    plan.items.filter((t) => t.priority === "high").map((t) => t.partyId),
  ).toEqual(["old", "today", "bakery"]);
  expect(plan.items.filter((t) => t.kind === "pay")).toHaveLength(3);
  expect(plan.items.find((t) => t.kind === "reconcile")).toBeTruthy();
  expect(plan.items.find((t) => t.partyId === "old")?.impact).toBe(
    "Tránh quá hạn thêm",
  );
  expect(plan.items.find((t) => t.partyId === "today")?.impact).toBe(
    "Giữ uy tín với NCC",
  );
  expect(plan.items.find((t) => t.partyId === "bakery")?.impact).toBe(
    "Thu về 20đ",
  );
  expect(plan.summary).toContain(
    "20đ từ Tiệm bakery, cần trả 800đ cho 3 nhà cung cấp",
  );
  expect(plan.summary).toContain(plan.items[0].title);
});
it("groups late supplier balances once per supplier and summarizes before truncation", () => {
  const events = [
    event("pay", -9, 50, "a"),
    event("pay", -8, 40, "b"),
    event("pay", -1, 10, "c"),
    event("pay", -2, 5, "c"),
    event("pay", -1, 8, "d"),
    event("pay", 2, 900, "future"),
  ];
  const plan = buildTodoPlan(
    { ...base, events, cash: { total: 99999, updatedAt: today } },
    today,
  );
  const group = plan.items.find((t) => t.action.type === "link");
  expect(group?.title).toMatch(/Trả \d+ nhà cung cấp quá hạn khác/);
  expect(group?.title).toContain("tổng " + group?.amount + "đ");
  expect(plan.summary).toContain("113đ cho 4 nhà cung cấp");
});

describe("gợi ý nguồn vốn (vòng 11)", () => {
  const loan = (
    o: Partial<NonNullable<TodoInput["capital"]>["sources"][number]>,
  ) => ({
    id: "loan",
    kind: "bank_loan" as const,
    label: "Vay VCB",
    amount: 10_000_000,
    monthlyRate: 1,
    dueDate: null,
    note: null,
    updatedAt: today,
    ...o,
  });
  const capital = (o: Partial<NonNullable<TodoInput["capital"]>> = {}) => ({
    sources: [],
    payableCoverage: null,
    cashOnHand: 2_000_000,
    totalPayable: 0,
    ...o,
  });
  const ids = (input: Partial<TodoInput>) => build(input).map((t) => t.id);
  it("nhắc cân đối khi tiền đang có không đủ phải trả", () => {
    const t = build({
      cash: { total: 2_000_000, updatedAt: today },
      capital: capital({ payableCoverage: 0.5, totalPayable: 4_000_000 }),
    }).find((t) => t.id === "cash:coverage:" + today);
    expect(t).toMatchObject({
      kind: "cash",
      priority: "medium",
      amount: 2_000_000,
      title: "Cân đối tiền để trả nhà cung cấp",
      reason: "Tiền đang có 2.000.000đ chỉ đủ 50% phải trả 4.000.000đ.",
      action: { type: "link", href: "/so#nguon-von" },
    });
    // chưa cập nhật tiền đang có thì không kết luận
    expect(
      ids({
        cash: { total: 0, updatedAt: null },
        capital: capital({ payableCoverage: 0 }),
      }),
    ).not.toContain("cash:coverage:" + today);
    expect(ids({ capital: capital({ payableCoverage: 1.2 }) })).not.toContain(
      "cash:coverage:" + today,
    );
  });
  it("báo khoản vay đáo hạn trong 7 ngày", () => {
    const items = build({
      capital: capital({
        sources: [
          loan({ id: "a", dueDate: shiftDay(today, 2) }),
          loan({
            id: "b",
            label: "Chị Hai",
            kind: "family",
            dueDate: shiftDay(today, 6),
            amount: 5_000_000,
          }),
          loan({ id: "c", dueDate: shiftDay(today, 8) }),
          loan({ id: "d", kind: "owner", dueDate: shiftDay(today, 1) }),
          loan({ id: "e", dueDate: shiftDay(today, -1) }),
        ],
      }),
    });
    expect(items.find((t) => t.id === "cash:capital:a")).toMatchObject({
      priority: "high",
      title: "Chuẩn bị tất toán Vay VCB",
      reason: "Đáo hạn ngày 03/12, cần 10.000.000đ.",
    });
    expect(items.find((t) => t.id === "cash:capital:b")?.priority).toBe(
      "medium",
    );
    expect(
      items.map((t) => t.id).filter((id) => id.startsWith("cash:capital:")),
    ).toHaveLength(2);
  });
  it("gợi ý thu tiền quá hẹn khi lãi vay cao", () => {
    const customers = [
      {
        id: "store",
        name: "Tiệm store",
        balance: 900_000,
        risk: { level: "low" as const },
      },
    ];
    const events = [event("collect", -3, 800_000)];
    const t = build({
      events,
      customers,
      capital: capital({
        sources: [
          loan({ label: "Thẻ tín dụng", monthlyRate: 2.5, amount: 600_000 }),
        ],
      }),
    }).find((t) => t.id === "cash:interest:" + today);
    expect(t).toMatchObject({
      title: "Thu 600.000đ để giảm vay",
      reason: "Thẻ tín dụng lãi 2,5%/tháng, khách quá hẹn còn 800.000đ.",
      amount: 600_000,
    });
    expect(
      ids({
        events,
        customers,
        capital: capital({ sources: [loan({ monthlyRate: 2 })] }),
      }),
    ).not.toContain("cash:interest:" + today);
    expect(
      ids({
        events: [event("collect", -3, 100_000)],
        customers,
        capital: capital({ sources: [loan({ monthlyRate: 3 })] }),
      }),
    ).not.toContain("cash:interest:" + today);
  });
});

describe("vòng 12: xin lời hẹn", () => {
  it("asks medium-risk customers with a large balance, not small ones", () => {
    const items = build({
      customers: [
        {
          id: "big",
          name: "Chị Hằng",
          balance: 5_000_000,
          risk: { level: "medium" },
        },
        {
          id: "small",
          name: "Cô Mai",
          balance: 300_000,
          risk: { level: "medium" },
        },
      ],
    });
    expect(
      items.filter((t) => t.kind === "promise").map((t) => t.partyName),
    ).toEqual(["Chị Hằng"]);
  });
});

it("cash shortfall and stale-cash tasks open the surviving overview", () => {
  const tasks = build({
    events: [event("pay", 1, 100)],
    cash: { total: 10, updatedAt: "2026-11-25" },
  }).filter((task) => task.kind === "cash");
  expect(tasks).toHaveLength(2);
  for (const task of tasks)
    expect(task.action).toMatchObject({ type: "link", href: "/so" });
});
