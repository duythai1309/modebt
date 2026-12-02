import { expect, it, vi } from "vitest";
import { readImageStream } from "./image-stream";
const r = {
  reply: "Bạn kiểm tra nhé.",
  actions: [],
  cards: [],
  suggestions: [],
  toolsUsed: [],
  usedAi: false,
};
function stream(parts: string[]) {
  const e = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(c) {
        parts.forEach((p) => c.enqueue(e.encode(p)));
        c.close();
      },
    }),
  );
}
it("parses split UTF-8 NDJSON, exposes draft and returns final, including an unterminated last line", async () => {
  const source =
    JSON.stringify({ stage: "draft", response: r }) +
    "\n" +
    JSON.stringify({ stage: "final", response: r });
  const fn = vi.fn();
  expect(await readImageStream(stream([...source]), fn)).toEqual(r);
  expect(fn.mock.calls.map(([e]) => e.stage)).toEqual(["draft", "final"]);
});
it("refuses incomplete, malformed or error streams and final actions still marked draft", async () => {
  for (const source of [
    "{",
    JSON.stringify({ stage: "draft", response: r }),
    JSON.stringify({ stage: "error", error: "Chưa đọc được ảnh" }),
    JSON.stringify({
      stage: "final",
      response: { ...r, actions: [{ draft: true }] },
    }),
  ])
    await expect(readImageStream(stream([source]), () => {})).rejects.toThrow();
});

it("accepts a header draft then a full draft before final (round 15b)", async () => {
  const r = {
    reply: "x",
    actions: [],
    cards: [],
    toolsUsed: [],
    suggestions: [],
    usedAi: true,
  };
  const body =
    [
      { stage: "draft", response: r },
      { stage: "draft", response: r },
      { stage: "final", response: r },
    ]
      .map((e) => JSON.stringify(e))
      .join("\n") + "\n";
  const fn = vi.fn();
  await readImageStream(new Response(body), fn);
  expect(fn.mock.calls.map(([e]) => e.stage)).toEqual([
    "draft",
    "draft",
    "final",
  ]);
});
