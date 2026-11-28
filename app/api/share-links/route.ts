import { requireShop } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { z } from "zod";
import { getShareLink, idSchema } from "@/lib/server/store";
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  const { customerId } = z
    .object({ customerId: idSchema })
    .parse(await request.json());
  return getShareLink(ctx, customerId);
});
