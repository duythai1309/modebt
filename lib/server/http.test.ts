import { expect, it } from "vitest";
import { z } from "zod";
import { HttpError, route } from "./http";
it("maps validation, auth and opaque internal errors", async () => {
  for (const [err, status] of [
    [new HttpError(401, "Cần đăng nhập"), 401],
    [new Error("secret key"), 500],
  ] as const) {
    const response = await route(async () => {
      throw err;
    })();
    expect(response.status).toBe(status);
    expect(JSON.stringify(await response.json())).not.toContain("secret key");
  }
  expect((await route(async () => z.string().parse(3))()).status).toBe(400);
});
