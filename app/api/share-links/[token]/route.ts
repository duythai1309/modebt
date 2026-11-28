import { requireShop } from "@/lib/server/auth";
import { route, dbResult } from "@/lib/server/http";
import { z } from "zod";
import { HttpError } from "@/lib/server/http";
export const DELETE = route(
  async (
    _request: Request,
    { params }: { params: Promise<{ token: string }> },
  ) => {
    const ctx = await requireShop();
    const token = z
      .string()
      .regex(/^[A-Za-z0-9_-]{24,}$/)
      .parse((await params).token);
    const row = dbResult(
      await ctx.supabase
        .from("share_links")
        .select("id")
        .eq("shop_id", ctx.shop.id)
        .eq("token", token)
        .maybeSingle(),
    );
    if (!row) throw new HttpError(404, "Không tìm thấy link");
    dbResult(
      await ctx.supabase
        .from("share_links")
        .update({ revoked_at: new Date().toISOString() })
        .eq("shop_id", ctx.shop.id)
        .eq("token", token)
        .is("revoked_at", null),
    );
    return { ok: true };
  },
);
