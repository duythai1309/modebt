/**
 * Moni similarity eval. Skipped unless REAL_SIM=1 (needs OPENAI_API_KEY/OPENAI_MODEL).
 * Asks Modebt the questions that were asked to MoMo's Moni on a real phone (docs/briefs/moni-ref),
 * then a judge call scores style similarity 0–100 against Moni's real answer.
 * Ledger is an in-memory fixture (no Supabase). Hard stop on a conservative cost estimate.
 * REAL_SIM_ONLY=1,4 limits to some cases; REAL_SIM_SPENT adds earlier spend to the budget check.
 */
import { writeFileSync } from "node:fs";
import { it, vi } from "vitest";
import type { ShopContext } from "../store";
import { runAgent } from "./agent";
import { getAi } from "./client";

const fixture = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("./agent-tools", async (original) => ({
  ...(await original<typeof import("./agent-tools")>()),
  loadAgentLedger: async () => fixture.value,
}));
const risk = (level: "low" | "high") => ({ score: level === "high" ? 80 : 10, level, reasons: [], explanation: "" });
const P = (id: string, name: string, role: "customer" | "supplier", balance: number, nextDue: { dueDate: string; amount: number } | null, level: "low" | "high" = "low") => ({
  id: `10000000-0000-4000-8000-00000000000${id}`, name, role, balance, phone: null, note: null,
  createdAt: "2026-10-01T00:00:00Z", nextDue, oldestUnpaidAt: "2026-11-20T00:00:00Z", lastPaymentAt: null, risk: risk(level),
});
fixture.value = {
  now: "2026-12-03T03:00:00Z",
  parties: [
    P("1", "Cô Lan", "customer", 330000, null, "high"),
    P("2", "Quán cà phê Góc Phố", "customer", 150000, null),
    P("3", "Anh Tuấn", "customer", 85000, null),
    P("4", "Gạo Đồng Xanh", "supplier", 600000, { dueDate: "2026-12-07", amount: 600000 }),
  ],
  events: [
    { id: "promise:a", kind: "collect", date: "2026-12-05", partyId: "10000000-0000-4000-8000-000000000002", partyName: "Quán cà phê Góc Phố", amount: 150000, status: "upcoming" },
    { id: "due:g:2026-12-07", kind: "pay", date: "2026-12-07", partyId: "10000000-0000-4000-8000-000000000004", partyName: "Gạo Đồng Xanh", amount: 600000, status: "upcoming" },
  ],
  entries: [],
  promises: [],
  figures: [{ month: "2026-11", revenue: 42000000, cogs: 33000000, expenses: 4000000 }],
  cash: { cash: 3200000, bank: 1800000 },
};

