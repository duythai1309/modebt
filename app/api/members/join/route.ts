import { JoinShop } from "@/lib/contracts";
import { createClient } from "@/lib/server/supabase";
import { requireShop } from "@/lib/server/auth";
import { route, dbResult, HttpError } from "@/lib/server/http";
import { member } from "../route";
export const POST = route(async (request: Request) => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new HttpError(401);
  const { code } = JoinShop.parse(await request.json());
  dbResult(await supabase.rpc("join_shop", { code }));
  const ctx = await requireShop();
  const row = dbResult(
    await supabase
      .from("shop_members")
      .select("*")
      .eq("user_id", user.id)
      .single(),
  );
  return { shop: ctx.shop, me: member(row) };
});
