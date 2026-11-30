import { test, expect, type Page } from "@playwright/test";
async function demo(p: Page) {
  await p.goto("/");
  await p
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(
    p.getByRole("heading", { name: "Sổ hôm nay", exact: true }),
  ).toBeVisible();
}
async function more(p: Page, name: string) {
  await p.getByRole("tab", { name: "Hôm nay", exact: true }).click();
  if (name === "Ngăn kéo ảo") {
    await p.getByRole("button", { name: /^Ngăn kéo ảo ·/ }).click();
  } else {
    await p.getByRole("button", { name: "Xem thêm trong sổ", exact: true }).click();
    await p.getByRole("button", { name: name + " →", exact: true }).first().click();
  }
}
async function shot(p: Page, name: string) {
  await p.evaluate(() => document.fonts.ready);
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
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
        .map((n) => n.textContent),
    );
  expect(small).toEqual([]);
  expect(await p.locator("body").innerText()).not.toMatch(
    /nợ|khoản vay|cấp vốn|duyệt|Đang cập nhật|CHỖ TRỐNG/iu,
  );
  await p.screenshot({
    path: `../docs/screens/iphone-r5-${name}.png`,
    animations: "disabled",
  });
}
test("Ví Trả Sau giữ ngữ cảnh nhập hàng, hộp thông tin, trang sản phẩm và ẩn trong phiên", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await demo(p);
  await p.getByRole("button", { name: "Hỏi AI →", exact: true }).click();
  await p
    .getByRole("button", {
      name: "Nhập thêm 8 triệu bánh kẹo Tết được không?",
      exact: true,
    })
    .click();
  const first = p.getByTestId("chat-answer-1").getByTestId("offer-paylater");
  await expect(first).toContainText("5.000.000đ");
  await first
    .getByText("Gợi ý từ MoMo", { exact: true })
    .scrollIntoViewIfNeeded();
  await shot(p, "paylater-chat");
  await first
    .getByRole("button", { name: "Tìm hiểu thêm", exact: true })
    .click();
  await expect(
    p.getByRole("button", { name: "Xem thông tin sản phẩm", exact: true }),
  ).toBeVisible();
  await shot(p, "offer-dialog");
  await p.getByRole("button", { name: "Đóng", exact: true }).click();
  await p
    .getByRole("button", {
      name: "Nếu tôi vẫn muốn nhập hàng thì sao",
      exact: true,
    })
    .click();
  const followup = p.getByTestId("chat-answer-2").getByTestId("offer-paylater");
  await expect(followup).toContainText("5.000.000đ");
  await followup
    .getByText("Gợi ý từ MoMo", { exact: true })
    .scrollIntoViewIfNeeded();
  await shot(p, "followup");
  await followup
    .getByRole("button", { name: "Tìm hiểu thêm", exact: true })
    .click();
  await p
    .getByRole("button", { name: "Xem thông tin sản phẩm", exact: true })
    .click();
  await expect(
    p.getByRole("heading", { name: "Ví Trả Sau", exact: true }),
  ).toBeVisible();
  await shot(p, "product");
  await p.getByRole("button", { name: "Để sau", exact: true }).click();
  await expect(
    p.getByRole("heading", { name: "Hỏi AI", exact: true }),
  ).toBeVisible();
  await expect(p.getByTestId("offer-paylater")).toHaveCount(0);
  await p.getByRole("tab", { name: "Hôm nay", exact: true }).click();
  await p.getByRole("button", { name: "Hỏi AI →", exact: true }).click();
  await expect(p.getByTestId("offer-paylater")).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("Túi Thần Tài chỉ hiện khi đủ tiền dư, ở ngăn kéo, lời lỗ và hội thoại; 390/1440px", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await demo(p);
  await more(p, "Ngăn kéo ảo");
  await expect(
    p.getByText("Chưa có gợi ý phù hợp lúc này.", { exact: true }),
  ).toBeVisible();
  await p.getByRole("button", { name: "Nhập nhanh", exact: true }).click();
  await p.getByLabel("Tiền mặt", { exact: true }).fill("4000000");
  await p.getByLabel("Trong tài khoản", { exact: true }).fill("2000000");
  await p
    .getByRole("button", { name: "Lưu tiền đang có", exact: true })
    .click();
  await p.getByRole("button", { name: "Đóng thông báo", exact: true }).click();
  const savings = p.getByTestId("offer-savings");
  await expect(savings).toContainText("2.100.000đ");
  await savings
    .getByText("Gợi ý từ MoMo", { exact: true })
    .scrollIntoViewIfNeeded();
  await shot(p, "savings-drawer");
  await more(p, "Lời lỗ tháng");
  await expect(savings).toContainText("Túi Thần Tài");
  await savings
    .getByText("Gợi ý từ MoMo", { exact: true })
    .scrollIntoViewIfNeeded();
  await shot(p, "savings-profit");
  await p.getByRole("tab", { name: "Hôm nay", exact: true }).click();
  await p.getByRole("button", { name: "Hỏi AI →", exact: true }).click();
  await p.getByLabel("Câu hỏi cho AI").fill("Tiền dư trong ngăn kéo?");
  await p.getByRole("button", { name: "Gửi câu hỏi", exact: true }).click();
  await expect(savings).toContainText("2.100.000đ");
  await savings
    .getByText("Gợi ý từ MoMo", { exact: true })
    .scrollIntoViewIfNeeded();
  await shot(p, "savings-chat");
  await p.setViewportSize({ width: 1440, height: 900 });
  await savings
    .getByText("Gợi ý từ MoMo", { exact: true })
    .scrollIntoViewIfNeeded();
  await shot(p, "wide");
  await savings.getByRole("button", { name: "Để sau", exact: true }).click();
  await more(p, "Ngăn kéo ảo");
  await expect(savings).toHaveCount(0);
  expect(errors).toEqual([]);
});