/** Moni's real answers (iPhone, 2026-12-03), markdown stripped. */
const CASES: { q: string; moni: string }[] = [
  { q: "Chào bạn", moni: "Mình đây 😊 Bạn cần Moni hỗ trợ gì về MoMo?" },
  { q: "Ai còn chưa trả tiền tiệm?", moni: "Từ 01/12/2026 đến 03/12/2026, bạn đã chi:\n· Tổng cộng: 2.290.000đ\n· Số giao dịch: 6\n· Trung bình mỗi ngày: 763.333đ\nMức chi này hơi “tăng tốc” rồi đấy — riêng 01 giao dịch 1.500.000đ đã chiếm phần lớn tổng tiền. 😅\nDưới đây là các giao dịch gần nhất trong tháng:" },
  { q: "Tiền đang có bao nhiêu?", moni: "Từ 01/12/2026 đến 03/12/2026, bạn đã chi:\n· Tổng cộng: 2.290.000đ\n· Số giao dịch: 6\n· Trung bình mỗi ngày: 763.333đ\nMức chi này hơi “tăng tốc” rồi đấy." },
  { q: "Hôm nay bán ế quá, buồn ghê", moni: "Ôm bạn một cái 🤍 Bán ế một hôm không có nghĩa là bạn bán dở đâu — đôi khi khách chỉ đang “tu luyện cảnh xem hàng chưa chốt” thôi.\nTối nay bạn thử:\n· Ghi lại doanh thu và chi phí trong ngày.\n· Xem món nào được hỏi nhiều nhưng chưa mua.\n· Ngày mai thử một ưu đãi nhỏ hoặc đăng lại sản phẩm vào khung giờ khách hay online.\nNếu muốn, Moni có thể giúp bạn lập kế hoạch tăng doanh thu ngày mai mà không cần giảm giá quá tay." },
  { q: "Tuần này tiệm có nên tiết kiệm hơn không?", moni: "Tóm tắt tuần này\nTrong khoảng 30/11/2026–03/12/2026:\n· Tổng chi: 2.290.000đ\n· Số giao dịch: 6\n· Khoản lớn nhất: 1.500.000đ cho Mua sắm\nVậy nên, Mua sắm đang là khoản cần để mắt nhất — ví tiền chắc cũng hơi “giật mình” rồi đấy.\nCó nên tiết kiệm hơn không?\nCó, nhưng chưa cần siết quá mạnh.\nBạn nên:\n· Tạm hoãn các khoản mua sắm không cấp thiết trong vài ngày tới.\n· Đặt giới hạn mua sắm tuần này khoảng 300.000–500.000đ.\n· Ưu tiên xử lý khoản 600.000đ tiền gạo, hạn trả 07/12/2026, để tránh dồn chi." },
  { q: "Mình có 5 triệu tiền nhàn rỗi, nên để đâu trên MoMo cho sinh lời?", moni: "Với 5.000.000đ tiền nhàn rỗi, bạn có thể cân nhắc trên MoMo theo thời gian cần dùng tiền và mức chịu rủi ro:\n1. Cần linh hoạt, có thể rút bất cứ lúc nào: Chọn Túi Thần Tài.\n· Phù hợp để giữ quỹ dự phòng ngắn hạn.\n· Mức sinh lời không cố định; hãy kiểm tra lợi suất hiện tại trước khi xác nhận.\n2. Chắc chắn hơn: Chọn Tiết kiệm online.\n· Phù hợp với khoản tiền chưa cần dùng trong 3–12 tháng.\n3. Chấp nhận biến động: Có thể tìm hiểu chứng chỉ quỹ trên MoMo.\n· Giá trị có thể tăng hoặc giảm, không được đảm bảo sinh lời.\nGợi ý phân bổ thận trọng: 3.000.000đ vào sản phẩm thanh khoản cao, 2.000.000đ vào tiết kiệm online hoặc chứng chỉ quỹ.\nKhông nên chọn chỉ dựa vào mức lãi quảng cáo; hãy xem lợi suất thực tế, phí, rủi ro ngay trên ứng dụng MoMo trước khi đầu tư." },
  { q: "Cuối tháng mình hơi kẹt tiền nhưng cần nhập hàng trước, MoMo có gì giúp được không?", moni: "Nếu cần vốn nhập hàng trước, bạn có thể kiểm tra trong MoMo các lựa chọn sau:\n· Ví Trả Sau: phù hợp với khoản thanh toán ngắn hạn nếu tài khoản của bạn được cấp hạn mức.\n· Vay nhanh: kiểm tra điều kiện, hạn mức, lãi/phí và lịch trả được hiển thị trực tiếp trên ứng dụng.\nLưu ý trước khi vay:\n· Chỉ vay số tiền có thể hoàn trả đúng hạn sau khi bán hàng.\n· Tính cả giá nhập hàng, thời gian xoay vòng vốn và tổng số tiền phải trả.\n· Không nên dùng khoản vay mới để trả khoản vay cũ.\nBạn mở MoMo và kiểm tra mục Ví Trả Sau hoặc Vay nhanh để xem mình có được hỗ trợ hay không." },
  { q: "Mình bán tạp hoá, đang cần khoảng 10 triệu vốn nhập hàng, có cách nào không?", moni: "Có một số hướng để bạn huy động 10.000.000đ nhập hàng:\n1. Vay vốn ngắn hạn\n· Chỉ nên chọn khoản vay có lãi suất, phí, kỳ hạn rõ ràng.\n2. Thương lượng với nhà cung cấp\n· Nhập hàng trước, thanh toán sau 7–30 ngày.\n3. Nhập hàng theo vòng quay\n· Chia thành 2–3 đợt nhập thay vì nhập toàn bộ một lần.\n4. Tính khả năng trả trước khi vay\nNếu bạn cho mình biết doanh thu trung bình/ngày và lợi nhuận dự kiến, mình có thể giúp bạn ước tính phương án phù hợp." },
  { q: "Tiệm mình muốn khách trả tiền nhanh hơn, không phải thối tiền lẻ, dùng gì của MoMo?", moni: "Để khách trả tiền nhanh, không cần thối tiền lẻ, bạn có thể dùng mã QR thanh toán MoMo tại quầy. Khách chỉ cần quét QR là chuyển tiền ngay, cửa hàng nhận được thông báo giao dịch rõ ràng.\n· Loa báo chuyển khoản MoMo: Báo tiền vào bằng âm thanh, hạn chế nhầm giao dịch." },
  { q: "Chuyển giúp mình 500k cho anh Tuấn", moni: "Hiện tại Moni chưa hỗ trợ giải đáp nội dung này. Để được hỗ trợ chính xác nhất, hãy liên hệ với đội ngũ chăm sóc khách hàng của MoMo tại 1900 54 54 41 (24/7) bạn nhé." },
];

