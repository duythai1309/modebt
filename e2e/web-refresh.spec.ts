import { expect, test } from "@playwright/test";
import { createMock, SME_IDS } from "../lib/client/mock";

declare global {
  interface Window {
    ledgerCall(name: string, args: unknown[]): Promise<unknown>;
  }
}

test("a returning tab reads the balance saved in another browser context", async ({
  browser,
  baseURL,
  page,
}) => {
  const backend = createMock();
  await backend.seedDemo();
  const writer = await browser.newContext({ baseURL });
  const readStarted = Promise.withResolvers<void>();
  const releaseRead = Promise.withResolvers<void>();
  let delayReader = false;
  try {
    const other = await writer.newPage();
    for (const client of [page, other]) {
      // All ledger calls from both windows go to the same in-memory backend.
      await client.exposeBinding(
        "ledgerCall",
        async (_, name: keyof typeof backend, args: unknown[]) => {
          if (client === page && delayReader && name === "getCustomer") {
            readStarted.resolve();
            await releaseRead.promise;
          }
          return Reflect.apply(backend[name], backend, args);
        },
      );
      await client.addInitScript(() => {
        window.__modebtMockApi = new Proxy({} as typeof backend, {
          get:
            (_, name: string) =>
            (...args: unknown[]) =>
              window.ledgerCall(name, args),
        });
      });
      await client.goto("/customers/" + SME_IDS.riceShop);
      await expect(
        client.getByTestId("party-balance").filter({ visible: true }),
      ).toHaveText("70.000đ");
    }
    await other.bringToFront();
    await other
      .getByTestId("party-detail")
      .filter({ visible: true })
      .getByRole("button", { name: "Ghi thêm nợ", exact: true })
      .click();
    await other.getByLabel("Số tiền", { exact: true }).fill("85k");
    await other.getByTestId("entry-save").click();
    await expect(
      other.getByTestId("party-balance").filter({ visible: true }),
    ).toHaveText("155.000đ");
    const balance = page.getByTestId("party-balance").filter({ visible: true });
    await expect(balance).toHaveText("70.000đ");
    delayReader = true;
    await page.bringToFront();
    // Headless Chrome may keep both contexts visible. Deliver the foreground event explicitly.
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await readStarted.promise;
    await expect(balance).toHaveText("70.000đ");
    releaseRead.resolve();
    await expect(balance).toHaveText("155.000đ");
  } finally {
    releaseRead.resolve();
    await writer.close();
  }
});
