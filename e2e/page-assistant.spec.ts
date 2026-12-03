import { test, expect, type Page } from "@playwright/test";
import type {
  AgentRequest,
  AgentResponse,
  ProposedAction,
} from "../lib/contracts";
import { mkdir } from "node:fs/promises";
const id = "00000000-0000-4000-8000-000000000001";
const answer: AgentResponse = {
  reply: "Mình đã xem sổ. Anh/chị kiểm tra số liệu giúp mình nhé.",
  actions: [],
  suggestions: ["Xem khoản cần thu hôm nay"],
  cards: [],
  toolsUsed: [],
  usedAi: false,
};
async function navigate(page: Page, path: string) {
  await page.evaluate(
    (path) =>
      (
        window as unknown as { next: { router: { push(p: string): void } } }
      ).next.router.push(path),
    path,
  );
  await expect(page).toHaveURL((url) => url.pathname === path);
}
async function ask(page: Page, text = "Số này nghĩa là gì?") {
  await page
    .getByLabel("Câu hỏi của anh/chị", { exact: true })
    .last()
    .fill(text);
  await page
    .locator(".moni-composer")
    .getByRole("button", { name: "Gửi", exact: true })
    .click();
}
test.beforeEach(async ({ page }) => {
  await mkdir("docs/screens", { recursive: true });
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none!important}";
      document.head.append(style);
    });
  });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (
      !["localhost", "127.0.0.1"].includes(url.hostname) &&
      !["data:", "blob:"].includes(url.protocol)
    )
      return route.abort();
    if (url.pathname.startsWith("/api/ai/"))
      return route.fulfill({
        status: 501,
        json: { error: "Only explicitly mocked AI calls are allowed" },
      });
    return route.continue();
  });
  await page.goto("/so");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(page.getByTestId("total-receivable")).toBeVisible();
});

test("available across pages, retired URLs keep redirects, excluded on public/login/join/ai", async ({
  page,
}) => {
  for (const path of [
    "/so",
    "/customers",
    `/customers/${id}`,
    "/suppliers",
    "/settings",
    "/ask",
  ]) {
    await navigate(page, path);
    await expect(
      page.getByRole("button", { name: "Mở Trợ lý Modebt AI" }),
    ).toBeVisible();
  }
  for (const path of [
    "/cashflow",
    "/reports",
    "/import",
    `/customers/${id}/remind`,
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL((url) =>
      ["/so", "/customers"].includes(url.pathname),
    );
    await expect(
      page.getByRole("button", { name: "Mở Trợ lý Modebt AI" }),
    ).toBeVisible();
  }
  for (const path of ["/s/not-a-share", "/login", "/join", "/ai"]) {
    await page.goto(path);
    await expect(page.getByTestId("page-assistant")).toHaveCount(0);
  }
});

test("current page context, filters and privacy; session survives navigation/reload; context can be disabled", async ({
  page,
}) => {
  const requests: AgentRequest[] = [];
  await page.route("**/api/ai/agent", async (route) => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ json: answer });
  });
  await navigate(page, `/customers/${id}`);
  await expect(
    page.getByTestId("party-detail").filter({ visible: true }),
  ).toBeVisible();
  const before = await page.locator("main.app-main").boundingBox();
  await page.getByRole("button", { name: "Mở Trợ lý Modebt AI" }).click();
  await expect(
    page.getByRole("dialog", { name: "Trợ lý Modebt AI" }),
  ).toBeVisible();
  expect(await page.locator("main.app-main").boundingBox()).toEqual(before);
  await ask(page, "Khách này còn bao nhiêu?");
  await expect(page.locator(".moni-assistant")).toContainText(answer.reply);
  expect(requests[0].pageContext).toMatchObject({
    path: `/customers/${id}`,
    kind: "customer",
    partyId: id,
  });
  expect(requests[0].pageContext?.summary).toContain("balance");
  expect(JSON.stringify(requests[0].pageContext)).not.toContain("0901234567");
  await page.getByRole("button", { name: "Đóng Trợ lý AI" }).click();
  await navigate(page, "/suppliers");
  await expect(
    page.getByTestId("party-detail").filter({ visible: true }),
  ).toBeVisible();
  const href = await page
    .locator('a.pb-name[href^="/suppliers/"]:visible')
    .first()
    .getAttribute("href");
  await page.locator('a.pb-name[href^="/suppliers/"]:visible').first().click();
  await expect(page).toHaveURL((url) => url.pathname === href);
  await page.getByRole("button", { name: "Mở Trợ lý Modebt AI" }).click();
  await expect(page.locator(".moni-messages")).toContainText(
    "Khách này còn bao nhiêu?",
  );
  await ask(page, "Nhà cung cấp này thì sao?");
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1].pageContext).toMatchObject({
    kind: "supplier",
    partyId: href?.split("/")[2],
  });
  expect(requests[1].messages).toHaveLength(3);
  await expect(page.locator(".moni-assistant")).toHaveCount(2);
  await page.getByRole("button", { name: /^Đang xem:/ }).click();
  await ask(page, "Chào Modebt");
  await expect.poll(() => requests.length).toBe(3);
  expect(requests[2].pageContext).toBeUndefined();
  await expect(page.locator(".moni-assistant")).toHaveCount(3);
  await page.reload();
  await page.getByRole("button", { name: "Mở Trợ lý Modebt AI" }).click();
  await expect(page.locator(".moni-messages")).toContainText("Chào Modebt");
  await page.getByRole("button", { name: "Trò chuyện mới" }).click();
  await expect(page.locator(".moni-turn")).toHaveCount(0);
});

