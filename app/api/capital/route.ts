import { UpdateCapital } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { loadCapital, saveCapital } from "@/lib/server/capital";
import { loadDashboard } from "@/lib/server/dashboard";
import { HttpError, route } from "@/lib/server/http";

async function summary(ctx: Awaited<ReturnType<typeof requireShop>>) {
  return loadCapital(ctx, (await loadDashboard(ctx)).reports);
}
export const GET = route(async () => summary(await requireShop()));
export const PUT = route(async (request: Request) => {
  const ctx = await requireShop();
  if (ctx.role === "viewer")
    throw new HttpError(403, "Anh/chị chỉ có quyền xem sổ");
  await saveCapital(ctx, UpdateCapital.parse(await request.json()));
  return summary(ctx);
});
