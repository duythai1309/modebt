import { route } from "@/lib/server/http";
import { loadStatement } from "@/lib/server/public-statement";
type Context = { params: Promise<{ token: string }> };
const handler = route(async (_request: Request, { params }: Context) => {
  const { token } = await params;
  return loadStatement(token);
});
export async function GET(request: Request, context: Context) {
  const response = await handler(request, context);
  response.headers.set("X-Robots-Tag", "noindex");
  response.headers.set("Cache-Control", "no-store");
  return response;
}
