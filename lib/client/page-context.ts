import type { PageContext, PageKind } from "@/lib/contracts";

export function maskPhones(text: string): string {
  // Vietnamese local/international numbers, including spaces, dots and dashes.
  return text.replace(
    /(?<![\w\d])(?:\+?84[ .()-]*|0)[235789](?:[ .()-]*\d){8,9}(?!\d)/g,
    (phone) => "•••••••" + phone.replace(/\D/g, "").slice(-3),
  );
}
export function cleanContext(text: string, limit = 4000): string {
  return maskPhones(
    text
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  ).slice(0, limit);
}
export type TextSegment = {
  text: string;
  hidden?: boolean;
  interactive?: boolean;
};
export function summarizeVisibleText(segments: TextSegment[]): string {
  return cleanContext(
    segments
      .filter((s) => !s.hidden && !s.interactive)
      .map((s) => s.text)
      .join(" "),
  );
}
export function extractMain(main: HTMLElement | null): string {
  if (!main) return "";
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  const segments: TextSegment[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (!parent || !node.textContent?.trim()) continue;
    segments.push({
      text: node.textContent,
      hidden:
        !parent.checkVisibility({
          checkOpacity: true,
          checkVisibilityCSS: true,
        }) || !!parent.closest('[hidden],[aria-hidden="true"],.sr-only'),
      interactive: !!parent.closest(
        'input,textarea,select,button,script,style,[contenteditable="true"]',
      ),
    });
  }
  return summarizeVisibleText(segments);
}
const routes: Record<string, [PageKind, string]> = {
  so: ["overview", "Tổng quan"],
  customers: ["customers", "Khách hàng"],
  suppliers: ["suppliers", "Nhà cung cấp"],
  cashflow: ["cashflow", "Dòng tiền"],
  reports: ["reports", "Báo cáo"],
  import: ["import", "Nhập sổ"],
  settings: ["settings", "Cài đặt"],
  ask: ["ask", "Hỏi AI"],
};
export function assistantVisible(path: string): boolean {
  return /^\/(so|customers|suppliers|cashflow|reports|import|settings|ask)(\/|$)/.test(
    path,
  );
}
export function routeContext(
  path: string,
): Pick<PageContext, "path" | "kind" | "title" | "partyId"> {
  const [base, id, tail] = path.split("/").slice(1);
  const [kind, title] = routes[base] ?? ["other", "Trang hiện tại"];
  const partyId =
    /^(customers|suppliers)$/.test(base) &&
    /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id ?? "")
      ? id
      : undefined;
  return {
    path: path.slice(0, 200),
    kind: partyId
      ? tail === "remind"
        ? "remind"
        : base === "customers"
          ? "customer"
          : "supplier"
      : kind,
    title,
    ...(partyId ? { partyId } : {}),
  };
}
export function sanitizeContext(context: PageContext): PageContext {
  return {
    ...context,
    title: cleanContext(context.title, 120),
    summary: cleanContext(context.summary),
    view:
      context.view &&
      Object.fromEntries(
        Object.entries(context.view)
          .slice(0, 15)
          .map(([k, v]) => [cleanContext(k, 80), cleanContext(v, 80)]),
      ),
    ...(context.selection
      ? { selection: cleanContext(context.selection, 500) }
      : {}),
  };
}
