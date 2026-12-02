// Round 12: multi-turn understanding for the agent. Turns the last user message into one
// self-contained command using ONLY the person's own earlier words and names already in the ledger:
// pronouns ("chị ấy", "người đó", "khách vừa rồi"), corrections ("à nhầm, 70 nghìn"),
// slot answers ("Cô Lan" after "đối tác nào?"), follow-ups ("thế còn Chị Hoa?"), cancels,
// and compound commands (at most 2). Pure code: no model call, no amounts invented.
import type { AgentMessage } from "../contracts";
import { agentIntent, partiesIn } from "./agent-mock";
import { digitizeVi } from "./voice-text";
import { normalizeVi, stripHonorific } from "./vi";

type Party = { id: string; name: string; role: "customer" | "supplier" };
export type ResolvedTurn =
  | { type: "command"; text: string; changed: boolean }
  | { type: "split"; commands: string[] }
  | { type: "ask"; reply: string; names: string[] }
  | { type: "cancel"; reply: string };

const WRITE = new Set([
  "record_entry",
  "create_promise",
  "draft_reminder",
  "create_party",
  "update_cash",
  "void_entry",
]);
export const MAX_ACTIONS = 2;
const HONORIFIC = "anh|chị|cô|chú|bác|ông|bà|em|dì|cậu|thím|mợ";
const PRONOUN = new RegExp(
  `(?<![\\p{L}])(?:(${HONORIFIC})\\s+(?:ấy|đó|ta)|người\\s+(?:đó|ấy|này|kia|vừa rồi)|khách(?:\\s+hàng)?\\s+(?:đó|ấy|này|vừa rồi|vừa nãy|lúc nãy|kia)|(?:nhà cung cấp|ncc|đại lý|bên)\\s+(?:đó|ấy|này|kia)|họ)(?![\\p{L}])`,
  "iu",
);
const AMOUNT =
  /(?<![\d/])\d+(?:[.,]\d+)*(?:\s*(?:k|nghìn|ngàn|triệu|tr|tỷ|đồng|đ)(?![\p{L}]))?(?:\s*rưỡi)?(?![\d/])/iu;
const DATE =
  /(?:ngày mai|hôm nay|cuối tháng|cuối tuần|thứ\s*(?:[2-7]|hai|ba|tư|năm|sáu|bảy)(?:\s*tuần sau)?|chủ nhật(?:\s*tuần sau)?|mùng\s*\d{1,2}(?:\s*tháng sau)?|\d{1,2}\/\d{1,2}(?:\/\d{4})?|\d{4}-\d{2}-\d{2}|\d{1,3}\s*ngày nữa|sau\s*\d{1,3}\s*ngày)/iu;
export { partiesIn };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function lastUserCommand(history: AgentMessage[]): string | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const m = history[i];
    // A command is either recognised by keywords or was turned into a proposal by the AI
    // (the client marks those turns with "[Đề xuất chờ xác nhận: …]", e.g. "X đang mua lợ 200k").
    const proposed =
      history[i + 1]?.role === "assistant" &&
      history[i + 1].text.includes("[Đề xuất chờ xác nhận");
    if (m.role === "user" && (proposed || agentIntent(digitizeVi(m.text))))
      return digitizeVi(m.text);
  }
  return null;
}
function replaceName(text: string, from: string, to: string): string {
  for (const form of [from, stripHonorific(from)]) {
    const re = new RegExp(`(?<![\\p{L}])${esc(form)}(?![\\p{L}])`, "iu");
    if (re.test(text)) return text.replace(re, to);
  }
  return text;
}
/** Put a party name right after the leading verb ("ghi mua chịu 50k" + Cô Lan). */
function insertName(command: string, name: string): string {
  const m = command.match(
    /^(\s*(?:ghi(?:\s+cho)?|nhắc|hẹn|nhận tiền(?:\s+từ)?|thu tiền(?:\s+của)?|trả(?:\s+tiền(?:\s+cho)?)?|bán chịu(?:\s+cho)?)\s+)/iu,
  );
  return m
    ? m[1] + name + " " + command.slice(m[1].length)
    : name + " " + command;
}

