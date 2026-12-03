// Shared contract between the API (Track A) and the UI (Track B), and later the Expo app.
// Money is always an integer number of VND. Dates are ISO strings.
// Change this file only with the lead's approval: both tracks depend on it.
import { z } from "zod";

export const Vnd = z.number().int().nonnegative().max(10_000_000_000);
export const PositiveVnd = Vnd.refine((v) => v > 0, "Số tiền phải lớn hơn 0");

// Receivables (role customer): credit = khách mua chịu, payment = khách thanh toán.
// Payables (role supplier): purchase = nhập hàng chịu, payout = đã trả nhà cung cấp.
export const EntryKind = z.enum(["credit", "payment", "purchase", "payout"]);
export type EntryKind = z.infer<typeof EntryKind>;

export const Item = z.object({
  name: z.string().trim().min(1).max(80),
  qty: z.number().positive().max(10_000).default(1),
  unitPrice: Vnd.optional(),
});
export type Item = z.infer<typeof Item>;

export const Tone = z.enum(["gentle", "clear", "firm"]);
export type Tone = z.infer<typeof Tone>;

export const Channel = z.enum(["zalo", "sms", "copy"]);
export type Channel = z.infer<typeof Channel>;

export const RiskLevel = z.enum(["low", "medium", "high"]);
export type RiskLevel = z.infer<typeof RiskLevel>;

export const RiskReasonCode = z.enum(["overdue_days", "missed_promises", "balance_growing", "no_payment_days"]);
export type RiskReasonCode = z.infer<typeof RiskReasonCode>;

// ---------- Records returned by the API ----------

export type Shop = {
  id: string;
  name: string;
  bankBin: string | null; // NAPAS BIN, 6 digits, e.g. "971025" (Ví MoMo)
  bankAccount: string | null;
  bankAccountName: string | null;
};

export const PartyRole = z.enum(["customer", "supplier"]);
export type PartyRole = z.infer<typeof PartyRole>;

// A "Customer" row is any counterparty: a customer (phải thu) or a supplier (phải trả).
export type Customer = {
  id: string;
  role: PartyRole;
  name: string;
  phone: string | null;
  note: string | null;
  createdAt: string;
};

export type Entry = {
  id: string;
  customerId: string;
  kind: EntryKind;
  amount: number;
  items: Item[];
  note: string | null;
  occurredAt: string;
  source: "manual" | "voice" | "scan" | "bank";
  createdByLabel?: string | null; // round 3: who wrote it (shared shops)
  voidedAt: string | null;
  voidReason: string | null;
  replacesEntryId: string | null;
  dueDate: string | null; // YYYY-MM-DD, only for kind "purchase"
};

export type Promise_ = {
  id: string;
  customerId: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  status: "open" | "kept" | "missed";
};

export type RiskReason = { code: RiskReasonCode; value: number };
export type Risk = { score: number; level: RiskLevel; reasons: RiskReason[]; explanation: string };

export type Aging = { d0_7: number; d8_30: number; d31plus: number };

export type DueItem = { dueDate: string; amount: number }; // unpaid part of purchases due that day (FIFO payouts)

export type CustomerSummary = Customer & {
  balance: number; // customer: chưa thu; supplier: cần trả
  nextDue: DueItem | null; // suppliers only
  oldestUnpaidAt: string | null;
  lastPaymentAt: string | null;
  risk: Risk;
};

// ---------- Request bodies (validated on the server with these schemas) ----------

export const CreateCustomer = z.object({
  role: PartyRole.default("customer"),
  name: z.string().trim().min(1).max(60),
  phone: z.string().trim().regex(/^0\d{9}$/, "SĐT gồm 10 số, bắt đầu bằng 0").nullable().optional(),
  note: z.string().trim().max(200).nullable().optional(),
});
export type CreateCustomer = z.infer<typeof CreateCustomer>;
export const UpdateCustomer = CreateCustomer.partial();

export const CreateEntry = z.object({
  customerId: z.string().uuid(),
  kind: EntryKind,
  amount: PositiveVnd,
  items: z.array(Item).max(50).default([]),
  note: z.string().trim().max(200).nullable().optional(),
  occurredAt: z.string().datetime().optional(), // default: now
  source: z.enum(["manual", "voice"]).default("manual"),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), // purchase only
});
// Server rule: credit/payment only for role customer; purchase/payout only for role supplier.
export type CreateEntry = z.infer<typeof CreateEntry>;

export const VoidEntry = z.object({
  reason: z.string().trim().min(1).max(120),
  replacement: CreateEntry.omit({ customerId: true }).optional(), // "hủy + ghi lại"
});
export type VoidEntry = z.infer<typeof VoidEntry>;

export const CreatePromise = z.object({
  customerId: z.string().uuid(),
  amount: PositiveVnd,
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type CreatePromise = z.infer<typeof CreatePromise>;

export const UpdateShop = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  bankBin: z.string().regex(/^\d{6}$/).nullable().optional(),
  bankAccount: z.string().regex(/^[0-9A-Za-z]{4,19}$/).nullable().optional(),
  bankAccountName: z.string().trim().max(50).nullable().optional(),
});
export type UpdateShop = z.infer<typeof UpdateShop>;

export const ParseEntryRequest = z.object({ text: z.string().trim().min(1).max(500) });
export const ParsedEntry = z.object({
  customerName: z.string().nullable(),
  kind: EntryKind,
  items: z.array(Item),
  amount: Vnd.nullable(),
  confidence: z.number().min(0).max(1),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), // purchase only, e.g. "hẹn 15 ngày"
});
export type ParsedEntry = z.infer<typeof ParsedEntry>;
export type ParseEntryResponse = {
  parsed: ParsedEntry;
  candidates: Pick<Customer, "id" | "name">[]; // best matches first, max 3
  warnings: string[]; // e.g. "Tổng các món (80.000đ) khác số tiền (85.000đ)"
  usedAi: boolean;
};

