import { createClient } from "./supabase";
import { HttpError, dbResult } from "./http";
import { toShop } from "./rows";
export async function requireShop() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) throw new HttpError(401, "Vui lòng đăng nhập");
  let row = dbResult(
    await supabase
      .from("shops")
      .select("*")
      .eq("owner_id", user.id)
      .maybeSingle(),
  );
  if (!row) {
    dbResult(
      await supabase
        .from("shops")
        .upsert(
          { owner_id: user.id },
          { onConflict: "owner_id", ignoreDuplicates: true },
        ),
    );
    row = dbResult(
      await supabase.from("shops").select("*").eq("owner_id", user.id).single(),
    );
  }
  return { supabase, userId: user.id, shop: toShop(row) };
}
