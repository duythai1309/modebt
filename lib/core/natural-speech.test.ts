import { describe, expect, it } from "vitest";
import { mockAgent } from "./agent-mock";
import { stripHonorific } from "./vi";
import { digitizeVi } from "./voice-text";

const P = (
  name: string,
  role: "customer" | "supplier" = "customer",
  i = 1,
) => ({
  id: `10000000-0000-4000-8000-00000000000${i}`,
  name,
  role,
  balance: 100000,
  phone: null,
  note: null,
  createdAt: "2026-01-01T00:00:00Z",
  nextDue: null,
  oldestUnpaidAt: null,
  lastPaymentAt: null,
  risk: { score: 0, level: "low" as const, reasons: [], explanation: "" },
});
const run = (text: string, parties: ReturnType<typeof P>[] = []) =>
  mockAgent(
    { source: "text", messages: [{ role: "user", text: digitizeVi(text) }] },
    {
      now: "2026-12-02T03:00:00Z",
      parties,
      entries: [],
      promises: [],
      figures: [],
    } as never,
    { tool: "record_entry" },
  );

describe("Vòng 16: đại từ nhân xưng và tên", () => {
  it.each([
    ["Con Nhi", "Nhi"],
    ["Thằng Tí", "Tí"],
    ["Bé Na", "Na"],
    ["Cái Lan", "Lan"],
    ["Thím Sáu", "Sáu"],
    ["Chế Tư", "Tư"],
    ["Má Hai", "Hai"],
  ])("%s → %s", (said, name) => expect(stripHonorific(said)).toBe(name));

  it("'Con Nhi nợ 200k' with an empty ledger → new customer Nhi, credit 200.000đ", () => {
    expect(run("Con Nhi nợ 200k").actions[0].entry).toMatchObject({
      partyId: null,
      partyName: "Nhi",
      kind: "credit",
      amount: 200000,
    });
  });
  it("'Con Nhi nợ 200k' with Chị Nhi in the ledger → Chị Nhi", () => {
    expect(
      run("Con Nhi nợ 200k", [P("Chị Nhi")]).actions[0].entry,
    ).toMatchObject({
      partyId: P("Chị Nhi").id,
      kind: "credit",
    });
  });
  it("two people called Nhi → asks to pick instead of guessing", () => {
    const a = run("Con Nhi nợ 200k", [
      P("Chị Nhi"),
      P("Nhi bán rau", "customer", 2),
    ]).actions[0];
    expect(a.entry?.partyId).toBeNull();
    expect(a.candidates.map((c) => c.name).sort()).toEqual([
      "Chị Nhi",
      "Nhi bán rau",
    ]);
  });
  it("the full name said picks that one even with namesakes", () => {
    const a = run("Nhi bán rau nợ 200k", [
      P("Chị Nhi"),
      P("Nhi bán rau", "customer", 2),
    ]).actions[0];
    expect(a.entry?.partyName).toBe("Nhi bán rau");
  });
  it("'Thằng Tí trả 50 nghìn' → payment from Tí", () => {
    expect(
      run("Thằng Tí trả 50 nghìn", [P("Tí")]).actions[0].entry,
    ).toMatchObject({
      kind: "payment",
      amount: 50000,
    });
  });
  it("'Bé Na lấy 3 thùng nước 150 nghìn' → credit 150.000đ, keeps the nickname", () => {
    expect(
      run("Bé Na lấy 3 thùng nước 150 nghìn").actions[0].entry,
    ).toMatchObject({
      partyName: "Bé Na",
      kind: "credit",
      amount: 150000,
    });
  });
});