export const ReminderRequest = z.object({ customerId: z.string().uuid(), tone: Tone });
export type ReminderResponse = {
  message: string; // ready to send, already contains the statement link
  balance: number;
  statementUrl: string;
  usedAi: boolean;
};

export const LogReminder = z.object({
  customerId: z.string().uuid(),
  tone: Tone,
  channel: Channel,
  message: z.string().min(1).max(1000),
});

// Speech to text for the mobile app: multipart/form-data with field "audio"
// (m4a/aac/webm/wav, at most 60 s and 4 MB). Vietnamese transcription.
export type TranscribeResponse = { text: string };

// ---------- Endpoints (all JSON; errors are { error: string } with 4xx/5xx) ----------
// Authenticated: web uses the Supabase session cookie; the mobile app sends
// "Authorization: Bearer <supabase access_token>" (anonymous user) instead. Same shop rules.
//   GET    /api/shop                         -> Shop (creates the shop row on first call)
//   PATCH  /api/shop            UpdateShop   -> Shop
//   GET    /api/customers?q=&sort=balance|overdue|risk|due&role=customer|supplier -> CustomerSummary[] (role default customer)
//   POST   /api/customers       CreateCustomer -> Customer
//   GET    /api/customers/:id                -> { customer: CustomerSummary, entries: Entry[], promises: Promise_[] }
//   PATCH  /api/customers/:id   UpdateCustomer -> Customer
//   POST   /api/entries         CreateEntry  -> Entry
//   POST   /api/entries/:id/void VoidEntry   -> { voided: Entry, replacement: Entry | null }
//   POST   /api/promises        CreatePromise -> Promise_
//   POST   /api/share-links     { customerId } -> { token: string, url: string }   (returns the active link if one exists)
//   DELETE /api/share-links/:token           -> { ok: true }
//   POST   /api/reminders       LogReminder  -> { ok: true }
//   GET    /api/reports                      -> Reports
//   POST   /api/ai/parse-entry  ParseEntryRequest -> ParseEntryResponse
//   POST   /api/ai/reminder     ReminderRequest   -> ReminderResponse
//   POST   /api/ai/transcribe   multipart audio   -> TranscribeResponse
//   POST   /api/demo/seed                     -> DemoSeedResponse (fills the caller's own empty shop with sample customers; 409 if it already has customers)
// Public (no login):
//   GET    /api/statement/:token -> Statement

export type Statement = {
  shopName: string;
  customerName: string; // first name only is fine; never the phone number
  balance: number;
  entries: Pick<Entry, "kind" | "amount" | "items" | "note" | "occurredAt">[]; // non-voided, newest first
  vietqr: { payload: string; bankBin: string; bankAccount: string; bankAccountName: string | null } | null;
  generatedAt: string;
};

export type DemoSeedResponse = { created: number }; // seeds customers AND suppliers

export type PayableDue = DueItem & { supplierId: string; supplierName: string };
export type Reports = {
  collectWithin7Days: number;
  overdueCollect: number;
  overduePay: number;
  totalOutstanding: number; // phải thu (customers)
  aging: Aging;
  collectFirst: CustomerSummary[];
  totalPayable: number; // phải trả (suppliers)
  dueWithin7Days: number;
  payableSchedule: PayableDue[]; // all unpaid due items, soonest first
};

// =====================================================================
// Round 3 (2026-11-29): new features. Designs: design/canvas/project/
// iPhone-{ScanBook,ScanBookReview,ScanInvoice,Drawer,AutoMatch,AskBuy,Paylater,Profit,DueAlert,Weekly,Family}
// and SME-{Cashflow,AskBuy,Import}.
// =====================================================================

const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/); // "2026-11"

// ---- Nhập từ ảnh (chụp sổ cũ / hóa đơn nhà cung cấp) ----
// POST /api/ai/scan  multipart: field "image" (jpeg/png/webp/heic, ≤ 4 MB), field "kind" = "book" | "invoice"
export const ScanKind = z.enum(["book", "invoice"]);
export type ScanKind = z.infer<typeof ScanKind>;
export type ScanLine = {
  partyName: string;            // as read; matched to an existing party when possible
  partyId: string | null;       // existing party id if matched (same role)
  role: PartyRole;              // book -> customer, invoice -> supplier
  kind: EntryKind;              // book -> "credit" (or "payment" if the line says đã trả), invoice -> "purchase"
  amount: number | null;        // null if unreadable
  date: string | null;          // YYYY-MM-DD if written
  dueDate: string | null;       // invoice only
  items: Item[];
  confidence: number;           // 0..1; < 0.6 => UI flags "cần kiểm tra"
  note: string | null;          // e.g. "Chữ mờ"
};
export type ScanResponse = { kind: ScanKind; lines: ScanLine[]; warnings: string[]; usedAi: boolean; doc?: ScanDoc };  // doc: vòng 10, kind=invoice

