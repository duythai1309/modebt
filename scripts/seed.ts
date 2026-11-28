// Manual only: npx tsx --env-file=.env.local scripts/seed.ts <owner-email>
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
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
  if (existing && existing.name !== "Tạp hóa Cô Ba")
    throw new Error("Từ chối ghi đè tiệm không phải tiệm mẫu");
  const shop = dbRow(
    await admin
      .from("shops")
      .upsert(
        {
          owner_id: ownerId,
          name: "Tạp hóa Cô Ba",
          bank_bin: "970422",
          bank_account: "0123456789",
          bank_account_name: "NGUYEN THI BA",
        },
        { onConflict: "owner_id" },
      )
      .select("id")
      .single(),
  );
  dbResult(await admin.rpc("reset_seed_shop", { sid: shop.id }));
  const now = Date.now();
  const ago = (days: number) => new Date(now - days * 86400000).toISOString();
  const fixtures = [
    {
      name: "Chị Lan",
      credits: [[20, 80000]],
      payments: [[3, 10000]],
      missed: 1,
    },
    {
      name: "Anh Tuấn",
      credits: [
        [45, 100000],
        [20, 50000],
        [12, 40000],
        [5, 30000],
      ],
      payments: [],
      missed: 2,
    },
    { name: "Cô Hoa", credits: [[2, 60000]], payments: [], missed: 0 },
    {
      name: "Em Minh",
      credits: [[5, 50000]],
      payments: [[1, 50000]],
      missed: 0,
    },
    {
      name: "Chú Bảy",
      credits: [
        [50, 200000],
        [20, 40000],
        [12, 40000],
        [4, 50000],
      ],
      payments: [],
      missed: 2,
    },
    {
      name: "Bác Năm",
      credits: [[4, 120000]],
      payments: [[1, 70000]],
      missed: 0,
    },
  ];
  let shareToken = "";
  for (const f of fixtures) {
    const c = dbRow(
      await admin
        .from("customers")
        .insert({
          shop_id: shop.id,
          name: f.name,
          name_search:
            normalizeVi(stripHonorific(f.name)) + " " + normalizeVi(f.name),
          note: "Dữ liệu mẫu",
        })
        .select("id")
        .single(),
    );
    const rows = [
      ...f.credits.map(([day, amount]) => ({
        kind: "credit",
        amount,
        occurred_at: ago(day),
      })),
      ...f.payments.map(([day, amount]) => ({
        kind: "payment",
        amount,
        occurred_at: ago(day),
      })),
    ];
    dbResult(
      await admin
        .from("entries")
        .insert(
          rows.map((r) => ({
            ...r,
            shop_id: shop.id,
            customer_id: c.id,
            created_by: ownerId,
            source: "manual",
            items: [],
          })),
        ),
    );
    if (f.missed)
      dbResult(
        await admin
          .from("promises")
          .insert(
            Array.from({ length: f.missed }, () => ({
              shop_id: shop.id,
              customer_id: c.id,
              amount: 20000,
              due_date: ago(2).slice(0, 10),
              status: "missed",
            })),
          ),
      );
    if (f.name === "Chị Lan") {
      shareToken = randomBytes(18).toString("base64url");
      dbResult(
        await admin
          .from("share_links")
          .insert({ shop_id: shop.id, customer_id: c.id, token: shareToken }),
      );
    }
  }
  console.log(`Đã tạo 6 khách mẫu. Link mẫu: /s/${shareToken}`);
}
main().catch(() => {
  console.error(
    "Seed thất bại. Kiểm tra cấu hình, email và tiệm mẫu trước khi chạy lại.",
  );
  process.exitCode = 1;
});
