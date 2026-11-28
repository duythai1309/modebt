import { requireShop } from "@/lib/server/auth";
import { route, dbRow, HttpError } from "@/lib/server/http";
import { UpdateCustomer } from "@/lib/contracts";
import { normalizeVi, stripHonorific } from "@/lib/core/vi";
import { toCustomer } from "@/lib/server/rows";
import {
  customerLedger,
  requireCustomer,
  type IdContext,
} from "@/lib/server/store";
import { explainRiskAi } from "@/lib/server/ai/risk";
export const GET = route(async (_request: Request, { params }: IdContext) => {
  const ctx = await requireShop();
  const result = await customerLedger(ctx, (await params).id);
  if (new URL(_request.url).searchParams.get("explain") === "1")
    result.customer.risk.explanation = await explainRiskAi(
      result.customer.risk.reasons,
      result.customer.name,
    );
  return result;
});
export const PATCH = route(async (request: Request, { params }: IdContext) => {
  const ctx = await requireShop();
  const id = (await params).id;
  const customer = await requireCustomer(ctx, id);
  const body = UpdateCustomer.parse(await request.json());
  if (body.role && body.role !== customer.role)
    throw new HttpError(400, "Không thể đổi loại đối tác; hãy tạo sổ riêng");
  if (!Object.keys(body).length) return customer;
  const patch = body.name
    ? {
        ...body,
        name_search:
          normalizeVi(stripHonorific(body.name)) + " " + normalizeVi(body.name),
      }
    : body;
  return toCustomer(
    dbRow(
      await ctx.supabase
        .from("customers")
        .update(patch)
        .eq("shop_id", ctx.shop.id)
        .eq("id", id)
        .select("*")
        .single(),
    ),
  );
});
