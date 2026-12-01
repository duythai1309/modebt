import { requireShop } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { loadDashboard } from "@/lib/server/dashboard";
export const GET = route(
  async () => (await loadDashboard(await requireShop())).reports,
);
