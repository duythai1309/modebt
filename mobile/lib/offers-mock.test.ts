import { expect, it } from "vitest";
import { mockFinanceOffers } from "./offers-mock";
import { createMobileMock } from "./mock";
const now = () => new Date("2026-11-30T05:00:00Z");
async function fixture() {
  const m = createMobileMock(now);
  await m.seedDemo();
  return {
    m,
    cash: await m.getCash(),
    profit: await m.getProfit(),
    buy: await m.askBuy({ question: "Nhập 8 triệu bánh kẹo" }),
  };
}
it("sample purchase offers Ví Trả Sau for exactly the 5m remaining after suggested 3m", async () => {
  const { cash, profit, buy } = await fixture();
  expect(mockFinanceOffers(cash, profit, buy)).toMatchObject([
    { id: "paylater", provider: "MoMo", amount: 5000000 },
  ]);
});
it.each([null, 0, -1, 2499999])(
  "does not suggest paylater with insufficient/unknown monthly profit %s",
  async (p) => {
    const { cash, profit, buy } = await fixture();
    expect(
      mockFinanceOffers(cash, { ...profit, profit: p }, buy).some(
        (o) => o.id === "paylater",
      ),
    ).toBe(false);
  },
);
it("allows the 2x profit boundary, never offers when cash already covers the purchase", async () => {
  const { cash, profit, buy } = await fixture();
  expect(
    mockFinanceOffers(cash, { ...profit, profit: 2500000 }, buy)[0]?.id,
  ).toBe("paylater");
  expect(
    mockFinanceOffers({ ...cash, total: 20000000 }, profit, buy).some(
      (o) => o.id === "paylater",
    ),
  ).toBe(false);
});
it("without a question, paylater is only for a 7-day supplier deficit and positive profit", async () => {
  const { cash, profit } = await fixture();
  expect(mockFinanceOffers(cash, profit).some((o) => o.id === "paylater")).toBe(
    false,
  );
  expect(mockFinanceOffers({ ...cash, total: 1000000 }, profit)).toMatchObject([
    { id: "paylater", amount: 450000 },
  ]);
  expect(
    mockFinanceOffers({ ...cash, total: 1000000 }, { ...profit, profit: null }),
  ).toEqual([]);
});
it("savings subtracts all supplier reserve and 20% capital; threshold inclusive and rounded down", async () => {
  const { cash, profit } = await fixture();
  const c = { ...cash, total: 5000000, reserveForSuppliers: 3000000 };
  expect(mockFinanceOffers(c, profit)).toMatchObject([
    { id: "savings", amount: 1000000 },
  ]);
  expect(
    mockFinanceOffers({ ...c, reserveForSuppliers: 3000001 }, profit),
  ).toEqual([]);
  expect(
    mockFinanceOffers({ ...c, reserveForSuppliers: 2899999 }, profit)[0].amount,
  ).toBe(1100000);
});
it("missing cash produces no offer; never substitutes customer promises for real money", async () => {
  const { cash, profit, buy } = await fixture();
  expect(mockFinanceOffers({ ...cash, updatedAt: null }, profit, buy)).toEqual(
    [],
  );
});
it("GET offers and chat reflect changed store data and keep savings out of stock replies", async () => {
  const { m } = await fixture();
  expect(await m.getOffers()).toEqual([]); // 4.2m - 2.65m reserve - 0.84m buffer < 1m.
  await m.updateCash({ cash: 4000000, bank: 2000000 });
  expect(await m.getOffers()).toMatchObject([
    { id: "savings", amount: 2100000 },
  ]);
  const reply = await m.chat({
    messages: [{ role: "user", content: "Tiền dư trong ngăn kéo?" }],
  });
  expect(reply.offers).toMatchObject([{ id: "savings", amount: 2100000 }]);
  const stock = await m.chat({
    messages: [{ role: "user", content: "Nhập 8 triệu" }],
  });
  expect(stock.offers.every((o) => o.id === "paylater")).toBe(true);
  for (const offer of [...reply.offers, ...stock.offers]) {
    expect(offer.note).toContain("MoMo và đối tác");
    expect(JSON.stringify(offer)).not.toMatch(/nợ|khoản vay|cấp vốn|duyệt/iu);
  }
});
