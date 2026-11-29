import { requireShop } from "@/lib/server/auth";
import { route, dbResult } from "@/lib/server/http";
export function member(r: Record<string, unknown>) {
  return {
    id: r.id,
    userId: r.user_id,
    label: r.label,
    role: r.role,
    joinedAt: r.joined_at,
    lastSeenAt: r.last_seen_at,
  };
}
export const GET = route(async () => {
  const ctx = await requireShop();
  const rows =
    dbResult(
      await ctx.supabase
        .from("shop_members")
        .select("*")
        .eq("shop_id", ctx.shop.id),
    ) ?? [];
  return {
    me: member(rows.find((r) => r.user_id === ctx.userId)!),
    members: rows.map(member),
  };
});