// POST /api/import  ImportRequest -> ImportResponse
// Creates missing parties by name (same role) and one entry per line, source "scan". All-or-nothing.
export const ImportLine = z.object({
  partyId: z.string().uuid().nullable().optional(),
  partyName: z.string().trim().min(1).max(60),
  role: PartyRole,
  kind: EntryKind,
  amount: PositiveVnd,
  items: z.array(Item).max(50).default([]),
  note: z.string().trim().max(200).nullable().optional(),
  occurredAt: z.string().datetime().optional(),
  dueDate: IsoDate.nullable().optional(),
});
export const ImportRequest = z.object({ lines: z.array(ImportLine).min(1).max(100) });
export type ImportRequest = z.infer<typeof ImportRequest>;
export type ImportResponse = { createdParties: number; createdEntries: number; entryIds: string[] };
// Entry.source gains "scan" | "bank" (bank = gạch sổ từ tiền về).

// ---- Ngăn kéo ảo ----
// GET /api/cash -> CashDrawer ; PUT /api/cash  UpdateCash -> CashDrawer
export const UpdateCash = z.object({ cash: Vnd, bank: Vnd });
export type CashDrawer = {
  cash: number;                 // tiền mặt trong ngăn kéo
  bank: number;                 // tài khoản nhận tiền
  total: number;                // cash + bank
  reserveForSuppliers: number;  // = Reports.totalPayable, capped at total
  dueWithin7Days: number;
  profitEstimate: number;       // min(current month profit if known else 0, total - reserve), ≥ 0
  capital: number;              // total - reserve - profitEstimate, ≥ 0
  shortfall: number;            // max(0, totalPayable - total): thiếu để trả hết nhà cung cấp
  updatedAt: string | null;     // null = chưa nhập lần nào
  sentence: string;             // "Ngăn kéo có 4,2 triệu, nhưng 2,65 triệu là tiền trả nhà cung cấp."
};

// ---- Lời lỗ tháng ----
// GET /api/profit?month=YYYY-MM -> Profit (default current month, Asia/Ho_Chi_Minh)
// PUT /api/profit  UpdateProfit -> Profit
export const UpdateProfit = z.object({ month: Month, revenue: Vnd, cogs: Vnd, expenses: Vnd });
export type Profit = {
  month: string;
  revenue: number | null;       // null = chưa nhập
  cogs: number | null;          // giá vốn
  expenses: number | null;      // chi phí cửa hàng
  profit: number | null;        // revenue - cogs - expenses (may be negative)
  previousProfit: number | null;
  sentence: string;             // "Tháng 11 tiệm lời khoảng 6.300.000đ" / "Chưa có số liệu tháng 11"
};

// ---- Hỏi trước khi nhập hàng ----
// POST /api/ai/ask-buy  AskBuyRequest -> AskBuyResponse
export const AskBuyRequest = z.object({ question: z.string().trim().min(1).max(300) });
export type CashflowDay = { date: string; outflow: number; inflow: number }; // next 14 days; outflow = payable due items, inflow = open promises
export type AskBuyResponse = {
  verdict: "yes" | "partial" | "no";
  requestedAmount: number | null;   // parsed from the question
  suggestedAmount: number | null;   // how much is safe now
  headline: string;                 // "Chưa nên nhập đủ 8 triệu ngay"
  reasons: string[];                // 2-4 short sentences with numbers
  cashflow: CashflowDay[];
  paylaterSuggested: boolean;       // true when verdict != "yes" and requested > suggested
  usedAi: boolean;
};

// ---- Tiền về, tự gạch sổ (mô phỏng: không nối ngân hàng thật) ----
// POST /api/incoming  SimulateIncoming -> IncomingPayment   (nút "Giả lập tiền về")
// GET  /api/incoming?status=pending -> IncomingPayment[]
// POST /api/incoming/:id/confirm  ConfirmIncoming -> { incoming: IncomingPayment, entry: Entry | null }
export const SimulateIncoming = z.object({ amount: PositiveVnd, memo: z.string().trim().max(120).default("") });
export type IncomingCandidate = { customerId: string; name: string; balance: number; score: number };
export type IncomingPayment = {
  id: string;
  amount: number;
  memo: string;
  receivedAt: string;
  status: "pending" | "matched" | "ignored";
  confident: boolean;               // one candidate with score ≥ 0.8 and amount ≤ balance
  candidates: IncomingCandidate[];  // best first, max 3, customers only
  entryId: string | null;           // payment entry created on confirm
};
export const ConfirmIncoming = z.object({ customerId: z.string().uuid().nullable() }); // null = "Không phải tiền của khách"

// ---- Tóm tắt tuần ----
// GET /api/weekly -> Weekly
export type Weekly = {
  weekStart: string; weekEnd: string;    // Monday..Sunday, Asia/Ho_Chi_Minh
  collected: number;                     // payments this week
  newCredit: number;                     // credit this week
  paidSuppliers: number;                 // payouts this week
  collectFirst: CustomerSummary[];       // max 3
  dueSoon: PayableDue[];                 // due in next 7 days
  attention: { customerId: string; name: string; text: string }[]; // e.g. "Hẹn thanh toán đã qua 3 ngày"
};

// ---- Sổ dùng chung nhiều máy ----
// GET    /api/members -> { me: Member; members: Member[] }
// POST   /api/members/invite  CreateInvite -> Invite         (owner only)
// POST   /api/members/join    JoinShop -> { shop: Shop; me: Member }   (any signed-in user; leaves their own empty shop)
// PATCH  /api/members/:id     { role } -> Member              (owner only, cannot change owner)
// DELETE /api/members/:id     -> { ok: true }                 (owner only)
export const MemberRole = z.enum(["owner", "editor", "viewer"]); // viewer = chỉ xem
export type MemberRole = z.infer<typeof MemberRole>;
export type Member = { id: string; userId: string; label: string; role: MemberRole; joinedAt: string; lastSeenAt: string | null };
export const CreateInvite = z.object({ role: MemberRole.exclude(["owner"]), label: z.string().trim().min(1).max(40) });
export type Invite = { code: string; url: string; role: MemberRole; label: string; expiresAt: string }; // code: 6 digits, 24 h
export const JoinShop = z.object({ code: z.string().regex(/^\d{6}$/) });
// Entry gains createdByLabel: string | null (who wrote it) when the shop has more than one member.

