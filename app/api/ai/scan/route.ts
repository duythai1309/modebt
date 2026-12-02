import { ScanKind } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { rowsFor } from "@/lib/server/store";
import { createRateLimit } from "@/lib/server/rate-limit";
import { imageFile, scanVision } from "@/lib/server/ai/vision";
const limit = createRateLimit(20, 3600000);
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  limit(ctx.userId);
  const form = await request.formData();
  ScanKind.parse(form.get("kind"));
  const image = imageFile(form.get("image"));
  const parties = (await rowsFor(ctx.supabase, "customers", ctx.shop.id)).map(
    (p) => ({ id: String(p.id), name: String(p.name), role: String(p.role) }),
  );
  return scanVision(image, ctx.shop, parties);
});