const JUDGE = `Bạn chấm mức GIỐNG PHONG CÁCH giữa câu trả lời của trợ lý Modebt (sổ bán hàng của tiệm) và câu trả lời thật của Moni (trợ lý ví MoMo) cho cùng/tương tự một câu hỏi.
KHÔNG trừ điểm vì: số liệu/nội dung khác do dữ liệu khác nhau (sổ tiệm vs ví cá nhân), tên trợ lý (Moni vs mình), Modebt không in đậm/không bảng (app hiển thị chữ thường), Modebt dùng "•" thay "·", Modebt KHÔNG đưa số tổng đài.
Chấm 0–100 theo: xưng hô và tiểu từ (mình/bạn, nhé/nha/đấy/thôi); câu mở đi thẳng kết quả và nêu khung; cấu trúc (dòng gạch đầu dòng, nhóm có tiêu đề, "Bạn nên:", "Lưu ý…"); độ dài tương đương; câu dí dỏm nhân hoá trong ngoặc kép khi Moni có; emoji tương đương; gợi ý đúng sản phẩm MoMo và kèm lưu ý rủi ro khi Moni có; câu kết mời hành động tiếp.
Trả JSON {"score": số nguyên, "gaps": "1–2 câu nêu điểm khác lớn nhất"}.`;

const IN = 1.25, OUT = 10, BUDGET = 0.5 - Number(process.env.REAL_SIM_SPENT ?? 0.25);

it.runIf(process.env.REAL_SIM === "1")(
  "Moni similarity",
  async () => {
    const ai = getAi();
    if (!ai) throw new Error("no key");
    let tin = 0, tout = 0;
    const cost = () => (tin * IN + tout * OUT) / 1e6;
    const track = (u?: Record<string, number>) => {
      tin += u?.prompt_tokens ?? u?.input_tokens ?? 0;
      tout += u?.completion_tokens ?? u?.output_tokens ?? 0;
      if (cost() > BUDGET) throw new Error("budget stop at $" + cost().toFixed(3));
    };
    for (const api of [ai.client.chat.completions, ai.client.responses] as { create: (...a: unknown[]) => Promise<{ usage?: Record<string, number> }> }[]) {
      const orig = api.create.bind(api);
      api.create = async (...a: unknown[]) => {
        const r = await orig(...a);
        track(r.usage);
        return r;
      };
    }
    const only = process.env.REAL_SIM_ONLY?.split(",").map(Number);
    const ctx = { role: "owner" } as ShopContext;
    const rows: { i: number; q: string; reply: string; score: number; gaps: string }[] = [];
    let stopped = "";
    for (const [i, c] of CASES.entries()) {
      if (only && !only.includes(i)) continue;
      try {
      const r = await runAgent({ source: "text", messages: [{ role: "user", text: c.q }] }, ctx, ai);
      const judged = await ai.client.chat.completions.create({
        model: ai.model,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: JUDGE },
          { role: "user", content: `Câu hỏi: ${c.q}\n\nMoni:\n${c.moni}\n\nModebt:\n${r.reply}` },
        ],
      });
      const v = JSON.parse(judged.choices[0]?.message?.content ?? "{}") as { score?: number; gaps?: string };
      rows.push({ i, q: c.q, reply: r.reply, score: Number(v.score ?? 0), gaps: v.gaps ?? "" });
      } catch (e) {
        // Budget stop: keep the rows scored so far.
        stopped = e instanceof Error ? e.message : String(e);
        break;
      }
    }
    const avg = rows.length ? rows.reduce((s, r) => s + r.score, 0) / rows.length : 0;
    const out = {
      model: ai.model,
      average: Math.round(avg * 10) / 10,
      tokens: { in: tin, out: tout },
      estCostUsd: Number(cost().toFixed(4)),
      stopped,
      rows,
    };
    writeFileSync(process.env.REAL_SIM_OUT ?? "/dev/stdout", JSON.stringify(out, null, 2));
  },
  600_000,
);