// ---- Hỏi AI (round 4): khung hỏi đáp thay cho "Hỏi nhập hàng" ----
// POST /api/ai/chat  ChatRequest -> ChatResponse   (rate limit 30/giờ/user; no key -> 503)
// The server builds the shop context (reports, suppliers due, cash drawer, profit, cashflow 14 days, weekly)
// and answers only from it. When the question is about buying stock ("nhập thêm 8 triệu…"),
// it runs the same deterministic ask-buy calculation and returns it in `askBuy` for the UI card.
export const ChatMessage = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(1000),
});
export type ChatMessage = z.infer<typeof ChatMessage>;
export const ChatRequest = z.object({
  messages: z.array(ChatMessage).min(1).max(20), // last one is the user's question
});
export type ChatRequest = z.infer<typeof ChatRequest>;
export type ChatResponse = {
  answer: string;                  // plain Vietnamese text, no markdown, ≤ ~120 words
  askBuy: AskBuyResponse | null;   // present for "nên nhập hàng không" questions (also follow-ups in the same conversation)
  offers: FinanceOffer[];          // round 5: MoMo product suggestions that fit this answer (may be empty)
  links: { label: string; href: string }[]; // e.g. { label: "Xem Quán cà phê Góc Phố", href: "/customers/<id>" } (web paths; app maps them)
  suggestions: string[];           // 2-3 follow-up questions
  usedAi: boolean;                 // false = rule-based fallback answer
};

// ---- Gợi ý sản phẩm tài chính MoMo (round 5) ----
// Deterministic rules on the server (lib/core), never invented by the model. Terms/rates are NOT known:
// the UI shows "Điều kiện do MoMo và đối tác quyết định" and never prints a rate, fee or limit.
//   paylater ("Ví Trả Sau"): buying stock, cash after the 7-day supplier reserve is short of the purchase,
//     the shop is profitable this month (profit > 0) and the shortfall ≤ 2 × monthly profit. amount = the short part.
//   savings ("Túi Thần Tài"): idle money = drawer total − reserveForSuppliers − capital buffer (20% of total) ≥ 1.000.000đ.
//     amount = that idle money rounded down to 100.000đ.
// GET /api/offers -> FinanceOffer[]   (for the Cash flow / Drawer screens)
export type FinanceOfferId = "paylater" | "savings";
export type FinanceOffer = {
  id: FinanceOfferId;
  provider: "MoMo";
  name: string;                // "Ví Trả Sau" | "Túi Thần Tài"
  headline: string;            // "Nhập đủ 8 triệu ngay, trả phần 5 triệu sau"
  reasons: string[];           // 2-3 short sentences with real numbers from the ledger
  amount: number | null;       // VND the suggestion is about
  note: string;                // "Điều kiện do MoMo và đối tác quyết định. Chỉ dùng khi chắc trả đúng hạn." (savings: "Lợi suất do MoMo và đối tác công bố.")
};

// ---- Round 6: dashboard + lịch thu/trả ----
// GET /api/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD  (cookie hoặc Bearer; to - from ≤ 62 ngày) -> CalendarResponse
export type CalendarEventKind = "collect" | "pay"; // collect = khách hẹn trả mình; pay = mình cần trả nhà cung cấp
export type CalendarEvent = {
  id: string;            // "promise:<id>" | "due:<supplierId>:<dueDate>"
  kind: CalendarEventKind;
  date: string;          // YYYY-MM-DD
  partyId: string;
  partyName: string;
  amount: number;        // collect: số tiền hẹn (≤ số dư hiện tại); pay: phần chưa trả của hạn đó
  status: "upcoming" | "today" | "overdue"; // so với hôm nay (VN). Quá hạn = date < hôm nay và vẫn chưa xong
};
export type CalendarResponse = {
  from: string; to: string;
  events: CalendarEvent[];          // trong [from, to], sắp theo date rồi kind ("collect" trước)
  overdue: CalendarEvent[];         // MỌI sự kiện quá hạn trước `from` (để luôn thấy), mới nhất trước
  totals: { collect: number; pay: number }; // tổng amount của events (không gồm overdue)
};
// Quy tắc: collect lấy Promise_ status "open" (và "missed" nhưng khách vẫn còn số dư > 0 → status "overdue").
// pay lấy từ cùng hàm tính payableSchedule (không viết lại FIFO).

// Reports thêm (không phá field cũ):
//   collectWithin7Days: number;     // tổng lời hẹn open trong 7 ngày tới (gồm hôm nay)
//   overdueCollect: number;         // tổng lời hẹn quá hạn còn số dư
//   overduePay: number;             // tổng phần phải trả đã quá hạn

