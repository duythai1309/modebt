import { z } from "zod";
import { ImportRequest } from "@/lib/contracts";
import type {
  AgentResponse,
  ProposedAction,
  ScanResponse,
} from "@/lib/contracts";
import { agentDate, agentReply } from "@/lib/core/agent-mock";
import { calendarToday } from "@/lib/core/calendar";
import { formatVnd } from "@/lib/core/format";
import { matchCustomer, normalizeVi } from "@/lib/core/vi";
import type { ShopContext } from "../store";
import { loadDashboard } from "../dashboard";
import { saveActions } from "./agent-actions";
import { scanVision } from "./vision";
export function imageProposal(
  scan: ScanResponse,
  text: string,
  parties: { id: string; name: string; role: string; balance: number }[],
  now: Date,
  viewer = false,
): AgentResponse {
  const response = agentReply("Bạn kiểm tra nội dung đọc từ ảnh nhé.");
  response.usedAi = scan.usedAi;
  if (scan.kind === "book") {
    response.cards = [{ type: "book_lines", lines: scan.lines }];
    response.reply = "Đã đọc trang sổ. Bạn kiểm tra từng dòng trước khi nhập.";
    // Vòng 16: tên trùng trong sổ không chặn cả trang. Dòng rõ ràng → một đề xuất nhập;
    // dòng trùng tên → đề xuất ghi riêng có ô chọn đúng người (tối đa 3 đề xuất mỗi lượt).
    const same = (line: (typeof scan.lines)[number]) =>
      parties.filter(
        (p) =>
          p.role === line.role &&
          normalizeVi(p.name) === normalizeVi(line.partyName),
      );
    const clear = scan.lines.filter((l) => same(l).length <= 1);
    const dupAll = scan.lines.filter((l) => same(l).length > 1);
    const dup = dupAll.filter(
      (l): l is typeof l & { amount: number } => !!l.amount,
    );
    if (viewer) return response;
    if (clear.length) {
      const parsed = ImportRequest.safeParse({
        lines: clear.map((l) => ({
          ...l,
          partyId: null,
          ...(l.date && z.iso.date().safeParse(l.date).success
            ? {
                occurredAt: new Date(l.date + "T12:00:00+07:00").toISOString(),
              }
            : {}),
        })),
      });
      if (parsed.success)
        response.actions.push({
          id: "draft",
          kind: "import",
          title: "Nhập " + parsed.data.lines.length + " dòng từ sổ",
          import: parsed.data,
          lines: parsed.data.lines.map((l) => ({
            label: l.partyName,
            value: formatVnd(l.amount),
          })),
          warnings: scan.warnings,
          candidates: [],
          expiresAt: new Date(+now + 900000).toISOString(),
        });
    }
    const room = Math.max(0, 3 - response.actions.length);
    for (const [k, l] of dup.slice(0, room).entries())
      response.actions.push({
        id: "draft-" + k,
        kind: "entry",
        title: "Ghi " + l.partyName + " " + formatVnd(l.amount),
        entry: {
          partyId: null,
          partyName: l.partyName,
          role: l.role,
          kind: l.kind,
          amount: l.amount,
          note: l.note ?? null,
          dueDate: null,
        },
        lines: [
          { label: "Đối tác", value: l.partyName },
          { label: "Số tiền", value: formatVnd(l.amount) },
        ],
        warnings: [
          "Sổ có nhiều người tên " + l.partyName + ". Hãy chọn đúng người.",
        ],
        candidates: same(l).map((p) => ({
          partyId: p.id,
          name: p.name,
          role: p.role as "customer" | "supplier",
          balance: p.balance,
        })),
        expiresAt: new Date(+now + 900000).toISOString(),
      });
    const left = [...dup.slice(room), ...dupAll.filter((l) => !l.amount)];
    if (dupAll.length)
      response.reply =
        "Trang sổ có tên trùng với nhiều người trong sổ. Bạn chọn đúng người ở thẻ bên dưới rồi xác nhận nhé." +
        (left.length
          ? " Dòng " +
            left.map((l) => l.partyName).join(", ") +
            " chưa nhập, bạn gửi riêng sau nhé."
          : "");
    return response;
  }
  if (!scan.doc) return { ...response, reply: scan.warnings.join(" ") };
  const doc = scan.doc;
  response.cards = [{ type: "document", doc }];
  const words = normalizeVi(text);
  const role =
    doc.ledgerRole ??
    (/\b(nhap|nha cung cap|ben mua)\b/.test(words)
      ? "supplier"
      : /\b(ban|khach hang|ben ban)\b/.test(words)
        ? "customer"
        : null);
  if (viewer)
    return {
      ...response,
      reply: "Bạn đang có quyền xem. Vui lòng nhờ chủ cửa hàng ghi chứng từ.",
    };
  if (!role) {
    // Vòng 16: hỏi chiều bằng nút bấm; mỗi nút là một lệnh đầy đủ để AI Agent ghi ngay.
    const reply = "Cửa hàng là bên mua hay bên bán trên chứng từ này?";
    const total = doc.total.value;
    const options: string[] = [];
    if (total && Number.isSafeInteger(total)) {
      if (doc.seller.name.value)
        options.push(
          `Nhập hàng chịu của ${doc.seller.name.value} ${formatVnd(total)}`,
        );
      if (doc.buyer.name.value)
        options.push(
          `Ghi ${doc.buyer.name.value} mua chịu ${formatVnd(total)}`,
        );
    }
    if (options.length === 1) options.push("Ghi sổ khác: để mình nói lại");
    if (options.length >= 2)
      response.cards.push({ type: "choices", question: reply, options });
    return { ...response, reply };
  }
  const p = role === "supplier" ? doc.seller : doc.buyer,
    amount = doc.total.value;
  if (!p.name.value || !amount || !Number.isSafeInteger(amount))
    return {
      ...response,
      reply: "Chưa rõ tên đối tác hoặc tổng tiền. Bạn gửi ảnh rõ hơn nhé.",
    };
  const matches = matchCustomer(
    p.name.value,
    parties.filter((p) => p.role === role),
  );
  const exact = matches.filter(
    (c) => normalizeVi(c.name) === normalizeVi(p.name.value!),
  );
  const chosen = exact.length === 1 ? exact[0] : null;
  const dueDate = agentDate(text, calendarToday(now));
  const metadata = [
    p.taxCode.value && "MST " + p.taxCode.value,
    p.address.value,
    p.phone.value,
  ]
    .filter(Boolean)
    .join("; ")
    .slice(0, 200);
  const action: ProposedAction = {
    id: "draft",
    kind: "entry",
    title:
      (role === "supplier" ? "Nhập hàng từ " : "Ghi bán chịu cho ") +
      p.name.value +
      " " +
      formatVnd(amount),
    entry: {
      partyId: chosen?.id ?? null,
      partyName: p.name.value,
      role,
      kind: role === "supplier" ? "purchase" : "credit",
      amount,
      note: metadata || null,
      dueDate,
    },
    lines: [
      { label: "Đối tác", value: p.name.value },
      { label: "Tổng tiền", value: formatVnd(amount) },
      ...(dueDate ? [{ label: "Hẹn thanh toán", value: dueDate }] : []),
    ],
    candidates: chosen
      ? []
      : matches.map((c) => ({
          partyId: c.id,
          name: c.name,
          role,
          balance: c.balance,
        })),
    warnings: [
      ...new Set([
        ...scan.warnings,
        ...doc.checks.filter((c) => !c.ok).map((c) => c.detail),
      ]),
    ],
    expiresAt: new Date(+now + 900000).toISOString(),
  };
  if (!chosen)
    action.party = {
      role,
      name: p.name.value,
      phone:
        p.phone.value && /^0\d{9}$/.test(p.phone.value) ? p.phone.value : null,
    };
  if (!chosen) action.warnings.push("Chọn đối tác phù hợp hoặc tạo mới.");
  response.actions = [action];
  return response;
}
/** Draft actions are shown but never stored, so they cannot be confirmed (ids are not UUIDs). */
export function markDraft(response: AgentResponse): AgentResponse {
  return {
    ...response,
    actions: response.actions.map((a, i) => ({
      ...a,
      id: "draft-" + i,
      draft: true,
    })),
  };
}
export async function agentImage(
  image: File,
  text: string,
  ctx: ShopContext,
  onDraft?: (response: AgentResponse) => void,
  scan: typeof scanVision = scanVision,
) {
  const ledger = await loadDashboard(ctx);
  const parties = ledger.customers.map((p) => ({
    id: p.id,
    name: p.name,
    role: p.role,
    balance: p.balance,
  }));
  const result = await scan(image, ctx.shop, parties, undefined, {
    onDraft: onDraft
      ? (draft) =>
          onDraft(
            markDraft(
              imageProposal(
                draft,
                text,
                parties,
                new Date(),
                ctx.role === "viewer",
              ),
            ),
          )
      : undefined,
  });
  const response = imageProposal(
    result,
    text,
    parties,
    new Date(),
    ctx.role === "viewer",
  );
  return {
    ...response,
    actions: await saveActions(ctx, response.actions, "text"),
    modelCalls: result.modelCalls,
  };
}