test("selection, keyboard focus trap, thinking, suggestions and screenshots", async ({
  page,
}, info) => {
  let submitted: AgentRequest | undefined;
  await page.route("**/api/ai/agent", async (route) => {
    submitted = route.request().postDataJSON();
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.fulfill({ json: answer });
  });
  await page
    .locator("main h1")
    .first()
    .evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
    });
  await page.getByRole("button", { name: "Hỏi Modebt về đoạn này" }).click();
  await page
    .locator(".moni-composer")
    .getByRole("button", { name: "Gửi", exact: true })
    .click();
  await expect(page.getByText("Modebt đang xem sổ giúp anh/chị…")).toBeVisible();
  await expect(page.locator(".moni-assistant")).toContainText(answer.reply);
  expect(submitted?.pageContext?.selection).toBeTruthy();
  await page.getByRole("button", { name: answer.suggestions[0] }).click();
  await expect(page.locator(".moni-assistant")).toHaveCount(2);
  for (let i = 0; i < 18; i++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(
        () => !!document.activeElement?.closest(".moni-panel"),
      ),
    ).toBe(true);
  }
  const panel = await page.locator(".moni-panel").boundingBox();
  const viewport = page.viewportSize()!;
  expect(panel!.x).toBeGreaterThanOrEqual(0);
  expect(panel!.x + panel!.width).toBeLessThanOrEqual(viewport.width);
  expect(panel!.height).toBeLessThanOrEqual(viewport.height);
  await mkdir("docs/screens", { recursive: true });
  await page.screenshot({
    path: `docs/screens/page-assistant-${info.project.name.includes("Mobile") ? "mobile" : "desktop"}-chat.png`,
  });
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Mở Trợ lý Modebt AI" }),
  ).toBeFocused();
  await page.keyboard.press("Control+k");
  await expect(page.locator(".moni-panel")).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.locator(".moni-panel")).not.toBeVisible();
  await page.screenshot({
    path: `docs/screens/page-assistant-${info.project.name.includes("Mobile") ? "mobile" : "desktop"}-closed.png`,
  });
});

test("explicit confirmation refreshes ledger; cancellation and complex proposals never confirm implicitly", async ({
  page,
}, info) => {
  const proposal: ProposedAction = {
    id: "mock-proposal",
    kind: "entry",
    title: "Ghi khách trả 50.000đ",
    lines: [{ label: "Số tiền", value: "50.000đ" }],
    entry: {
      partyId: id,
      partyName: "Khách mẫu",
      role: "customer",
      kind: "payment",
      amount: 50000,
      note: null,
      dueDate: null,
    },
    candidates: [],
    warnings: [],
    expiresAt: "2099-01-01T00:00:00Z",
  };
  let confirms = 0;
  let cancels = 0;
  let next = proposal;
  await page.evaluate(() => {
    (window as unknown as { ledgerEvents: number }).ledgerEvents = 0;
    window.addEventListener("ledger-updated", () => {
      (window as unknown as { ledgerEvents: number }).ledgerEvents++;
    });
  });
  await page.route("**/api/ai/agent", (route) =>
    route.fulfill({ json: { ...answer, actions: [next] } }),
  );
  await page.route("**/api/ai/agent/actions/*/confirm", (route) => {
    confirms++;
    return route.fulfill({
      json: {
        actionId: proposal.id,
        kind: "entry",
        summary: "Đã ghi khách trả 50.000đ.",
      },
    });
  });
  await page.route("**/api/ai/agent/actions/*/cancel", (route) => {
    cancels++;
    return route.fulfill({ json: { ok: true } });
  });
  await page.getByRole("button", { name: "Mở Trợ lý Modebt AI" }).click();
  await ask(page, "Ghi khách trả 50k");
  await expect(
    page.getByRole("button", { name: "Xác nhận", exact: true }),
  ).toBeVisible();
  expect(confirms).toBe(0);
  await page.screenshot({
    path: `docs/screens/page-assistant-${info.project.name.includes("Mobile") ? "mobile" : "desktop"}-proposal.png`,
  });
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(
    page.getByText("Đã ghi khách trả 50.000đ.", { exact: true }),
  ).toBeVisible();
  expect(confirms).toBe(1);
  expect(
    await page.evaluate(
      () => (window as unknown as { ledgerEvents: number }).ledgerEvents,
    ),
  ).toBe(1);
  next = { ...proposal, id: "cancel-me" };
  await ask(page, "Đề xuất khác");
  await page.getByRole("button", { name: "Huỷ", exact: true }).click();
  await expect(
    page.getByText("Đã huỷ đề xuất. Chưa ghi vào sổ."),
  ).toBeVisible();
  expect(cancels).toBe(1);
  expect(confirms).toBe(1);
  next = {
    ...proposal,
    id: "complex",
    candidates: [
      { partyId: id, name: "Khách mẫu", role: "customer", balance: 50000 },
    ],
  };
  await ask(page, "Ghi trả 50k");
  await expect(
    page.getByRole("link", { name: "Mở trong Trợ lý AI để chọn hoặc sửa" }),
  ).toHaveAttribute("href", "/ai");
  await expect(
    page.getByRole("button", { name: "Xác nhận", exact: true }),
  ).toHaveCount(0);
});

