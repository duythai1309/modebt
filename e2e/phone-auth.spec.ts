import { expect, test } from "@playwright/test";
const id = "10000000-0000-4000-8000-000000000001";
function session(phone?: string) {
  const payload = {
    sub: id,
    email: phone ? "owner@example.test" : "",
    role: "authenticated",
    aud: "authenticated",
    exp: Math.floor(Date.now() / 1000) + 3600,
    iat: Math.floor(Date.now() / 1000),
    is_anonymous: !phone,
    user_metadata: phone ? { modebt_phone: phone } : {},
  };
  const token =
    Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url") +
    "." +
    Buffer.from(JSON.stringify(payload)).toString("base64url") +
    "." +
    Buffer.from("testsignature").toString("base64url");
  return {
    access_token: token,
    refresh_token: "fake-refresh",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: payload.exp,
    user: { ...payload, id },
  };
}
test("web gate preserves anonymous bearer, displays errors, installs phone session and logs out locally", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const old = session();
  await context.addCookies([
    {
      name: "sb-127-auth-token",
      value: "base64-" + Buffer.from(JSON.stringify(old)).toString("base64url"),
      domain: "localhost",
      path: "/",
    },
  ]);
  let ledgerRequests = 0;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/phone") {
      expect(route.request().headers().authorization).toBe(
        "Bearer " + old.access_token,
      );
      expect(route.request().postDataJSON()).toEqual({ phone: "+84912345678" });
      if (attempt++ === 0)
        return route.fulfill({
          status: 503,
          json: { error: "Chưa đăng nhập được. Bạn thử lại nhé." },
        });
      const linked = session("+84912345678");
      return route.fulfill({
        json: {
          access_token: linked.access_token,
          refresh_token: linked.refresh_token,
        },
      });
    }
    ledgerRequests++;
    if (path === "/api/shop")
      return route.fulfill({
        json: {
          id: "shop",
          name: "Tiệm giữ nguyên",
          bankBin: null,
          bankAccount: null,
          bankAccountName: null,
        },
      });
    if (path === "/api/members")
      return route.fulfill({
        json: {
          me: { id, userId: id, role: "owner", label: "Chủ tiệm" },
          members: [],
        },
      });
    return route.fulfill({ json: [] });
  });
  let attempt = 0;
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "Mở sổ bằng số điện thoại" }),
  ).toBeVisible();
  expect(ledgerRequests).toBe(0);
  await expect(
    page.getByText(/Ai biết số điện thoại này đều có thể truy cập sổ/),
  ).toBeVisible();
  await page.getByLabel("Số điện thoại", { exact: true }).fill("0912 345 678");
  await page
    .getByRole("button", { name: "Tiếp tục bằng số điện thoại" })
    .click();
  await expect(page.locator("form [role=alert]")).toContainText(
    "Chưa đăng nhập được",
  );
  expect(ledgerRequests).toBe(0);
  await page
    .getByRole("button", { name: "Tiếp tục bằng số điện thoại" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Cài đặt", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("+84912345678", { exact: true })).toBeVisible();
  const before = ledgerRequests;
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => ledgerRequests).toBeGreaterThan(before);
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Mở sổ bằng số điện thoại" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
