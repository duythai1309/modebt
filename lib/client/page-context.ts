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
type Rect = { top: number; bottom: number; left: number; right: number };
export function intersectRect(a: Rect, b: Rect): Rect | undefined {
  const rect = {
    top: Math.max(a.top, b.top),
    bottom: Math.min(a.bottom, b.bottom),
    left: Math.max(a.left, b.left),
    right: Math.min(a.right, b.right),
  };
  return rect.bottom > rect.top && rect.right > rect.left ? rect : undefined;
}
function visibleBounds(parent: HTMLElement): Rect | undefined {
  const visual = window.visualViewport;
  let bounds: Rect | undefined = {
    top: visual?.offsetTop ?? 0,
    left: visual?.offsetLeft ?? 0,
    bottom: (visual?.offsetTop ?? 0) + (visual?.height ?? window.innerHeight),
    right: (visual?.offsetLeft ?? 0) + (visual?.width ?? window.innerWidth),
  };
  for (
    let el: HTMLElement | null = parent;
    el && bounds;
    el = el.parentElement
  ) {
    const css = getComputedStyle(el);
    const clipX = /auto|scroll|hidden|clip/.test(css.overflowX);
    const clipY = /auto|scroll|hidden|clip/.test(css.overflowY);
    if (clipX || clipY) {
      const box = el.getBoundingClientRect();
      bounds = intersectRect(bounds, {
        left: clipX ? box.left : bounds.left,
        right: clipX ? box.right : bounds.right,
        top: clipY ? box.top : bounds.top,
        bottom: clipY ? box.bottom : bounds.bottom,
      });
    }
  }
  return bounds;
}
export function extractMain(
  main: HTMLElement | null,
  viewportOnly = false,
  limit = 4000,
): string {
  if (!main) return "";
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  const pieces: string[] = [];
  let length = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (
      !parent ||
      !node.textContent?.trim() ||
      !parent.checkVisibility({
        checkOpacity: true,
        checkVisibilityCSS: true,
      }) ||
      parent.closest(
        '[hidden],[aria-hidden="true"],.sr-only,.moni-widget,input,textarea,select,button,script,style,[contenteditable="true"]',
      )
    )
      continue;
    if (!viewportOnly) {
      pieces.push(node.textContent);
      continue;
    }
    // Dialogs have their own context field; Moni must never describe itself.
    if (parent.closest('dialog,[role="dialog"],[role="alertdialog"]')) continue;
    const bounds = visibleBounds(parent);
    if (!bounds) continue;
    const range = document.createRange();
    // Per-word ranges avoid sending invisible lines of a partly visible paragraph.
    for (const match of node.textContent.matchAll(/\S+/g)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      if (
        Array.from(range.getClientRects()).some((rect) =>
          intersectRect(rect, bounds),
        )
      ) {
        pieces.push(match[0]);
        length += match[0].length + 1;
      }
    }
    if (length >= limit) break;
  }
  return cleanContext(pieces.join(" "), limit);
}
export function focusLabel(element: Element | null): string {
  if (
    !(element instanceof HTMLElement) ||
    !element.matches(
      'input,textarea,select,[contenteditable="true"],[role="textbox"],[role="combobox"]',
    ) ||
    element.closest('.moni-widget,[hidden],[aria-hidden="true"]')
  )
    return "";
  const referenced = element
    .getAttribute("aria-labelledby")
    ?.split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ");
  const labels =
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement
      ? Array.from(element.labels ?? [])
          .map((label) => label.textContent ?? "")
          .join(" ")
      : "";
  // Never read value, selected option, or contenteditable text.
  return cleanContext(
    referenced ||
      element.getAttribute("aria-label") ||
      labels ||
      element.getAttribute("placeholder") ||
      "",
    200,
  );
}
export function windowContext(
  main: HTMLElement | null,
  focus = "",
  partyId?: string,
): NonNullable<PageContext["window"]> {
  const dialogs = Array.from(
    document.querySelectorAll<HTMLElement>(
      'dialog[open],[role="dialog"],[role="alertdialog"]',
    ),
  ).filter(
    (el) =>
      !el.closest(".moni-widget") &&
      el.checkVisibility() &&
      !el.parentElement?.closest(
        'dialog[open],[role="dialog"],[role="alertdialog"]',
      ),
  );
  const roots = partyId
    ? Array.from(
        main?.querySelectorAll<HTMLElement>("[data-assistant-party-id]") ?? [],
      ).filter(
        (el) =>
          el.dataset.assistantPartyId === partyId &&
          !el.parentElement?.closest("[data-assistant-party-id]"),
      )
    : main
      ? [main]
      : [];
  return {
    viewport: cleanContext(
      roots.map((el) => extractMain(el, true, 2000)).join(" "),
      2000,
    ),
    dialog: cleanContext(
      dialogs.map((el) => extractMain(el, false, 1500)).join(" "),
      1500,
    ),
    focus: cleanContext(focus, 200),
  };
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
    ...(context.window
      ? {
          window: {
            viewport:
              context.window.viewport === undefined
                ? undefined
                : cleanContext(context.window.viewport, 2000),
            dialog:
              context.window.dialog === undefined
                ? undefined
                : cleanContext(context.window.dialog, 1500),
            focus:
              context.window.focus === undefined
                ? undefined
                : cleanContext(context.window.focus, 200),
          },
        }
      : {}),
    ...(context.selection
      ? { selection: cleanContext(context.selection, 500) }
      : {}),
  };
}
