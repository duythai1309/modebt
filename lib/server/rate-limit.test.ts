import { expect, it } from "vitest";
import { createRateLimit } from "./rate-limit";
it("limits each user independently and resets expired windows", () => {
  const check = createRateLimit(30, 3600000);
  for (let i = 0; i < 30; i++) check("a", 0);
  expect(() => check("a", 1)).toThrow();
  expect(() => check("b", 1)).not.toThrow();
  expect(() => check("a", 3600000)).not.toThrow();
});
