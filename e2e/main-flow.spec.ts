import { test, expect, type Page } from "@playwright/test";
const errors = new Map<Page, string[]>();
const lan = "00000000-0000-4000-8000-000000000001";
const footerText =
  "Ý tưởng dự thi MoMo Techday · Không phải sản phẩm chính thức của MoMo";
test.beforeEach(async ({ page }) => {
  errors.set(page, []);
  page.on("pageerror", (e) => errors.get(page)?.push(e.message));
  await page.setViewportSize({ width: 360, height: 780 });
  await page.addInitScript(() => {
    const s = document.createElement("style");
    s.textContent = "nextjs-portal{display:none!important}";
    document.addEventListener("DOMContentLoaded", () =>
      document.head.appendChild(s),
    );
  });
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([]);
  errors.delete(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
async function demo(page: Page) {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Tạp hóa Cô Ba", exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("collect-today")).toBeVisible();
}
async function openLan(page: Page) {
  await page.getByTestId(`customer-${lan}`).click();
  await expect(page.getByTestId("balance")).toBeVisible();
}
async function dismissToast(page: Page) {
  const b = page.getByRole("button", { name: "Đóng thông báo", exact: true });
  if (await b.isVisible()) await b.click();
}
async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const small = await page.locator("a,button,summary").evaluateAll((nodes) =>
    nodes
      .filter((n) => {
        const b = n.getBoundingClientRect();
        return (
          b.width > 0 &&
          b.height > 0 &&
          getComputedStyle(n).visibility !== "hidden" &&
          (b.width < 43.9 || b.height < 43.9)
        );
      })
      .map((n) => n.getAttribute("aria-label") || n.textContent?.trim()),
  );
  expect(small).toEqual([]);
  await page.screenshot({
    path: `docs/screens/${name}.png`,
    animations: "disabled",
    style:
      "*{content-visibility:visible!important}.chat-preview{transform:translateZ(0)!important}",
  });
}
async function bottomVisible(page: Page, target: ReturnType<Page["locator"]>) {
  await page.evaluate(() =>
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: "instant",
    }),
  );
  await expect(target).toBeVisible();
  const box = await target.boundingBox();
  const nav = (await page.getByRole("navigation").count())
    ? await page.getByRole("navigation").boundingBox()
    : null;
  expect(box!.y + box!.height).toBeLessThanOrEqual(nav?.y ?? 780);
}
async function speechMock(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as {
      SpeechRecognition: unknown;
      __speechText?: string;
      __speechDenied?: boolean;
      __speechHold?: boolean;
    };
    class FakeRecognition {
      lang = "";
      interimResults = false;
      onresult: ((e: { results: { transcript: string }[][] }) => void) | null =
        null;
      onend: (() => void) | null = null;
      onerror: ((e: { error: string }) => void) | null = null;
      start() {
        if (w.__speechDenied) {
          this.onerror?.({ error: "not-allowed" });
          this.onend?.();
          return;
        }
        this.onresult?.({
          results: [[{ transcript: w.__speechText ?? "chị Lan lấy hàng 85k" }]],
        });
        if (!w.__speechHold) setTimeout(() => this.onend?.(), 150);
      }
      stop() {
        this.onend?.();
      }
      abort() {}
    }
    w.SpeechRecognition = FakeRecognition;
  });
}

