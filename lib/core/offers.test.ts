import { expect, it } from "vitest";
import { financeOffers } from "./offers";
import { drawer, profit, askBuy } from "./finance";
const monthly = profit(
  "2026-11",
  { revenue: 62400000, cogs: 53000000, expenses: 3100000 },
  null,
);
const cash = drawer(1800000, 2400000, 2650000, 1450000, 0.1, "2026-11-30");
it("offers the sample purchase shortfall of five million", () => {
  const offers = financeOffers({
    cash,
    profit: monthly,
    askBuy: askBuy("nhập 8 triệu", cash.total, 1450000, 730000, []),
  });
  expect(offers).toHaveLength(1);
  expect(offers[0]).toMatchObject({
    id: "paylater",
    name: "Ví Trả Sau",
    amount: 5000000,
    provider: "MoMo",
  });
});
it("requires positive known profit and limits the shortfall to twice profit", () => {
  const buying = askBuy("nhập 8 triệu", cash.total, 1450000, 730000, []);
  for (const earnings of [null, 0, -1, 2499999])
    expect(
      financeOffers({
        cash,
        profit: { ...monthly, profit: earnings },
        askBuy: buying,
      }),
    ).toEqual([]);
  expect(
    financeOffers({
      cash,
      profit: { ...monthly, profit: 2500000 },
      askBuy: buying,
    })[0].amount,
  ).toBe(5000000);
  expect(
    financeOffers({
      cash,
      profit: monthly,
      askBuy: askBuy("nhập 500k", cash.total, 1450000, 730000, []),
    }),
  ).toEqual([]);
});
it("only offers overview paylater for an actual seven-day cash shortage", () => {
  expect(financeOffers({ cash, profit: monthly })).toEqual([]);
  expect(
    financeOffers({
      cash: {
        ...cash,
        total: 1000000,
        cash: 1000000,
        bank: 0,
        reserveForSuppliers: 1000000,
      },
      profit: monthly,
    })[0],
  ).toMatchObject({ id: "paylater", amount: 450000 });
  expect(
    financeOffers({
      cash: { ...cash, total: 1450000, reserveForSuppliers: 1450000 },
      profit: monthly,
    }),
  ).toEqual([]);
});
it("reserves supplier funds plus 20 percent capital before offering idle cash", () => {
  const ample = { ...cash, total: 5000000, reserveForSuppliers: 2650000 };
  expect(financeOffers({ cash: ample, profit: monthly })[0]).toMatchObject({
    id: "savings",
    amount: 1300000,
    name: "Túi Thần Tài",
  });
  expect(
    financeOffers({
      cash: { ...cash, total: 5000000, reserveForSuppliers: 3000000 },
      profit: monthly,
    })[0].amount,
  ).toBe(1000000);
  expect(
    financeOffers({
      cash: { ...cash, total: 5000000, reserveForSuppliers: 3000001 },
      profit: monthly,
    }),
  ).toEqual([]);
});
it("always includes the terms note without invented rates or limits", () => {
  for (const offer of financeOffers({
    cash: { ...cash, total: 6000000 },
    profit: monthly,
  })) {
    expect(offer.note).toContain("MoMo và đối tác");
    expect(offer.note).not.toMatch(/\d|%/);
  }
});

it("keeps an unreadable purchase amount separate from overview offers", () => {
  const shortCash = { ...cash, total: 1000000, reserveForSuppliers: 1000000 };
  expect(
    financeOffers({
      cash: shortCash,
      profit: monthly,
      askBuy: askBuy("nhập hàng", 1000000, 1450000, 730000, []),
    }),
  ).toEqual([]);
  expect(
    financeOffers({ cash: shortCash, profit: { ...monthly, profit: null } }),
  ).toEqual([]);
  expect(
    financeOffers({
      cash: { ...cash, total: 6000000 },
      profit: { ...monthly, profit: null },
    })[0].id,
  ).toBe("savings");
});
