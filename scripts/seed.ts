// Manual only: npx tsx --env-file=.env.local scripts/seed.ts <owner-email>
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { demoCustomers, DEMO_SHOP } from "../lib/server/demo-data";
import { normalizeVi, stripHonorific } from "../lib/core/vi";
import { dbResult, dbRow } from "../lib/server/http";
async function main() {
  const email = process.argv[2];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!email || !url || !key)
    throw new Error("Cần email chủ tiệm và biến môi trường Supabase");
  const admin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let ownerId: string | undefined;
  for (let page = 1; !ownerId; page++) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: 100,
    });
    if (error) throw new Error("Không tra cứu được người dùng");
    ownerId = data.users.find(
      (u) => u.email?.toLowerCase() === email.toLowerCase(),
    )?.id;
    if (data.users.length < 100 && !ownerId)
      throw new Error("Không tìm thấy người dùng");
  }
  const existing = dbResult(
    await admin
      .from("shops")
      .select("id,name")
      .eq("owner_id", ownerId)
      .maybeSingle(),
  );
  if (existing && !["Tạp hóa Cô Ba", DEMO_SHOP.name].includes(existing.name))
    throw new Error("Từ chối ghi đè tiệm không phải tiệm mẫu");
  const shop = dbRow(
    await admin
      .from("shops")
      .upsert(
        {
          owner_id: ownerId,
          name: DEMO_SHOP.name,
          bank_bin: DEMO_SHOP.bankBin,
          bank_account: DEMO_SHOP.bankAccount,
          bank_account_name: DEMO_SHOP.bankAccountName,
        },
        { onConflict: "owner_id" },
      )
      .select("id")
      .single(),
  );
  dbResult(await admin.rpc("reset_seed_shop", { sid: shop.id }));
  let shareToken = "";
  for (const f of demoCustomers(new Date())) {
    const c = dbRow(
      await admin
        .from("customers")
        .insert({
          shop_id: shop.id,
          role: f.role,
          name: f.name,
          name_search:
            normalizeVi(stripHonorific(f.name)) + " " + normalizeVi(f.name),
          note: "Dữ liệu mẫu",
        })
        .select("id")
        .single(),
    );
    dbResult(
      await admin.from("entries").insert(
        f.entries.map((e) => ({
          shop_id: shop.id,
          customer_id: c.id,
          created_by: ownerId,
          kind: e.kind,
          due_date: e.dueDate,
          amount: e.amount,
          occurred_at: e.occurredAt,
          items: e.items,
          source: e.source,
          note: e.note,
        })),
      ),
    );
    if (f.promises.length)
      dbResult(
        await admin.from("promises").insert(
          f.promises.map((p) => ({
            shop_id: shop.id,
            customer_id: c.id,
            amount: p.amount,
            due_date: p.dueDate,
            status: p.status,
          })),
        ),
      );
    if (f.name === "Quán cơm Bình Dân") {
      shareToken = randomBytes(18).toString("base64url");
      dbResult(
        await admin
          .from("share_links")
          .insert({ shop_id: shop.id, customer_id: c.id, token: shareToken }),
      );
    }
  }
  console.log(
    `Đã tạo 6 khách và 4 nhà cung cấp mẫu. Link mẫu: /s/${shareToken}`,
  );
}
main().catch(() => {
  console.error(
    "Seed thất bại. Kiểm tra cấu hình, email và tiệm mẫu trước khi chạy lại.",
  );
  process.exitCode = 1;
});
