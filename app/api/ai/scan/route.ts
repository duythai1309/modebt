import { ScanKind } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { route, HttpError } from "@/lib/server/http";
import { rowsFor } from "@/lib/server/store";
import { createRateLimit } from "@/lib/server/rate-limit";
import { imageFile, scanVision } from "@/lib/server/ai/vision";
const limit = createRateLimit(20, 3600000);
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  limit(ctx.userId);
  if (Number(request.headers.get("content-length")) > 8 * 1024 * 1024 + 65536)
    throw new HttpError(413, "Ảnh tối đa 8 MB");
  const form = await request.formData();
  ScanKind.parse(form.get("kind"));
  const image = imageFile(form.get("image"));
  const parties = (await rowsFor(ctx.supabase, "customers", ctx.shop.id)).map(
    (p) => ({ id: String(p.id), name: String(p.name), role: String(p.role) }),
  );
  return scanVision(image, ctx.shop, parties);
});
