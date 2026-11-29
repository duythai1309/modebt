import { expect, it, vi } from "vitest";
it("mock incoming produces a new list after simulation and supports confirmation", async () => {
  vi.stubEnv("NEXT_PUBLIC_MOCK", "1");
  const { mock } = await import("./mock");
  const { round3 } = await import("./round3");
  await mock.seedDemo();
  const before = await round3.incoming();
  const payment = await round3.simulate();
  const after = await round3.incoming();
  expect(after).not.toBe(before);
  expect(after).toHaveLength(before.length + 1);
  const customer = (await mock.listCustomers()).find(
    (c) => c.name === "Quán cà phê Góc Phố",
  )!;
  const result = await round3.confirm(payment.id, customer.id);
  expect(result.entry?.kind).toBe("payment");
  expect(result.incoming.status).toBe("matched");
  vi.unstubAllEnvs();
});
