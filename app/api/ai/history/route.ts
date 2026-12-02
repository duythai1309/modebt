import { requireShop } from "@/lib/server/auth";
import { route, HttpError } from "@/lib/server/http";
import { readHistory, appendHistory } from "@/lib/server/ai/history";
export const GET = route(async (request: Request) =>
  readHistory(await requireShop(), new URL(request.url)),
);
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  const text = await request.text();
  if (Buffer.byteLength(text) > 256000)
    throw new HttpError(413, "Hội thoại quá dài. Bạn gửi từng phần nhé.");
  return appendHistory(ctx, JSON.parse(text));
});