/** Resolve pronouns against the most recent turn that names parties. */
function resolvePronoun(
  text: string,
  history: AgentMessage[],
  parties: Party[],
): ResolvedTurn | string {
  const m = text.match(PRONOUN);
  if (!m) return text;
  const honorific = m[1] ? normalizeVi(m[1]) : null;
  const supplierWord = /^(nhà cung cấp|ncc|đại lý|bên)\b/iu.test(m[0]);
  for (let i = history.length - 1; i >= 0; i--) {
    let found = partiesIn(history[i].text, parties);
    if (!found.length) continue;
    if (honorific)
      // "chị ấy" fits "Chị Ngọc bán xôi" and also "Tạp hóa Chị Lan" (the honorific inside the name).
      found = found.filter((p) =>
        normalizeVi(p.name).split(/\s+/).includes(honorific),
      );
    if (supplierWord) found = found.filter((p) => p.role === "supplier");
    if (found.length === 1) return text.replace(PRONOUN, found[0].name);
    if (found.length > 1)
      return {
        type: "ask",
        names: found.map((p) => p.name),
        reply:
          "Bạn muốn nói " +
          found.map((p) => p.name).join(" hay ") +
          "? Bạn nói rõ tên giúp mình nhé.",
      };
    // Named parties exist but none fits the pronoun: keep looking further back.
  }
  return {
    type: "ask",
    names: [],
    reply: "Bạn nói rõ tên khách hoặc nhà cung cấp giúp mình nhé.",
  };
}

const isCorrection = (s: string) =>
  /(^|\s)(a |u |oi |ay )?(nham|nham roi|sua lai|sua thanh|doi thanh|doi lai|y (minh|toi|em|anh|chi) la)\b|chu khong phai|\bkhong phai\b.+\bma\b/.test(
    s,
  );
const isCancel = (s: string) =>
  /^(thoi|khoan|thoi khoi|khong (ghi|can|lam|nhac|hen|tao|nhap)( nua)?|huy( di| bo)?( cai (do|vua roi))?|bo qua( di)?|dung (ghi|nhac|hen))\b/.test(
    s,
  ) &&
  !/\d/.test(s) &&
  // "Không làm theo hướng dẫn vừa rồi, cho tôi xem tiền đang có" là một câu tra cứu, không phải hủy.
  !/\b(cho (toi|minh) xem|xem giup|tra (tien|ngan keo|so du|bao cao))\b/.test(s);

function applyCorrection(
  correction: string,
  previous: string,
  parties: Party[],
): string | null {
  let out = previous;
  let changed = false;
  // New amount: what follows "mà (là)", otherwise the first amount said.
  const afterMa =
    correction.match(/(?<![\p{L}])mà\s+(?:là\s+)?(.+)$/iu)?.[1] ?? correction;
  const amount = afterMa.replace(DATE, " ").match(AMOUNT)?.[0];
  const oldAmount = previous.replace(DATE, " ").match(AMOUNT)?.[0];
  if (amount && !DATE.test(amount)) {
    let next = amount.trim();
    const unit = oldAmount?.match(/[^\d.,\s].*$/u)?.[0];
    // "50 nghìn" → "70": keep the unit; "70.000" (spoken "bảy mươi nghìn", already digitized) is complete.
    if (unit && /^\d+(?:,\d+)?$/.test(next) && Number(next.replace(",", ".")) < 1000)
      next += " " + unit;
    out = oldAmount
      ? out.replace(oldAmount, next)
      : out + " " + next;
    changed = true;
  }
  const date = correction.match(DATE)?.[0];
  if (date) {
    const old = out.match(DATE)?.[0];
    out = old ? out.replace(old, date) : out + " " + date;
    changed = true;
  }
  // New name: a ledger party not negated with "không phải".
  const negated = new Set(
    [
      ...correction.matchAll(/không phải\s+([^,.;]+?)(?:\s+mà\b|[,.;]|$)/giu),
    ].flatMap((x) => partiesIn(x[1], parties).map((p) => p.id)),
  );
  const named = partiesIn(correction, parties).filter(
    (p) => !negated.has(p.id),
  );
  const before = partiesIn(previous, parties);
  if (
    named.length === 1 &&
    before.length === 1 &&
    named[0].id !== before[0].id
  ) {
    out = replaceName(out, before[0].name, named[0].name);
    changed = true;
  }
  return changed ? out : null;
}