test("ghi nợ 3 chạm, khớp số dư lời nhắc, sao chép không bị tab che và chân trang", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Bán hàng quen/ }),
  ).toBeVisible();
  await shot(page, "welcome-360");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(page.getByTestId("collect-today")).toBeVisible();
  await shot(page, "home-mobile");
  await expect(
    page.getByRole("button", { name: "Cần thu", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByTestId("collect-today").locator(".collection-row"),
  ).toHaveCount(3);
  await expect(
    page.getByTestId("collect-today").locator(".collection-row").first(),
  ).toContainText("Lỡ hẹn 1 lần");
  await page.getByRole("button", { name: "Ghi nhanh", exact: true }).click();
  await expect(page.getByTestId("quick-entry-sheet")).toBeVisible();
  await page.evaluate(() => {
    const w = window as unknown as {
      __entryTaps: number;
      __entryOpenedAt: number;
    };
    w.__entryTaps = 0;
    w.__entryOpenedAt = performance.now();
    document.addEventListener(
      "click",
      (e) => {
        const t = e.target as HTMLElement;
        if (
          t.closest('[data-testid="quick-entry-sheet"]') &&
          !t.closest('[aria-label="Bàn phím số tiền"]')
        )
          w.__entryTaps++;
      },
      true,
    );
  });
  await page.getByTestId(`recent-customer-${lan}`).click();
  await page.getByTestId("entry-amount").click();
  await page.getByTestId("entry-amount").fill("85000");
  await shot(page, "entry-360");
  await page.getByTestId("entry-save").click();
  expect(
    await page.evaluate(
      () => (window as unknown as { __entryTaps: number }).__entryTaps,
    ),
  ).toBeLessThanOrEqual(3);
  await expect(page.locator(".toast").getByRole("status")).toContainText(
    "Đã ghi 85.000đ cho Chị Lan",
  );
  const timing = await page.evaluate(() => {
    const w = window as unknown as {
      __entryTaps: number;
      __entryOpenedAt: number;
    };
    return {
      taps: w.__entryTaps,
      milliseconds: Math.round(performance.now() - w.__entryOpenedAt),
    };
  });
  expect(timing.milliseconds).toBeLessThan(10000);
  console.info("Ghi sổ nhanh (mock):", JSON.stringify(timing));
  await dismissToast(page);
  await openLan(page);
  await expect(page.getByTestId("balance")).toHaveText("270.000đ");
  await page.getByRole("button", { name: "Nhận tiền", exact: true }).click();
  await page.getByLabel("Số tiền", { exact: true }).fill("20000");
  await page.getByTestId("entry-save").click();
  await expect(page.getByTestId("balance")).toHaveText("250.000đ");
  await dismissToast(page);
  await shot(page, "customer-mobile");
  await page.getByRole("link", { name: "Nhắc", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Nhẹ nhàng", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Rõ ràng", exact: true }).click();
  await expect(page.getByLabel("Lời nhắc", { exact: true })).toHaveValue(
    /250\.000đ/,
  );
  const copy = page.getByRole("button", { name: "Sao chép", exact: true });
  await bottomVisible(page, copy);
  await shot(page, "reminder-mobile");
  await copy.click();
  await expect(page.getByRole("status")).toHaveText("Đã sao chép lời nhắc");
  await page.getByRole("link", { name: "← Về sổ khách", exact: true }).click();
  await expect(page.getByTestId("last-reminder")).toHaveText(
    "Đã nhắc hôm nay qua sao chép",
  );
  await page.getByRole("button", { name: "Lấy link xem sổ" }).click();
  await page.getByRole("link", { name: /http.*\/s\/demo/ }).click();
  await expect(
    page.getByRole("img", { name: "Mã VietQR thanh toán" }),
  ).toBeVisible();
  await shot(page, "statement-mobile");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Lưu ảnh QR", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("so-no-vietqr.png");
  await page
    .getByRole("button", { name: "Sao chép số tài khoản", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("Đã chép số tài khoản");
  await page
    .getByRole("button", {
      name: "Sao chép nội dung chuyển khoản",
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).toHaveText(
    "Đã chép nội dung chuyển khoản",
  );
  await shot(page, "statement-account-360");
  await expect(page.getByText("Tổng nợ", { exact: true })).toBeVisible();
  await expect(page.getByText("Tổng đã trả", { exact: true })).toBeVisible();
  await bottomVisible(page, page.getByTestId("disclaimer"));
  await expect(page.getByTestId("disclaimer")).toHaveText(footerText);
  await shot(page, "statement-footer-360");
  await page.getByRole("link", { name: "Sổ Nợ", exact: true }).click();
  await expect(page.getByTestId("collect-today")).toBeVisible();
  await bottomVisible(page, page.getByTestId("disclaimer"));
  await shot(page, "home-footer-360");
});

test("thiết lập tiệm, để ngân hàng sau, tạo khách trong sheet và gợi ý thêm QR", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Bắt đầu sổ mới", exact: true })
    .click();
  await shot(page, "shop-setup-360");
  await page.getByRole("button", { name: "Để sau", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Bạn điền tên tiệm" }),
  ).toContainText("Bạn điền tên tiệm");
  await page.getByLabel("Tên tiệm", { exact: true }).fill("Tiệm Chị Mai");
  await page.getByRole("button", { name: "Để sau", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Đóng", exact: true })
    .click();
  await page.getByRole("button", { name: "Ghi nhanh", exact: true }).click();
  await page.getByLabel("Tìm khách ghi sổ", { exact: true }).fill("Chị Mai");
  await page
    .getByRole("button", { name: "Tạo khách mới: Chị Mai", exact: true })
    .click();
  await page.getByLabel("Số tiền", { exact: true }).fill("50000");
  await page.getByTestId("entry-save").click();
  await expect(page.locator(".toast").getByRole("status")).toContainText(
    "Đã ghi 50.000đ cho Chị Mai",
  );
  await dismissToast(page);
  await page
    .getByTestId("customer-list")
    .getByRole("link")
    .filter({ hasText: "Chị Mai" })
    .click();
  await expect(page.getByTestId("balance")).toHaveText("50.000đ");
  await page.getByRole("link", { name: "Nhắc", exact: true }).click();
  await expect(
    page.getByRole("link", {
      name: "Thêm tài khoản để khách quét QR trả tiền",
    }),
  ).toBeVisible();
  await page.getByRole("link", { name: "← Về sổ khách", exact: true }).click();
  await page.getByRole("button", { name: "Lấy link xem sổ" }).click();
  await page.getByRole("link", { name: /http.*\/s\// }).click();
  await expect(
    page.getByRole("link", {
      name: "Thêm tài khoản để khách quét QR trả tiền",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Mã VietQR thanh toán" }),
  ).toHaveCount(0);
});

test("giọng nói giả lập: giữ nguyên câu, sửa tại chỗ, nói lại trong cùng sheet và hoàn tác", async ({
  page,
}) => {
  await speechMock(page);
  await demo(page);
  await page.getByRole("button", { name: "Ghi nhanh", exact: true }).click();
  await page.getByRole("button", { name: "Nói", exact: true }).click();
  await shot(page, "quick-entry-360");
  await page.getByRole("button", { name: "Nói để ghi", exact: true }).click();
  await expect(page.getByTestId("voice-confirmation")).toContainText(
    "“chị Lan lấy hàng 85k”",
  );
  await expect(page.getByLabel("Số tiền", { exact: true })).toHaveValue(
    "85.000đ",
  );
  await shot(page, "voice-confirm-360");
  await page.evaluate(
    () =>
      ((window as unknown as { __speechText: string }).__speechText =
        "chị Lan lấy hàng"),
  );
  await page.getByRole("button", { name: "Nói lại", exact: true }).click();
  await expect(page.getByTestId("voice-confirmation")).toContainText(
    "“chị Lan lấy hàng”",
  );
  await expect(page.locator(".needs-review")).toHaveCount(3);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page.getByLabel("Số tiền", { exact: true }).fill("90000");
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.locator(".toast").getByRole("status")).toContainText(
    "Đã ghi 90.000đ cho Chị Lan",
  );
  await page.getByRole("button", { name: "Hoàn tác", exact: true }).click();
  await openLan(page);
  await expect(page.getByText("Đã hủy: Hoàn tác")).toBeVisible();
});

test("micro bị từ chối vẫn gõ được và sóng âm tôn trọng reduced-motion", async ({
  page,
}) => {
  await speechMock(page);
  await demo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(
    () =>
      ((window as unknown as { __speechHold: boolean }).__speechHold = true),
  );
  await page.getByRole("button", { name: "Ghi nhanh", exact: true }).click();
  await page.getByRole("button", { name: "Nói", exact: true }).click();
  await page.getByRole("button", { name: "Nói để ghi", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Đang nghe tiếng Việt…");
  expect(
    await page
      .locator(".sound-waves span")
      .first()
      .evaluate((e) => getComputedStyle(e).animationName),
  ).toBe("none");
  await page.getByRole("button", { name: "Dừng nghe", exact: true }).click();
  await expect(page.getByTestId("voice-confirmation")).toBeVisible();
  await page.evaluate(
    () =>
      ((window as unknown as { __speechDenied: boolean }).__speechDenied =
        true),
  );
  await page.getByRole("button", { name: "Nói lại", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Micro chưa được cho phép" }),
  ).toContainText("Micro chưa được cho phép");
  await page
    .getByLabel("Lời ghi nhanh", { exact: true })
    .fill("chị Lan lấy hàng 50k");
  await page
    .getByRole("button", { name: "Kiểm tra khoản ghi", exact: true })
    .click();
  await expect(page.getByTestId("voice-confirmation")).toBeVisible();
});

test("toast tự đóng sau 6 giây và nhắc lần 2 trong 24 giờ phải xác nhận", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await demo(page);
  await page.clock.install();
  await page.getByRole("button", { name: "Ghi nhanh", exact: true }).click();
  await page.getByTestId(`recent-customer-${lan}`).click();
  await page.getByLabel("Số tiền", { exact: true }).fill("10000");
  await page.getByTestId("entry-save").click();
  await expect(page.locator(".toast").getByRole("status")).toContainText(
    "Đã ghi 10.000đ cho Chị Lan",
  );
  await page.clock.fastForward(5000);
  await expect(
    page.getByRole("button", { name: "Hoàn tác", exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(1500);
  await expect(
    page.getByRole("button", { name: "Hoàn tác", exact: true }),
  ).toHaveCount(0);
  await openLan(page);
  await page.getByRole("link", { name: "Nhắc", exact: true }).click();
  await page.getByRole("button", { name: "Sao chép", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Đã sao chép lời nhắc");
  const beforeCancel = await page.evaluate(
    (id) => localStorage.getItem(`so-no:last-reminder:${id}`),
    lan,
  );
  let question = "";
  page.once("dialog", (d) => {
    question = d.message();
    void d.dismiss();
  });
  await page.getByRole("button", { name: "Sao chép", exact: true }).click();
  expect(question).toBe("Bạn vừa nhắc Chị Lan hôm nay, vẫn gửi?");
  expect(
    await page.evaluate(
      (id) => localStorage.getItem(`so-no:last-reminder:${id}`),
      lan,
    ),
  ).toBe(beforeCancel);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Sao chép", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Đã sao chép lời nhắc");
});

test("tìm không dấu, thanh tuổi nợ, giọng gợi ý, báo cáo và cài đặt", async ({
  page,
}) => {
  await demo(page);
  await page.getByRole("link", { name: "Khách hàng", exact: true }).click();
  await shot(page, "customers-360");
  await expect(
    page.getByTestId(`customer-${lan}`).getByRole("img", { name: /Tuổi nợ/ }),
  ).toBeVisible();
  await page.getByLabel("Tìm khách", { exact: true }).fill("chi lan");
  await expect(page.getByTestId("customer-list").getByRole("link")).toHaveCount(
    1,
  );
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Báo cáo", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Nên thu trước" }),
  ).toBeVisible();
  await shot(page, "reports-360");
  await page.getByRole("link", { name: "Cài đặt", exact: true }).click();
  await page.getByLabel("Tên tiệm", { exact: true }).fill("Tạp hóa Cô Ba mới");
  await page.getByRole("button", { name: "Lưu cài đặt", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Đã lưu cài đặt");
  await shot(page, "settings-360");
  await page.getByRole("link", { name: "Sổ Nợ", exact: true }).click();
  await page.getByLabel("Tìm khách", { exact: true }).fill("");
  await page
    .getByTestId("customer-00000000-0000-4000-8000-000000000002")
    .click();
  await expect(page.getByTestId("balance")).toBeVisible();
  await page.getByRole("link", { name: "Nhắc", exact: true }).click();
  await expect(page.getByTestId("tone-suggestion")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Nhẹ nhàng", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("sửa sai và hẹn trả vẫn giữ lịch sử", async ({ page }) => {
  await demo(page);
  await openLan(page);
  await page.getByRole("button", { name: /Ghi nợ.*185.000đ/ }).click();
  await page.getByLabel("Lý do hủy").fill("Ghi nhầm");
  await page.getByRole("button", { name: "Ghi lại số tiền đúng" }).click();
  await page.getByLabel("Số tiền", { exact: true }).fill("150000");
  await page.getByRole("button", { name: "Xác nhận hủy và ghi lại" }).click();
  await expect(page.getByTestId("balance")).toHaveText("150.000đ");
  await expect(page.locator(".toast").getByRole("status")).toContainText(
    "Đã ghi 150.000đ cho Chị Lan",
  );
  await dismissToast(page);
  await expect(page.getByText("Đã hủy: Ghi nhầm")).toBeVisible();
  await page.getByRole("button", { name: "Hẹn trả", exact: true }).click();
  await page.getByLabel("Ngày hẹn").fill("2026-12-30");
  await page.getByRole("button", { name: "Lưu hẹn trả" }).click();
  await expect(page.getByText(/Hẹn 30\/12: 150.000đ/)).toBeVisible();
});