// ---- Round 7: "Việc nên làm hôm nay" (AI todo list on Tổng quan) ----
// GET /api/ai/todos            (cookie hoặc Bearer) -> TodoResponse   ; ?refresh=1 bỏ qua cache
// Mọi ứng viên và MỌI con số do code tính (lib/core/todos.ts, hàm thuần, có test) từ:
// reports, calendar (overdue + 7 ngày tới), customers, suppliers, cash drawer, weekly, incoming pending.
// AI chỉ: (1) viết lại title/reason/impact cho tự nhiên, (2) viết summary, (3) có thể đổi thứ tự TRONG cùng priority.
// Server kiểm tra output AI: id phải thuộc tập ứng viên, không thêm/bớt item, mọi số tiền xuất hiện trong text
// phải khớp số của item; sai → dùng bản rule-based (usedAi=false). Không có OPENAI key → usedAi=false.
// Cache theo shop + ngày (VN) + "dấu vân tay" dữ liệu (đổi sổ thì tính lại). Không gọi AI quá 1 lần/phút/shop.
export type TodoKind =
  | "collect"    // khách hẹn trả hôm nay → nhận tiền
  | "remind"     // khách quá hẹn / rủi ro cao → nhắc
  | "promise"    // khách còn dư lâu mà chưa có lời hẹn → xin lời hẹn
  | "pay"        // hạn trả NCC quá hạn / sắp đến
  | "cash"       // tiền đang có không đủ cho hạn 7 ngày tới, hoặc chưa cập nhật tiền đang có
  | "reconcile"  // có tiền về chờ gạch sổ
  | "review";    // xu hướng: bán chịu mới > tiền thu tuần này, v.v.
export type TodoAction =
  | { type: "remind"; customerId: string }    // mở /customers/:id/remind
  | { type: "payment"; customerId: string }   // mở sheet ghi "Nhận tiền"
  | { type: "promise"; customerId: string }   // mở sheet "Hẹn thanh toán"
  | { type: "payout"; supplierId: string }    // mở sheet ghi "Đã trả"
  | { type: "link"; href: string };           // đường dẫn nội bộ bắt đầu bằng "/"
export type TodoItem = {
  id: string;            // ổn định qua các lần tính: `${kind}:${partyId ?? "shop"}:${dueDate ?? today}`
  kind: TodoKind;
  priority: "high" | "medium" | "low";
  title: string;         // ≤ 70 ký tự, bắt đầu bằng động từ: "Nhắc Quán ốc Hoàng Gia thanh toán"
  reason: string;        // ≤ 140 ký tự, có số thật: "Lỡ hẹn 4 lần, còn 460.000đ chưa thu từ 03/09"
  impact: string | null; // ≤ 40 ký tự: "Thu về 460.000đ" | "Tránh quá hạn" | null
  amount: number | null; // VND liên quan
  partyId: string | null;
  partyName: string | null;
  dueDate: string | null; // YYYY-MM-DD nếu gắn ngày
  action: TodoAction;
};
export type TodoResponse = {
  generatedAt: string;   // ISO
  summary: string;       // 1–2 câu: "Hôm nay nên thu 3 khoản (~720.000đ) và trả Gạo Đồng Xanh trước 17h."
  items: TodoItem[];     // tối đa 8; high → medium → low, trong cùng mức: dueDate sớm trước, rồi amount lớn
  usedAi: boolean;
};
// Không dùng chữ "nợ"/"trả nợ". Trạng thái "đã xong / để sau" do client giữ (localStorage theo shop + ngày), không cần API.

// =====================================================================
// Round 8 (2026-12-02): "Modebt AI" — app AI-first, AI làm thay bằng lời qua tools
// =====================================================================
// POST /api/ai/agent  AgentRequest -> AgentResponse   (cookie hoặc Bearer)
// Server chạy model có tool calling. Tool ĐỌC chạy ngay trên sổ của người gọi; tool GHI KHÔNG ghi gì,
// chỉ tạo ProposedAction (lưu tạm phía server, TTL 15 phút, gắn shop + user). Mọi số tiền/ngày do code
// parse + validate (zod) từ tham số tool; model không được tự tính tổng. Không có OPENAI key → bộ hiểu
// câu theo luật (dùng parse-entry hiện có) vẫn đề xuất được các thao tác cơ bản, usedAi=false.
// Tên đối tác khớp bằng normalizeVi; nhiều ứng viên → action có `candidates`, người dùng chọn trước khi xác nhận.
export const AgentMessage = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string().trim().min(1).max(1000),
});
export type AgentMessage = z.infer<typeof AgentMessage>;
// Trợ lý nổi trên mọi trang web: client gửi kèm ngữ cảnh trang người dùng đang xem.
// Đây là DỮ LIỆU THAM KHẢO do client gửi (không tin tuyệt đối): số tiền vẫn phải lấy bằng tool đọc sổ;
// partyId phải được server kiểm tra thuộc shop của người gọi trước khi dùng.
export const PageKind = z.enum([
  "overview", "customers", "customer", "suppliers", "supplier", "remind",
  "cashflow", "reports", "import", "settings", "ask", "other",
]);
export type PageKind = z.infer<typeof PageKind>;
export const PageContext = z.object({
  path: z.string().trim().max(200),                     // "/customers/5b1…"
  title: z.string().trim().max(120),                    // "Chị Lan — khách hàng"
  kind: PageKind,
  partyId: z.string().uuid().nullable().optional(),     // trang chi tiết khách / nhà cung cấp
  view: z.record(z.string(), z.string().max(80)).optional(), // bộ lọc/tab đang chọn: { tab: "tuần", range: "2026-12" }
  summary: z.string().trim().max(4000),                 // chữ người dùng đang thấy (đã rút gọn) – không chứa SĐT đầy đủ
  selection: z.string().trim().max(500).optional(),     // đoạn người dùng bôi đen, nếu có
  window: z.object({                                    // ngữ cảnh cửa sổ dạng chữ (không gửi ảnh chụp)
    viewport: z.string().trim().max(2000).optional(),   // chữ trong <main> đang nằm trong màn hình
    dialog: z.string().trim().max(1500).optional(),     // dialog/sheet đang mở (trừ khung Moni)
    focus: z.string().trim().max(200).optional(),       // nhãn ô đang chọn
  }).optional(),
});
export type PageContext = z.infer<typeof PageContext>;
export const AgentRequest = z.object({
  messages: z.array(AgentMessage).min(1).max(20),   // client gửi tối đa 20 lượt gần nhất
  source: z.enum(["text", "voice"]).default("text"),
  pageContext: PageContext.optional(),              // chỉ trợ lý nổi gửi; /ai không gửi
});
export type AgentRequest = z.infer<typeof AgentRequest>;

