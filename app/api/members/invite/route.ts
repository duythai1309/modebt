import { randomInt } from "node:crypto";
import { CreateInvite } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { route, dbResult, HttpError } from "@/lib/server/http";
import { appBaseUrl } from "@/lib/server/app-url";
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  if (ctx.role !== "owner") throw new HttpError(403);
  const body = CreateInvite.parse(await request.json());
  const expiresAt = new Date(Date.now() + 86400000).toISOString();
  for (let i = 0; i < 5; i++) {
    const code = String(randomInt(0, 1000000)).padStart(6, "0");
    const result = await ctx.supabase
      .from("shop_invites")
      .insert({ code, shop_id: ctx.shop.id, ...body, expires_at: expiresAt });
    if (result.error?.code === "23505") continue;
    dbResult(result);
    return {
      code,
      url: new URL("/join?code=" + code, appBaseUrl()).toString(),
      ...body,
      expiresAt,
    };
  }
  throw new HttpError(503, "Vui lòng tạo mã lại");
});
