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
  bankBin: string | null; // NAPAS BIN, 6 digits, e.g. "970422" (MB)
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
  source: "manual" | "voice";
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
  totalOutstanding: number; // phải thu (customers)
  aging: Aging;
  collectFirst: CustomerSummary[];
  totalPayable: number; // phải trả (suppliers)
  dueWithin7Days: number;
  payableSchedule: PayableDue[]; // all unpaid due items, soonest first
};