export type AgentToolName =
  // đọc (chạy ngay)
  | "find_party" | "get_party" | "list_due" | "get_reports" | "get_cash" | "get_weekly"
  | "get_capital"                                                       // vòng 11
  | "search_entries" | "get_profit" | "get_aging" | "rank_parties" | "compare_periods" | "cashflow_forecast"
  | "run_skill" | "load_skill" | "propose_plan"
  | "ask_user"                                                          // vòng 16: hỏi lại kèm lựa chọn
  | "momo_products"                                                     // gợi ý sản phẩm MoMo như Moni
  // ghi (chỉ đề xuất)
  | "record_entry" | "create_promise" | "draft_reminder" | "create_party" | "update_cash" | "void_entry";

export type ActionKind = "entry" | "promise" | "reminder" | "party" | "cash" | "void" | "import";  // import: vòng 10 (trang sổ chụp)
export type ActionCandidate = { partyId: string; name: string; role: PartyRole; balance: number };
export type ProposedAction = {
  id: string;                    // id phía server, dùng để xác nhận
  kind: ActionKind;
  title: string;                 // "Ghi Anh Tuấn mua chịu 50.000đ"
  lines: { label: string; value: string }[]; // hiển thị để kiểm tra: Đối tác, Loại, Số tiền, Hẹn trả, Ghi chú…
  // dữ liệu thật sẽ ghi (client hiển thị/cho sửa số tiền & ngày trước khi xác nhận):
  entry?: { partyId: string | null; partyName: string; role: PartyRole; kind: EntryKind; amount: number; note: string | null; dueDate: string | null };
  promise?: { customerId: string; customerName: string; amount: number; dueDate: string };
  reminder?: { customerId: string; customerName: string; tone: Tone; message: string; balance: number };
  party?: { role: PartyRole; name: string; phone: string | null };
  cash?: { cash: number; bank: number };
  void?: { entryId: string; reason: string; summary: string };
  import?: { lines: z.infer<typeof ImportLine>[] };                    // vòng 10
  candidates: ActionCandidate[]; // > 0 khi tên mơ hồ / chưa có: client bắt chọn (hoặc "Tạo mới") trước khi xác nhận
  warnings: string[];            // "Số tiền lớn hơn số dư hiện tại 120.000đ", "Ngày hẹn đã qua"…
  expiresAt: string;
  draft?: boolean;               // vòng 15: true = bản đọc nháp (NDJSON stage "draft"), KHÔNG được xác nhận
};
export type AgentCard =
  | Round14Card
  | { type: "party"; party: CustomerSummary }
  | { type: "due_list"; title: string; items: CalendarEvent[] }
  | { type: "totals"; title: string; rows: { label: string; amount: number; tone?: "in" | "out" | "neutral" }[] }
  | { type: "document"; doc: ScanDoc }                       // vòng 10: hoá đơn / phiếu đã đọc
  | { type: "book_lines"; lines: ScanLine[] }               // vòng 10: trang sổ đã đọc
  | { type: "choices"; question: string; options: string[] }; // vòng 16: bấm một lựa chọn = gửi câu đó
export type AgentResponse = {
  reply: string;                 // câu trả lời ngắn, tiếng Việt, không dùng chữ "nợ"
  actions: ProposedAction[];     // 0..2 thao tác chờ xác nhận (vòng 12: câu ghép tối đa 2)
  cards: AgentCard[];            // dữ liệu thật để client vẽ (không để AI tự viết số)
  toolsUsed: AgentToolName[];
  suggestions: string[];         // 2–4 câu gợi ý tiếp theo ("Nhắc luôn cô Lan?", "Xem tuần này cần trả bao nhiêu")
  usedAi: boolean;
};

// POST /api/ai/agent/actions/:id/confirm  ConfirmAction -> ConfirmResult
// Server lấy action đã lưu (đúng shop/user, chưa hết hạn, chưa dùng), áp các chỉnh sửa cho phép, validate lại
// bằng schema hiện có (CreateEntry, CreatePromise, CreateCustomer, UpdateCash, VoidEntry) rồi mới ghi. Idempotent:
// xác nhận lần 2 trả lại cùng kết quả.
export const ConfirmAction = z.object({
  partyId: z.string().uuid().nullable().optional(),        // chọn từ candidates; null + createParty = tạo mới
  createParty: z.boolean().optional(),
  amount: PositiveVnd.optional(),                          // sửa số tiền
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  message: z.string().trim().max(1000).optional(),         // sửa lời nhắc
});
export type ConfirmAction = z.infer<typeof ConfirmAction>;
export type ConfirmResult = {
  actionId: string;
  kind: ActionKind;
  summary: string;               // "Đã ghi Anh Tuấn mua chịu 50.000đ. Chưa thu còn 270.000đ."
  entry?: Entry;
  promise?: Promise_;
  reminder?: { message: string; shareUrl: string; phone: string | null }; // client mở Zalo/SMS share sheet
  party?: Customer;
  cash?: CashDrawer;
  import?: ImportResponse;                                // vòng 10
  undo: { entryId: string } | null; // hoàn tác = POST /api/entries/:id/void (đã có)
};
// POST /api/ai/agent/actions/:id/cancel -> { ok: true }


