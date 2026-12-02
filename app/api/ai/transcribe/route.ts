import { requireShop } from "@/lib/server/auth";
import { HttpError, route, dbResult } from "@/lib/server/http";
import { transcribe } from "@/lib/server/ai/transcribe";

import { limitTranscription } from "@/lib/server/rate-limit";

export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  const { userId } = ctx;
  limitTranscription(userId);
  // Reject known oversized requests before buffering multipart data.
  if (Number(request.headers.get("content-length")) > 4 * 1024 * 1024 + 65536)
    throw new HttpError(413, "Tệp âm thanh tối đa 4 MB");
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new HttpError(400, "Vui lòng gửi tệp âm thanh dạng multipart");
  }
  const names =
    dbResult(
      await ctx.supabase
        .from("customers")
        .select("name")
        .eq("shop_id", ctx.shop.id)
        .is("archived_at", null)
        .order("created_at", { ascending: false })
        .limit(50),
    ) ?? [];
  return transcribe(
    form.get("audio"),
    undefined,
    names.map((p) => String(p.name)),
  );
});