describe("Vòng 16: chiều tiền", () => {
  it("'Tôi nợ anh Hải 2 triệu' → mình còn phải trả nhà cung cấp Anh Hải", () => {
    expect(
      run("Tôi nợ anh Hải 2 triệu", [P("Anh Hải", "supplier")]).actions[0]
        .entry,
    ).toMatchObject({
      partyName: "Anh Hải",
      kind: "purchase",
      role: "supplier",
      amount: 2000000,
    });
  });
  it("'Mình còn nợ đại lý Thành Công 500k' → purchase from that supplier", () => {
    expect(
      run("Mình còn nợ đại lý Thành Công 500k", [
        P("Đại lý Thành Công", "supplier"),
      ]).actions[0].entry,
    ).toMatchObject({ kind: "purchase", partyName: "Đại lý Thành Công" });
  });
  it("'Nợ Nhi 200k' (no subject) → asks which direction with two choices", () => {
    const r = run("Nợ Nhi 200k", [P("Nhi")]);
    expect(r.actions).toEqual([]);
    expect(r.cards[0]).toMatchObject({ type: "choices" });
    const options = (r.cards[0] as { options: string[] }).options;
    expect(options).toHaveLength(2);
    expect(options.join(" | ")).toMatch(
      /Nhi mua chịu 200\.000đ.*phải trả Nhi 200\.000đ/,
    );
  });
  it("each direction choice parses back into the right entry", () => {
    const r = run("Nợ Nhi 200k", [P("Nhi")]);
    const [credit, owe] = (r.cards[0] as { options: string[] }).options;
    expect(run(credit, [P("Nhi")]).actions[0].entry).toMatchObject({
      kind: "credit",
      amount: 200000,
    });
    expect(
      run(owe, [P("Nhi"), P("Nhi", "supplier", 2)]).actions[0].entry,
    ).toMatchObject({ kind: "purchase" });
  });
});

describe("Vòng 16: số tiền nói tắt", () => {
  it("'hai trăm rưỡi' → 250.000đ", () => {
    expect(run("Con Nhi mua chịu hai trăm rưỡi").actions[0].entry?.amount).toBe(
      250000,
    );
  });
  it("'ba trăm' alone → 300.000đ, but 'hai trăm cái' stays a count", () => {
    expect(run("Con Nhi mua chịu ba trăm").actions[0].entry?.amount).toBe(
      300000,
    );
    expect(digitizeVi("hai trăm cái ly")).toBe("200 cái ly");
  });
});

describe("Vòng 16: hỏi lại khi trùng tên", () => {
  const two = [P("Chị Nhi"), P("Nhi bán rau", "customer", 2)];
  it("shows the said name and asks to pick, never pre-filling one namesake", () => {
    const r = run("Con Nhi nợ 200k", two);
    expect(r.actions[0].title).toBe("Ghi Nhi mua chịu 200.000đ");
    expect(r.reply).toContain("Bạn chọn đúng người");
  });
  it("a typed answer 'Nhi bán rau' completes the earlier command with its amount", async () => {
    const { resolveTurn } = await import("./agent-context");
    const t = resolveTurn(
      [
        { role: "user", text: "Con Nhi nợ 200k" },
        {
          role: "assistant",
          text: "Bạn muốn ghi cho Chị Nhi hay Nhi bán rau?",
        },
        { role: "user", text: "Nhi bán rau" },
      ],
      two,
    ) as { text: string };
    expect(t.text).toContain("Nhi bán rau");
    expect(t.text).toContain("200k");
    expect(run(t.text, two).actions[0].entry).toMatchObject({
      partyName: "Nhi bán rau",
      amount: 200000,
    });
  });
});

it("a lookalike ('Tí' ~ 'Tiệm …') is not called a namesake; says the person is new", () => {
  const r = run("Thằng Tí lấy 2 thùng bia 500 nghìn", [
    P("Tiệm sửa xe 24h"),
    P("Tiệm bánh Ngọt Ngào", "customer", 2),
  ]);
  expect(r.reply).toBe(
    "Tí chưa có trong sổ, mình để sẵn tạo mới. Bạn kiểm tra rồi xác nhận nhé.",
  );
});