// ===================== Round 10 — AI nhìn ảnh (OCR) + giọng nói chuẩn + Eval =====================
// Brief: docs/briefs/2026-12-02-vision-voice-eval.md
// Số tiền luôn là số nguyên VND. Mọi phép kiểm tra cộng/thuế/bằng chữ do CODE làm (checks), không do AI.
export type DocType = "vat_invoice" | "sales_invoice" | "delivery_note" | "receipt" | "other";
export type DocField<T> = { value: T | null; confidence: number };   // 0..1; < 0.6 => UI tô "cần kiểm tra"
export type DocParty = {
  name: DocField<string>; taxCode: DocField<string>; address: DocField<string>;
  phone: DocField<string>; bankAccount: DocField<string>;
};
export type DocItem = {
  name: string; unit: string | null; qty: number | null; unitPrice: number | null; amount: number | null;
  confidence: number; note: string | null;            // vd "trong đó: giá chuyển quyền SDĐ"
};
export type DocCheckRule =
  | "items_sum"        // tổng thành tiền các dòng ≈ subtotal (hoặc total khi không có thuế)
  | "vat_math"         // subtotal × vatRate ≈ vatAmount (±1đ/dòng làm tròn)
  | "total_math"       // subtotal (+ phần không chịu thuế) + vatAmount = total
  | "words_match"      // totalInWords đọc ra số == total
  | "date_valid" | "tax_code_valid";
export type DocCheck = { rule: DocCheckRule; ok: boolean; detail: string };
export type ScanDoc = {
  docType: DocType;
  formNo: DocField<string>;        // Mẫu số
  series: DocField<string>;        // Ký hiệu
  invoiceNo: DocField<string>;     // Số
  issueDate: DocField<string>;     // YYYY-MM-DD
  seller: DocParty;
  buyer: DocParty;
  paymentMethod: DocField<string>; // "TM", "CK", "TM/CK"...
  items: DocItem[];
  subtotal: DocField<number>;      // Cộng tiền hàng (cơ sở tính thuế)
  nonTaxable: DocField<number>;    // phần không chịu thuế GTGT nếu có (vd giá quyền SDĐ)
  vatRate: DocField<number>;       // 0, 0.05, 0.08, 0.1 ... (null nếu không có)
  vatAmount: DocField<number>;
  total: DocField<number>;         // Tổng cộng tiền thanh toán
  totalInWords: DocField<string>;
  handwritten: boolean;
  checks: DocCheck[];
  ledgerRole: PartyRole | null;    // supplier nếu cửa hàng là người mua, customer nếu cửa hàng là người bán, null nếu không rõ
  pending?: string[];              // vòng 15: ô đang đọc lại ("total", "items.0.amount"); [] hoặc thiếu = xong
};

// POST /api/ai/agent/image  multipart: image (jpeg/png/webp/heic ≤ 8 MB), text? (lời kèm ảnh), messages? (JSON AgentMessage[])
//   -> AgentResponse
//   hoá đơn/phiếu: cards [{type:"document"}], actions [entry purchase (supplier=seller) | credit (customer=buyer)] có candidates như vòng 8
//   trang sổ:      cards [{type:"book_lines"}], actions [{kind:"import"}] (1 action cho cả trang)
//   ảnh khác:      reply giải thích, không action.
// ProposedAction.import?: { lines: ImportLine[] }   ConfirmResult.import?: ImportResponse
// Confirm "import" dùng lại logic POST /api/import trong cùng request (không cần migration mới).

// Eval (không phải API sản phẩm): eval/README.md
//   eval/data/ocr/<case>.{jpg|png} + <case>.json  { kind: "invoice"|"book", expect: Partial<ScanDoc values> | ScanLine-like[] , tags: string[] }
//   eval/data/voice/<case>.m4a + <case>.json      { transcript: string, expect: { tool, partyName?, amount?, kind?, dueDate? }, tags }
//   eval/data/agent/cases.json                    [{ id, text, expect: { tool, actionKind?, partyName?, amount?, entryKind?, dueDate?, cardType? }, tags }]
//   npm run eval -- --suite ocr|voice|agent|all [--base http://127.0.0.1:3109]
//   -> eval/results/<ISO>-<suite>.json + eval/results/latest.md (field accuracy, pass rate, latency p50/p95)


