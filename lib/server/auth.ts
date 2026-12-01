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
  const membership = dbResult(
    await supabase
      .from("shop_members")
      .select(
        "shop_id, role, shops!inner(id,name,bank_bin,bank_account,bank_account_name)",
      )
      .eq("user_id", user.id)
      .maybeSingle<{
        shop_id: string;
        role: "owner" | "editor" | "viewer";
        shops: Record<string, unknown>;
      }>(),
  );
  if (membership?.shop_id) {
    return {
      supabase,
      userId: user.id,
      shop: toShop(membership.shops),
      role: membership.role,
    };
  }
  let row = dbResult(
    await supabase
      .from("shops")
      .select("*")
      .eq("owner_id", user.id)
      .maybeSingle(),
  );
  if (!row) {
    // Parallel first requests race to create the shop. The loser is rejected by RLS
    // (the winner's membership already exists), so ignore that and read the shop back.
    const created = await supabase
      .from("shops")
      .upsert(
        { owner_id: user.id },
        { onConflict: "owner_id", ignoreDuplicates: true },
      );
    if (
      created.error &&
      created.error.code !== "42501" &&
      created.error.code !== "23505"
    )
      dbResult(created);
    row = dbResult(
      await supabase.from("shops").select("*").eq("owner_id", user.id).single(),
    );
  }
  return {
    supabase,
    userId: user.id,
    shop: toShop(row),
    role: "owner" as const,
  };
}