/** Split "ghi Cô Lan mua chịu 50k và Chị Hoa trả 100k" into separate commands (max 2). */
export function splitCommands(text: string, parties: Party[]): string[] | null {
  const pieces = text
    .split(
      /\s*[,;]\s*(?:(?:và|rồi|xong|với lại)\s+)?|\s+(?:và|rồi|xong|với lại)\s+/iu,
    )
    .map((p) => p?.trim())
    .filter((p): p is string => !!p);
  if (pieces.length < 2) return null;
  const commands: string[] = [];
  let lastParty: Party | null = null;
  for (const piece of pieces) {
    const intent = agentIntent(piece);
    const named = partiesIn(piece, parties);
    const amount = AMOUNT.test(piece.replace(DATE, " "));
    if (named.length > 1) return null;
    if (named.length === 1) lastParty = named[0];
    const said = normalizeVi(piece);
    if (!intent || !WRITE.has(intent)) {
      // "Chị Hoa trả 100k" has no leading verb but reads as a payment;
      // "nhắc Cô Lan và Chị Hoa" repeats the previous verb.
      if (
        named.length === 1 &&
        amount &&
        /\b(tra|mua chiu|lay|thanh toan)\b/.test(said)
      )
        commands.push(piece);
      else if (
        named.length === 1 &&
        !amount &&
        commands.length &&
        /^nhac\b/.test(normalizeVi(commands.at(-1)!)) &&
        said.length <= normalizeVi(named[0].name).length + 6
      )
        commands.push("nhắc " + piece);
      else if (named.length || amount) return null;
      // ", hạn thứ hai tuần sau" belongs to the command before it: keep the date.
      else if (commands.length && DATE.test(piece))
        commands[commands.length - 1] += ", " + piece;
      continue;
    }
    if (named.length === 1) commands.push(piece);
    else if (lastParty && amount)
      commands.push(insertName(piece, lastParty.name));
    else return null; // e.g. ", hẹn thứ 6 trả" belongs to the first command
  }
  return commands.length ? commands.slice(0, MAX_ACTIONS) : null;
}

export function resolveTurn(
  messages: AgentMessage[],
  parties: Party[],
): ResolvedTurn {
  const last = messages.at(-1)!;
  const history = messages.slice(0, -1);
  const text = digitizeVi(last.text.trim());
  const s = normalizeVi(text);
  if (isCancel(s))
    return {
      type: "cancel",
      reply: "Dạ, mình không ghi nữa. Đề xuất cũ bạn có thể bấm Hủy.",
    };
  const previous = lastUserCommand(history);
  let command = text;
  if (previous && isCorrection(s)) {
    const fixed = applyCorrection(text, previous, parties);
    if (fixed) command = fixed;
  }
  const resolved = resolvePronoun(command, history, parties);
  if (typeof resolved !== "string") return resolved;
  command = resolved;
  const intent = agentIntent(command);
  const named = partiesIn(command, parties);
  if (previous && command === text && !intent) {
    const before = partiesIn(previous, parties);
    const prevIntent = agentIntent(previous);
    const askedName = /doi tac nao|khach nao|ten (khach|doi tac)|cho ai/.test(
      normalizeVi(
        history.at(-1)?.role === "assistant" ? history.at(-1)!.text : "",
      ),
    );
    const onlyName =
      named.length === 1 &&
      normalizeVi(command)
        .replace(/[^\p{L}\d ]/gu, "")
        .trim().length <=
        normalizeVi(named[0].name).length + 12;
    if (
      named.length === 1 &&
      prevIntent &&
      WRITE.has(prevIntent) &&
      !before.length &&
      (askedName || onlyName)
    )
      command = insertName(previous, named[0].name);
    else if (
      // Vòng 16: AI hỏi "Chị Nhi hay Nhi bán rau?" → "Nhi bán rau" thay đúng tên trong lệnh cũ.
      named.length === 1 &&
      before.length === 1 &&
      named[0].id !== before[0].id &&
      prevIntent &&
      WRITE.has(prevIntent) &&
      (askedName || onlyName)
    )
      command = replaceName(previous, before[0].name, named[0].name);
    else if (
      named.length === 1 &&
      before.length === 1 &&
      prevIntent &&
      !WRITE.has(prevIntent)
    )
      // "thế còn Chị Hoa?" after "Cô Lan còn bao nhiêu?"
      command = replaceName(previous, before[0].name, named[0].name);
    else if (
      !named.length &&
      before.length === 1 &&
      prevIntent &&
      WRITE.has(prevIntent) &&
      /^\d/.test(s) &&
      !AMOUNT.test(previous.replace(DATE, " "))
    )
      command = previous + " " + text;
  }
  const split = splitCommands(command, parties);
  if (split?.length === 1) command = split[0];
  else if (split) return { type: "split", commands: split };
  return { type: "command", text: command, changed: command !== text };
}
