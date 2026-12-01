import { test, expect, type Page } from "@playwright/test";
async function demo(p: Page) {
  await p.goto("/");
  await p
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(p.getByTestId("todo-progress")).toHaveText("0/5 đã xong");
}
// The home card shows 3 tasks; open the rest before acting on later ones.
async function expandTodos(p: Page) {
  const more = p.getByRole("button", { name: /^Xem thêm \d+ việc$/ });
  if (await more.count()) await more.click();
}
async function home(p: Page) {
  await p.getByRole("tab", { name: "Hôm nay", exact: true }).click();
  await expect(p.getByTestId("todo-panel")).toBeVisible();
}
async function shot(p: Page, name: string) {
  if (name === "overview" || name === "progress") await p.getByText("Việc nên làm hôm nay", { exact: true }).evaluate(el => el.scrollIntoView({ block: "start" }));
  await p.evaluate(() => document.fonts.ready);
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  expect(await p.locator("body").innerText()).not.toMatch(/nợ/iu);
  const small = await p
    .locator('[role="button"],[role="tab"]')
    .evaluateAll((ns) =>
      ns
        .filter((n) => {
          const r = n.getBoundingClientRect();
          return (
            r.width > 0 && r.height > 0 && (r.width < 43.9 || r.height < 43.9)
          );
        })
        .map((n) => n.getAttribute("aria-label") || n.textContent),
    );
  expect(small).toEqual([]);
  await p.screenshot({
    path: `../docs/screens/iphone-r7-${name}.png`,
    animations: "disabled",
  });
}
test("todo progress survives reload/navigation, deferral and undo; empty state after finishing visible tasks", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await demo(p);
  const panel = p.getByTestId("todo-panel");
  // Three tasks show by default; the rest sit behind "Xem thêm".
  await expect(
    panel.getByRole("button", { name: "Xong", exact: true }),
  ).toHaveCount(3);
  await shot(p, "overview");
  await expandTodos(p);
  await panel
    .getByRole("button", { name: "Xong", exact: true })
    .first()
    .click();
  await expandTodos(p);
  await panel
    .getByRole("button", { name: "Để sau", exact: true })
    .first()
    .click();
  await expect(p.getByTestId("todo-progress")).toHaveText("1/5 đã xong");
  await expect(
    panel.getByRole("button", { name: "Xong", exact: true }),
  ).toHaveCount(3);
  await p.waitForTimeout(100);
  await p.reload();
  // The demo ledger is in-memory; reseed identical data after reload, while
  // AsyncStorage must retain the independently persisted shop/day marks.
  await p
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(p.getByTestId("todo-progress")).toHaveText("1/5 đã xong");
  await expect(
    panel.getByRole("button", { name: "Xong", exact: true }),
  ).toHaveCount(3);
  await shot(p, "progress");
  await p.getByRole("tab", { name: "Khách", exact: true }).click();
  await home(p);
  await expect(p.getByTestId("todo-progress")).toHaveText("1/5 đã xong");
  await expandTodos(p);
  await panel
    .getByRole("button", { name: "Xem việc đã xong/để sau", exact: true })
    .click();
  await expandTodos(p);
  await panel
    .getByRole("button", { name: "Hoàn tác", exact: true })
    .first()
    .click();
  await expect(p.getByTestId("todo-progress")).toHaveText("0/5 đã xong");
  while (
    await panel.getByRole("button", { name: "Xong", exact: true }).count()
  ) {
    await expandTodos(p);
    await panel
      .getByRole("button", { name: "Xong", exact: true })
      .first()
      .click();
  }
  await expect(
    panel.getByText("Hôm nay sổ gọn, không có việc gấp", { exact: true }),
  ).toBeVisible();
  await p
    .getByRole("heading", { name: "Sổ hôm nay", exact: true })
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(p, "empty");
  expect(errors).toEqual([]);
});
test("todo main actions open reminder, editable receipt/payout, promise and reconciliation", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await demo(p);
  const panel = p.getByTestId("todo-panel");
  await expandTodos(p);
  await panel.getByRole("button", { name: "Nhắc khách", exact: true }).click();
  await expect(p.getByLabel("Nội dung gửi khách")).toHaveValue(
    /Quán cà phê Góc Phố.*330\.000đ/,
  );
  await home(p);
  await expandTodos(p);
  await panel.getByRole("button", { name: "Nhận tiền", exact: true }).click();
  await expect(p.getByLabel("Số tiền (đồng)", { exact: true })).toHaveValue(
    "70000",
  );
  await expect(
    p.getByRole("button", { name: "Xác nhận ghi sổ", exact: true }),
  ).toHaveCount(0);
  await home(p);
  await expandTodos(p);
  await panel.getByRole("button", { name: "Đã trả", exact: true }).click();
  await expect(p.getByLabel("Số tiền (đồng)", { exact: true })).toHaveValue(
    "600000",
  );
  await home(p);
  await expandTodos(p);
  await panel.getByRole("button", { name: "Ghi lời hẹn", exact: true }).click();
  await expect(
    p.getByRole("heading", { name: "Hẹn thanh toán", exact: true }),
  ).toBeVisible();
  await shot(p, "promise");
  await p.getByLabel("Ngày hẹn (YYYY-MM-DD)").fill("2020-01-01");
  await p.getByRole("button", { name: "Ghi lời hẹn", exact: true }).click();
  await expect(
    p.getByText("Chọn ngày hẹn hợp lệ từ hôm nay trở đi.", { exact: true }),
  ).toBeVisible();
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(Date.now() + 3 * 86400000));
  await p.getByLabel("Ngày hẹn (YYYY-MM-DD)").fill(date);
  await p.getByRole("button", { name: "Ghi lời hẹn", exact: true }).click();
  await expect(p.getByTestId("toast")).toContainText("Đã ghi lời hẹn");
  await p.getByRole("button", { name: "Đóng thông báo", exact: true }).click();
  await expect(
    p.getByRole("button", { name: "Khách hẹn trả 7 ngày tới", exact: true }),
  ).toContainText("450.000đ");
  await expandTodos(p);
  await panel
    .getByRole("button", { name: "Đối chiếu tiền về", exact: true })
    .click();
  await expect(p).toHaveURL(/\/incoming\/?$/);
  expect(errors).toEqual([]);
});
