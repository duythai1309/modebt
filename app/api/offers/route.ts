import { finance } from "@/lib/server/finance";
import { financeOffers } from "@/lib/core/offers";
import { route } from "@/lib/server/http";
export const GET = route(async () => {
  const f = await finance();
  return financeOffers({ cash: f.cash, profit: f.monthly });
});
