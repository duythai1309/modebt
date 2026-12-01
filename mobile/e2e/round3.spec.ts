import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
const failures = new Map<Page, string[]>();
test.beforeEach(async ({ page }) => {
  failures.set(page, []);
  page.on("pageerror", (e) => failures.get(page)?.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") failures.get(page)?.push(m.text());
  });
});
test.afterEach(async ({ page }) => {
  expect(failures.get(page)).toEqual([]);
  failures.delete(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
async function demo(p: Page) {
  await p.goto("/");
  await p
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(
    p.getByRole("heading", { name: "Sổ hôm nay", exact: true }),
  ).toBeVisible();
}
async function more(p: Page, label: string) {
  await p
    .getByRole("button", { name: "Xem thêm trong sổ", exact: true })
    .click();
  await p
    .getByRole("button", { name: label + " →", exact: true })
    .first()
    .click();
}
async function home(p: Page) {
  await p.getByRole("tab", { name: "Hôm nay", exact: true }).click();
}
async function shot(p: Page, name: string, title: string) {
  await expect(
    p.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(150);
  const bad = await p.locator("[role=button],[role=tab]").evaluateAll((ns) =>
    ns
      .filter((n) => {
        const r = n.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          getComputedStyle(n).visibility !== "hidden" &&
          (r.width < 43.9 || r.height < 43.9)
        );
      })
      .map((n) => n.getAttribute("aria-label") || n.textContent),
  );
  expect(bad).toEqual([]);
  expect(await p.locator("body").innerText()).not.toMatch(/nợ|VietQR/iu);
  await p.screenshot({
    path: `../docs/screens/iphone-r3-${name}.png`,
    animations: "disabled",
  });
}
async function closeToast(p: Page) {
  const b = p.getByRole("button", { name: "Đóng thông báo", exact: true });
  if (await b.isVisible()) await b.click();
}

test("vòng 3: các màn ngăn kéo, hỏi nhập hàng, trả sau, lời lỗ, lịch, tuần, dùng chung", async ({
  page: p,
}) => {
  await demo(p);
  await expect(
    p.getByRole("button", { name: "Ngăn kéo ảo · 4.200.000đ →", exact: true }),
  ).toBeVisible();
  await shot(p, "overview", "Sổ hôm nay");
  await p.getByRole("tab", { name: "Trợ lý AI", exact: true }).click();
  await shot(p, "entry", "Trợ lý AI");
  await home(p);
  await p
    .getByRole("button", { name: "Ngăn kéo ảo · 4.200.000đ →", exact: true })
    .click();
  await expect(p.getByText("1.050.000đ", { exact: true })).toBeVisible();
  await shot(p, "drawer", "Ngăn kéo ảo");
  await p.getByRole("button", { name: "Hỏi AI →", exact: true }).click();
  await p
    .getByRole("button", {
      name: "Nhập thêm 8 triệu bánh kẹo Tết được không?",
      exact: true,
    })
    .click();
  await expect(
    p.getByText("Chưa nên nhập đủ 8.000.000đ ngay", { exact: true }),
  ).toBeVisible();
  await shot(p, "ask-buy", "Hỏi AI");
  await p.getByRole("button", { name: "Tìm hiểu thêm", exact: true }).click();
  await p
    .getByRole("button", { name: "Xem thông tin sản phẩm", exact: true })
    .click();
  await expect(
    p.getByRole("heading", { name: "Ví Trả Sau", exact: true }),
  ).toBeVisible();
  await expect(p.getByText("5.000.000đ", { exact: true })).toBeVisible();
  await shot(p, "paylater", "Ví Trả Sau");
  await home(p);
  await more(p, "Lời lỗ tháng");
  await expect(p.getByText(/tiệm lời khoảng 6.300.000đ/)).toBeVisible();
  await shot(p, "profit", "Lời lỗ tháng");
  await home(p);
  await more(p, "Lịch trả nhà cung cấp");
  await expect(p.getByText("Chỉ nhắc chủ tiệm", { exact: true })).toBeVisible();
  await shot(p, "due-alert", "Lịch trả nhà cung cấp");
  await p
    .getByRole("button", { name: "Bật nhắc trước hạn", exact: true })
    .click();
  await expect(
    p.getByText("Thông báo cục bộ chỉ bật trên iPhone trong Expo Go.", {
      exact: true,
    }),
  ).toBeVisible();
  await home(p);
  await more(p, "Tóm tắt tuần");
  await expect(
    p.getByText("550.000đ nên thu trước", { exact: true }),
  ).toBeVisible();
  await shot(p, "weekly", "Tóm tắt tuần");
  await home(p);
  await more(p, "Người dùng chung");
  await expect(p.getByText("Máy của con", { exact: true })).toBeVisible();
  await shot(p, "family", "Người dùng chung");
  await p
    .getByRole("button", { name: "Mời bằng mã hoặc link", exact: true })
    .click();
  await p.getByRole("button", { name: "Tạo mã mời", exact: true }).click();
  await expect(p.getByText(/^\d{6}$/)).toBeVisible();
});

test("chụp sổ: duyệt dòng mờ, bỏ 0đ, nhập; hóa đơn sửa hạn và lưu nhập hàng", async ({
  page: p,
}) => {
  await demo(p);
  // Scanning lives in the "Trợ lý AI" tab.
  await p.getByRole("tab", { name: "Trợ lý AI", exact: true }).click();
  await p.getByRole("button", { name: "Chụp sổ cũ", exact: true }).click();
  await shot(p, "scan-book", "Chụp sổ cũ");
  const picker = p.waitForEvent("filechooser");
  await p.getByRole("button", { name: "Chọn ảnh có sẵn", exact: true }).click();
  await (
    await picker
  ).setFiles(
    path.resolve("../design/canvas/review-shots/new-iPhone-ScanBook.png"),
  );

  await expect(p.getByText("6 dòng đã đọc", { exact: true })).toBeVisible();
  await shot(p, "scan-book-review", "Duyệt trang sổ");
  await p
    .getByRole("button", { name: "Đưa 5 khoản vào sổ", exact: true })
    .click();
  await expect(p.getByRole("alert")).toContainText("đối chiếu");
  await p
    .getByRole("button", {
      name: "Tiệm bánh Ngọt Ngào · 60.000đ · Chữ mờ",
      exact: true,
    })
    .click();
  await p
    .getByRole("button", { name: "Tôi đã đối chiếu với ảnh gốc", exact: true })
    .click();
  await p
    .getByRole("button", { name: "Đưa 5 khoản vào sổ", exact: true })
    .click();
  await expect(p.getByTestId("toast")).toContainText("Đã đưa 5 khoản");
  await closeToast(p);
  await p.getByRole("tab", { name: "Khách", exact: true }).click();
  await expect(p.getByTestId("summary-amount")).toHaveText("1.460.000đ");
  await p.getByRole("tab", { name: "Trợ lý AI", exact: true }).click();
  await p.getByRole("button", { name: "Chụp hóa đơn", exact: true }).click();
  await p.getByRole("button", { name: "Dùng ảnh mẫu", exact: true }).click();
  await expect(p.getByLabel("Tổng tiền", { exact: true })).toHaveValue(
    "850000",
  );
  await shot(p, "scan-invoice", "Chụp hóa đơn");
  await p
    .getByLabel("Hạn trả (YYYY-MM-DD)", { exact: true })
    .fill("2026-12-20");
  await p
    .getByRole("button", { name: "Lưu nhập hàng chịu", exact: true })
    .click();
  await expect(p.getByTestId("toast")).toContainText("Đã đưa 1 khoản");
  await closeToast(p);
  await p.getByRole("tab", { name: "Cần trả", exact: true }).last().click();
  await expect(p.getByTestId("summary-amount")).toHaveText("3.500.000đ");
});

test("tiền về chỉ gạch khi xác nhận; hoàn tác trả về hàng chờ; bỏ khoản CK", async ({
  page: p,
}) => {
  await demo(p);
  await more(p, "Đối chiếu tiền về");
  await expect(p.getByText("GOC PHO TT", { exact: true })).toBeVisible();
  await shot(p, "auto-match", "Đối chiếu tiền về");
  const card = p
    .getByRole("button", { name: "Xác nhận gạch sổ", exact: true })
    .first();
  await card.click();
  await expect(p.getByTestId("toast")).toContainText("Đã xác nhận gạch sổ");
  await p.getByRole("tab", { name: "Khách", exact: true }).click();
  await expect(p.getByTestId("summary-amount")).toHaveText("400.000đ");
  await p.getByRole("button", { name: "Hoàn tác", exact: true }).click();
  await expect(p.getByTestId("summary-amount")).toHaveText("730.000đ");
  await closeToast(p);
  await home(p);
  await more(p, "Đối chiếu tiền về");
  await expect(p.getByText("GOC PHO TT", { exact: true })).toBeVisible();
  await p
    .getByRole("button", { name: "Không phải tiền của khách", exact: true })
    .last()
    .click();
  await expect(p.getByTestId("toast")).toContainText("không phải tiền khách");
  await closeToast(p);
  await expect(
    p.getByText("150.000đ · Nội dung “CK”", { exact: true }),
  ).toHaveCount(0);
  await p.getByRole("button", { name: "Giả lập tiền về", exact: true }).click();
  await p.getByLabel("Số tiền về").fill("220000");
  await p.getByLabel("Nội dung chuyển khoản").fill("SUA XE");
  await p
    .getByRole("button", { name: "Tạo khoản tiền về mẫu", exact: true })
    .click();
  await expect(
    p.getByText("220.000đ · Nội dung “SUA XE”", { exact: true }),
  ).toBeVisible();
});

test("viewer vào sổ bằng mã không có nút ghi; mã lỗi không đổi sổ", async ({
  page: p,
}) => {
  await p.goto("/");
  await p
    .getByRole("button", { name: "Vào sổ bằng mã mời →", exact: true })
    .click();
  await shot(p, "join", "Vào sổ dùng chung");
  await p.getByLabel("Mã mời 6 chữ số").fill("111111");
  await p.getByRole("button", { name: "Vào sổ", exact: true }).click();
  await expect(p.getByRole("alert")).toContainText("Mã không đúng");
  await p.getByLabel("Mã mời 6 chữ số").fill("135790");
  await p.getByRole("button", { name: "Vào sổ", exact: true }).click();
  await expect(
    p.getByRole("heading", { name: "Sổ hôm nay", exact: true }),
  ).toBeVisible();
  await closeToast(p);
  // Viewers keep the AI tab for asking; writing entry points stay hidden.
  await expect(
    p.getByRole("tab", { name: "Trợ lý AI", exact: true }),
  ).toHaveCount(1);
  await expect(
    p.getByRole("button", { name: "Bắt đầu nói", exact: true }),
  ).toHaveCount(0);
  await expect(
    p.getByRole("button", { name: "Chụp sổ hoặc hóa đơn", exact: true }),
  ).toHaveCount(0);
  await more(p, "Người dùng chung");
  await expect(
    p.getByRole("button", { name: "Mời bằng mã hoặc link", exact: true }),
  ).toHaveCount(0);
  await home(p);
  await more(p, "Đối chiếu tiền về");
  await expect(
    p.getByRole("button", { name: "Xác nhận gạch sổ", exact: true }),
  ).toHaveCount(0);
  await expect(
    p.getByRole("button", { name: "Giả lập tiền về", exact: true }),
  ).toHaveCount(0);
});

test("đếm tiền, lưu số liệu tháng và hỏi bằng giọng nói không tạo khoản ghi", async ({
  page: p,
}) => {
  await demo(p);
  await p
    .getByRole("button", { name: "Ngăn kéo ảo · 4.200.000đ →", exact: true })
    .click();
  await p.getByRole("button", { name: "Nhập nhanh", exact: true }).click();
  await p
    .getByRole("button", { name: "Đếm tiền theo mệnh giá", exact: true })
    .click();
  await p.getByLabel("Số tờ 500.000đ", { exact: true }).fill("3");
  await p.getByLabel("Số tờ 100.000đ", { exact: true }).fill("3");
  await p
    .getByRole("button", { name: "Dùng tổng tiền đếm được", exact: true })
    .click();
  await expect(p.getByLabel("Tiền mặt", { exact: true })).toHaveValue(
    "1800000",
  );
  await p.getByLabel("Trong tài khoản", { exact: true }).fill("2400000");
  await p
    .getByRole("button", { name: "Lưu tiền đang có", exact: true })
    .click();
  await expect(p.getByTestId("toast")).toContainText("Đã cập nhật tiền");
  await closeToast(p);
  await home(p);
  await more(p, "Lời lỗ tháng");
  await p
    .getByRole("button", { name: "Nhập số liệu tháng", exact: true })
    .click();
  await p.getByLabel("Doanh thu", { exact: true }).fill("62500000");
  await p.getByLabel("Giá vốn", { exact: true }).fill("53000000");
  await p.getByLabel("Chi phí cửa hàng", { exact: true }).fill("3100000");
  await p
    .getByRole("button", { name: "Lưu số liệu tháng", exact: true })
    .click();
  await expect(p.getByText(/tiệm lời khoảng 6.400.000đ/)).toBeVisible();
  await closeToast(p);
  await home(p);
  await p.getByRole("button", { name: "Hỏi AI →", exact: true }).click();
  await p
    .getByRole("button", { name: "Hỏi bằng giọng nói", exact: true })
    .click();
  await p.getByRole("button", { name: "Nói xong · Hỏi", exact: true }).click();
  await expect(
    p.getByRole("heading", { name: "Hỏi AI", exact: true }),
  ).toBeVisible();
  await expect(
    p.getByText("Chưa nên nhập đủ 8.000.000đ ngay", { exact: true }),
  ).toBeVisible();
  await p.getByRole("button", { name: "Cuộc hỏi mới", exact: true }).click();
  await expect(
    p.getByText("Chưa nên nhập đủ 8.000.000đ ngay", { exact: true }),
  ).toHaveCount(0);
  await p.getByRole("tab", { name: "Khách", exact: true }).click();
  await expect(p.getByTestId("summary-amount")).toHaveText("730.000đ");
});
