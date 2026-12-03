import { expect, test, type Page } from "@playwright/test";

/** Mọi nút ≥ 44px, không chữ "nợ", không tràn ngang. */
async function basics(page: Page) {
  const small = await page
    .locator('[role="button"], [role="checkbox"]')
    .evaluateAll((nodes) =>
      nodes
        .filter((n) => n.getClientRects().length)
        .flatMap((n) => {
          const r = n.getBoundingClientRect();
          return r.width < 44 || r.height < 44
            ? [
                `${n.getAttribute("aria-label") ?? n.textContent} ${r.width}x${r.height}`,
              ]
            : [];
        }),
    );
  expect(small).toEqual([]);
  await expect(page.locator("body")).not.toContainText(/nợ/iu);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

test("Modebt AI: màn trống gọn, ngăn kéo, menu +, ô soạn đổi mic ↔ gửi", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  // Màn trống: lời chào theo giờ + 2 tính năng AI (giọng nói, đọc ảnh), không còn gợi ý câu hỏi
  await expect(
    page.getByText(/^Chào buổi (sáng|trưa|chiều|tối)/),
  ).toBeVisible();
  await expect(page.getByTestId("feature-voice")).toBeVisible();
  await expect(page.getByTestId("feature-ocr")).toBeVisible();
  for (const q of ["Nói để ghi sổ", "Chụp hoá đơn"])
    await expect(
      page.getByRole("button", { name: q, exact: true }),
    ).toBeVisible();
  for (const q of ["Hôm nay cần thu ai?", "Tuần này lời bao nhiêu?"])
    await expect(page.getByRole("button", { name: q })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Nhắc/ })).toHaveCount(0);
  await basics(page);

  // Thanh trên: menu + cuộc trò chuyện mới
  await page.getByRole("button", { name: "Mở menu", exact: true }).click();
  const drawer = page.getByTestId("ai-drawer");
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText("Cuộc trò chuyện mới");
  await expect(drawer).not.toContainText("Chưa thu");
  await basics(page);
  await page.getByRole("button", { name: "Đóng menu" }).first().click();
  await expect(drawer).toBeHidden();

  // Menu "+"
  await page.getByRole("button", { name: "Thêm ảnh", exact: true }).click();
  await expect(page.getByTestId("image-menu")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Chụp ảnh", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByTestId("image-menu")
      .getByRole("button", { name: "Chọn ảnh có sẵn", exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("image-menu")).toHaveCSS("opacity", "1");
  await page
    .getByTestId("image-menu")
    .getByRole("button", { name: "Chụp ảnh", exact: true })
    .focus();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("image-menu")).toBeHidden();

  // Ô soạn: không có chữ → micro; có chữ → nút gửi
  const box = page.getByRole("textbox", { name: "Nhập yêu cầu cho trợ lý" });
  await expect(box).toHaveAttribute("placeholder", "Hỏi hoặc ghi sổ bằng lời…");
  await expect(
    page.getByRole("button", { name: "Nói với trợ lý", exact: true }),
  ).toBeVisible();
  await box.fill("Hôm nay ai hẹn trả?");
  await expect(
    page.getByRole("button", { name: "Nói với trợ lý", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Gửi", exact: true }).click();
  const reply = page.getByTestId("ai-reply").last();
  await expect(reply).toContainText("Khách hẹn trả hôm nay");
  await basics(page);

  // Ngăn kéo liệt kê câu đã hỏi; Cuộc trò chuyện mới đưa về màn trống
  await page.getByRole("button", { name: "Mở menu", exact: true }).click();
  await expect(drawer).toContainText("Hôm nay ai hẹn trả?");
  await drawer
    .getByRole("button", { name: "Cuộc trò chuyện mới", exact: true })
    .click();
  await expect(page.getByTestId("ai-reply")).toHaveCount(0);
  await expect(page.getByText(/^Chào buổi/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("Modebt AI trên máy tính: thanh bên 248px, cột nội dung ≤880px giữa vùng còn lại", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto("/");
  const composer = page.getByTestId("composer");
  await expect(composer).toBeVisible();
  const b = (await composer.boundingBox())!;
  expect(b.width).toBeLessThanOrEqual(880);
  expect(Math.abs(b.x + b.width / 2 - (248 + (1280 - 248) / 2))).toBeLessThan(
    4,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("feature cards open voice and read a fixture image (mock)", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await basics(page);
  const screenshot = process.env.MODEBT_AI_QA_SCREENSHOT;
  if (screenshot) await page.screenshot({ path: screenshot });
  await page.getByTestId("feature-voice").click();
  await expect(page.getByTestId("voice-sheet")).toBeVisible();
  await expect(page.getByText("Đang nghe…", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Huỷ ghi âm", exact: true }).click();
  await expect(page.getByTestId("voice-sheet")).toBeHidden();
  const chooser = page.waitForEvent("filechooser");
  await page.getByTestId("feature-ocr").click();
  await (await chooser).setFiles("../eval/data/ocr/synthetic-001.jpg");
  await expect(page.getByTestId("ai-reply")).toContainText(
    "Bạn kiểm tra đề xuất rồi xác nhận",
  );
  await expect(page.getByTestId("document-card")).toContainText("600.000đ");
  await expect(
    page.getByRole("button", { name: "Xác nhận", exact: true }),
  ).toBeEnabled();
  await basics(page);
  expect(errors).toEqual([]);
});

test("supplier plan selects a subset, confirms once and undoes the batch (mock)", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (/^https?:$/.test(u.protocol) && u.origin !== `http://127.0.0.1:${process.env.AI_TEST_PORT ?? 8095}`)
      throw new Error("Mock test blocked external request");
    return route.continue();
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Nhập yêu cầu cho trợ lý" })
    .fill("Lập kế hoạch trả nhà cung cấp");
  await page.getByRole("button", { name: "Gửi", exact: true }).click();
  const plan = page.getByTestId("plan-card");
  await expect(plan).toBeVisible();
  await expect(page.getByTestId("ai-reply")).toContainText(
    "Bạn đang có 4.200.000đ",
  );
  await expect(page.getByTestId("ai-reply")).not.toContainText(
    /giữ lại 0đ|thiếu 0đ|Thiếu nguồn 0đ|Tiền dự thu và vốn lưu động/,
  );
  const rows = plan.getByRole("checkbox"),
    n = await rows.count();
  expect(n).toBeGreaterThan(1);
  await rows.last().click();
  await expect(rows.last()).not.toBeChecked();
  if (process.env.MODEBT_R14_SCREENSHOTS) {
    await page.getByTestId("ai-conversation").evaluate((el) => {
      el.scrollTop = 0;
    });
    await page.screenshot({
      path:
        process.env.MODEBT_R14_PLAN_SCREENSHOT ??
        `${process.env.MODEBT_R14_SCREENSHOTS}/plan-review-390.png`,
    });
  }
  const confirm = plan.getByRole("button", {
    name: `Xác nhận ${n - 1} mục`,
    exact: true,
  });
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(plan).toContainText("Đã ghi");
  const undo = plan.getByRole("button", {
    name: "Hoàn tác cả lô",
    exact: true,
  });
  await expect(undo).toBeEnabled();
  await undo.scrollIntoViewIfNeeded();
  if (process.env.MODEBT_R14_SCREENSHOTS)
    await page.screenshot({
      path: `${process.env.MODEBT_R14_SCREENSHOTS}/plan-confirmed-390.png`,
    });
  await undo.click();
  await expect(plan).toContainText("Đã hoàn tác cả lô.");
  await basics(page);
  expect(errors).toEqual([]);
});

test("4000×3000 photo uploads as a normalized JPEG under 600 KB (mock)", async ({
  page,
}) => {
  const sharp = (await import("sharp")).default;
  const buffer = await sharp("../eval/data/ocr/synthetic-001.jpg")
    .resize(4000, 3000, { fit: "fill" })
    .jpeg({ quality: 98 })
    .toBuffer();
  await page.addInitScript(() => {
    const append = FormData.prototype.append;
    FormData.prototype.append = function (
      name: string,
      value: string | Blob,
      filename?: string,
    ) {
      if (name === "image" && value instanceof Blob)
        (window as unknown as { uploadedImage: unknown }).uploadedImage = {
          bytes: value.size,
          type: value.type,
        };
      Reflect.apply(
        append,
        this,
        typeof value === "string"
          ? [name, value]
          : [name, value, filename ?? "blob"],
      );
    };
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByTestId("feature-ocr").click();
  await (
    await chooser
  ).setFiles({ name: "large.jpg", mimeType: "image/jpeg", buffer });
  await expect(page.getByTestId("document-card")).toBeVisible();
  const image = await page.evaluate(
    () =>
      (window as unknown as { uploadedImage: { bytes: number; type: string } })
        .uploadedImage,
  );
  expect(image.type).toBe("image/jpeg");
  expect(image.bytes).toBeLessThanOrEqual(600 * 1024);
  expect(image.bytes).toBeLessThan(buffer.length);
});

test("OCR draft is visible but cannot confirm before final verification (mock)", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByTestId("feature-ocr").click();
  await (await chooser).setFiles("../eval/data/ocr/synthetic-001.jpg");
  const badge = page.getByTestId("document-pending");
  await expect(badge).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Đợi kiểm tra xong", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Xác nhận", exact: true }),
  ).toHaveCount(0);
  await badge.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "../docs/screens/r15-ocr-draft-390.png" });
  await expect(badge).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Xác nhận", exact: true }),
  ).toBeEnabled();
  await expect(page.getByTestId("document-card")).toHaveCount(1);
  await expect(page.getByTestId("ai-reply")).not.toContainText("Đã ghi");
  await basics(page);
});
