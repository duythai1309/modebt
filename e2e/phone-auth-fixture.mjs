// Local fake Auth only. No Supabase project, service key, email, SMS or ledger IO.
import { createServer } from "node:http";
const server = createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Content-Type", "application/json");
  if (
    req.method === "OPTIONS" ||
    req.url === "/health" ||
    req.url?.startsWith("/auth/v1/logout")
  ) {
    res.end("{}");
    return;
  }
  try {
    const token = req.headers.authorization?.slice(7) ?? "";
    const p = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString(),
    );
    res.end(
      JSON.stringify({
        id: p.sub,
        aud: "authenticated",
        role: "authenticated",
        email: p.email,
        is_anonymous: p.is_anonymous,
        user_metadata: p.user_metadata,
        app_metadata: { provider: "email", providers: ["email"] },
        created_at: "2026-11-30T00:00:00Z",
      }),
    );
  } catch {
    res.statusCode = 401;
    res.end('{"error":"invalid token"}');
  }
});
server.listen(3114, "127.0.0.1");
