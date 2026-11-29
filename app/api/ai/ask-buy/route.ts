import { AskBuyRequest } from "@/lib/contracts";
import { finance } from "@/lib/server/finance";
import { route } from "@/lib/server/http";
export const POST = route(async (request: Request) => {
  const f = await finance();
  const { question } = AskBuyRequest.parse(await request.json());
  return f.ask(question);
});