test("failed requests recover, new chat discards late responses", async ({
  page,
}) => {
  await page.route("**/api/ai/agent", (route) =>
    route.fulfill({ status: 503, json: { error: "Mất kết nối thử nghiệm" } }),
  );
  await page.getByRole("button", { name: "Mở Trợ lý Modebt AI" }).click();
  await ask(page, "Cần thu gì?");
  await expect(page.locator(".moni-panel").getByRole("alert")).toContainText(
    "Mất kết nối thử nghiệm",
  );
  await page.getByRole("button", { name: "Sửa câu hỏi và gửi lại" }).click();
  await expect(page.locator("#moni-question")).toHaveValue("Cần thu gì?");
  await page.route("**/api/ai/agent", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await route.fulfill({ json: answer }).catch(() => {});
  });
  await ask(page, "Thử lại");
  await expect(page.getByText("Modebt đang xem sổ giúp anh/chị…")).toBeVisible();
  await page.getByRole("button", { name: "Trò chuyện mới" }).click();
  await expect(page.locator(".moni-turn")).toHaveCount(0);
  await page.waitForTimeout(1100);
  await expect(page.locator(".moni-turn")).toHaveCount(0);
});

test("fallback ignores hidden controls, masks phones, clips context and caps history at 20 messages", async ({
  page,
}) => {
  await navigate(page, "/settings");
  await page.evaluate(() => {
    sessionStorage.setItem(
      "modebt-page-assistant-v1",
      JSON.stringify({
        turns: Array.from({ length: 24 }, (_, i) => ({
          role: i % 2 ? "assistant" : "user",
          text: `Lượt ${i}`,
        })),
        states: {},
      }),
    );
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Cài đặt", exact: true }),
  ).toBeVisible();
  await page.locator("main.app-main").evaluate((main) => {
    const data = document.createElement("section");
    data.innerHTML =
      '<p>Liên hệ 0901234567, +84 901 234 567</p><p hidden>HIDDEN_SECRET</p><p style="display:none">CSS_SECRET</p><div aria-hidden="true">ARIA_SECRET</div><button>BUTTON_SECRET</button><textarea>INPUT_SECRET</textarea>';
    main.prepend(data);
    const long = document.createElement("p");
    long.textContent = " Dữ liệu đang hiển thị".repeat(300);
    main.append(long);
  });
  let request: AgentRequest | undefined;
  await page.route("**/api/ai/agent", (route) => {
    request = route.request().postDataJSON();
    return route.fulfill({ json: answer });
  });
  await page.getByRole("button", { name: "Mở Trợ lý Modebt AI" }).click();
  await ask(page, "Giải thích trang này");
  await expect(page.locator(".moni-assistant").last()).toContainText(
    answer.reply,
  );
  expect(request?.messages).toHaveLength(20);
  expect(request?.pageContext?.summary?.length).toBeLessThanOrEqual(4000);
  expect(request?.pageContext?.summary?.length).toBeGreaterThan(3900);
  expect(request?.pageContext?.summary).toContain("•••••••567");
  expect(request?.pageContext?.summary).not.toMatch(
    /0901234567|901 234 567|HIDDEN_SECRET|CSS_SECRET|ARIA_SECRET|BUTTON_SECRET|INPUT_SECRET/,
  );
});