// ===================== Round 11 — Nguồn vốn (có thể điều chỉnh) =====================
// Brief: docs/briefs/2026-12-02-capital-pages-redesign.md
// GET /api/capital -> CapitalSummary ; PUT /api/capital UpdateCapital -> CapitalSummary (owner/editor; viewer 403)
// PUT thay cả danh sách (tối đa 20 dòng). Mọi tổng/tỉ lệ do code tính (lib/core/capital.ts); AI chỉ diễn giải.
export const CapitalKind = z.enum(["owner", "bank_loan", "credit_line", "family", "supplier_credit", "other"]);
export type CapitalKind = z.infer<typeof CapitalKind>;
export const CapitalSourceInput = z.object({
  id: z.string().uuid().optional(),                  // giữ id cũ khi sửa; bỏ trống = dòng mới
  kind: CapitalKind,
  label: z.string().trim().min(1).max(60),
  amount: Vnd,
  monthlyRate: z.number().min(0).max(10).nullable(),  // lãi %/tháng, vd 1.2 = 1,2%/tháng
  dueDate: IsoDate.nullable(),                         // ngày đáo hạn
  note: z.string().trim().max(200).nullable(),
});
export const UpdateCapital = z.object({ sources: z.array(CapitalSourceInput).max(20) });
export type UpdateCapital = z.infer<typeof UpdateCapital>;
export type CapitalSource = {
  id: string;
  kind: CapitalKind;
  label: string;
  amount: number;
  monthlyRate: number | null;
  dueDate: string | null;
  note: string | null;
  updatedAt: string;
};
export type CapitalSummary = {
  sources: CapitalSource[];          // theo thứ tự người dùng nhập
  totalCapital: number;              // Σ amount
  borrowed: number;                  // Σ amount của mọi kind ≠ owner
  ownerShare: number | null;         // % vốn tự có (0..100, làm tròn 1 số lẻ); null khi tổng = 0
  monthlyInterest: number;           // Σ round(amount × rate / 100)
  nextDue: { id: string; label: string; dueDate: string; amount: number; days: number } | null; // khoản vay đáo hạn sớm nhất (≥ hôm nay)
  cashOnHand: number;                // cash + bank (ngăn kéo)
  totalPayable: number;
  totalOutstanding: number;
  payableCoverage: number | null;    // (cash+bank) / totalPayable, 2 số lẻ; null khi không có phải trả
  workingCapital: number;            // cash + bank + totalOutstanding − totalPayable (có thể âm)
  week: { cashOnHand: number; collect: number; pay: number; gap: number }; // 7 ngày tới: gap = cash+collect−pay
  updatedAt: string | null;          // lần sửa gần nhất; null = chưa nhập
  sentence: string;                  // "Tổng vốn 150 triệu, 40% tự có, lãi ước tính 1.200.000đ/tháng."
};


// ===================== Round 14 — Agent tools, skills and reviewable plans =====================
export type CodeSkillName = "collect_priority" | "supplier_payment_plan" | "end_of_day_close";
export type PromptSkillName = "reconcile_party" | "business_advice" | "ledger_cleanup";
export type AgentPlan = {
  id: string; title: string; skill: CodeSkillName | PromptSkillName | "custom";
  items: (ProposedAction & { checked: boolean; note?: string })[];
  totals?: { allocated: number; shortfall: number; available: number };
  expiresAt: string;
};
export type Round14Card =
  | { type: "plan"; plan: AgentPlan }
  | { type: "entries"; title: string; items: Entry[]; parties: { id: string; name: string }[]; issues?: {entryId:string; reason:string}[] }
  | { type: "aging"; role: PartyRole; buckets: { label: string; amount: number }[] }
  | { type: "ranking"; title: string; role: PartyRole; items: { partyId: string; name: string; amount: number; reason: string }[] }
  | { type: "compare"; title: string; current: number | null; previous: number | null; delta: number | null; from: string; to: string }
  | { type: "forecast"; opening: number; days: { date: string; inflow: number; outflow: number; closing: number }[] };
export const ConfirmPlan = z.strictObject({
  itemIds: z.array(z.uuid()).min(1).max(10).refine((ids) => new Set(ids).size === ids.length, "Mục bị lặp"),
  edits: z.record(z.uuid(), ConfirmAction.strict()).optional(),
});
export type ConfirmPlan = z.infer<typeof ConfirmPlan>;
export type PlanResult = { results: ConfirmResult[]; failed: { itemId: string; error: string }[]; undo: { entryIds: string[] } };


// ===================== Round 15 — OCR + voice latency (progressive image endpoint) =====================
// Brief: docs/briefs/2026-12-02-ocr-voice-latency.md
// POST /api/ai/agent/image — mặc định KHÔNG đổi (1 JSON AgentResponse).
// Header `Accept: application/x-ndjson` -> `Content-Type: application/x-ndjson`, mỗi dòng 1 AgentImageEvent:
//   {"stage":"draft","response":AgentResponse}  bản đọc đầu (sau extraction + checkDoc). Card document có doc.pending
//       (ô còn đang đọc lại, vd "total", "items.0.amount"); mọi ProposedAction có draft:true, KHÔNG được xác nhận
//       (POST /api/ai/agent/actions/:id/confirm trả 409 với action nháp).
//   {"stage":"final","response":AgentResponse}  sau khi kiểm tra lại; cùng dạng, pending: [], action xác nhận được (id mới).
//   {"stage":"error","error":string}            lỗi sau khi đã gửi draft.
//   Fast path (in máy + mọi check đạt, không cần đọc lại): chỉ gửi "final".
// Giọng nói: POST /api/ai/transcribe nhận audio/webm;codecs=opus và audio/mp4 (m4a iOS); không đổi contract.
export type AgentImageEvent =
  | { stage: "draft" | "final"; response: AgentResponse }
  | { stage: "error"; error: string };

// Session history: per shop and authenticated user; no draft OCR or device credentials.
export type HistoryTurn = { id:string; createdAt?:string; conversationId?:string } & (
 {role:"user";text:string;source:"text"|"voice"|"image"} |
 {role:"assistant";response:AgentResponse}
);
export type HistoryActionState={status:"pending"|"done"|"cancelled"|"expired"|"unavailable";result?:ConfirmResult};
export type AgentHistory={turns:HistoryTurn[];actions:Record<string,HistoryActionState>;nextCursor:string|null; reset?:{id:string;createdAt:string}};

export type HistoryScope = { shopId: string; userId: string };
