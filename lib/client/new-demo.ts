import { auth } from "./auth";
import { api } from "./api";
import type { DemoSeedResponse } from "@/lib/contracts";

let pending: Promise<DemoSeedResponse> | null = null;
export function openNewDemoLedger(): Promise<DemoSeedResponse> {
  if (process.env.NODE_ENV === "production")
    return Promise.reject(new Error("Mở sổ mẫu mới chỉ dùng trong dev."));
  if (process.env.NEXT_PUBLIC_MOCK === "1")
    return Promise.reject(
      new Error("Mở sổ mẫu mới cần kết nối Supabase thật."),
    );
  if (pending) return pending;
  pending = (async () => {
    const client = auth();
    const signedOut = await client.auth.signOut({ scope: "local" });
    if (signedOut.error) throw signedOut.error;
    const anonymous = await client.auth.signInAnonymously();
    if (anonymous.error) throw anonymous.error;
    if (!anonymous.data.session)
      throw new Error("Chưa mở được phiên ẩn danh mới.");
    return api.seedDemo();
  })().finally(() => {
    pending = null;
  });
  return pending;
}
