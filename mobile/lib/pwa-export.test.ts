import { afterEach, expect, it, vi } from "vitest";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import configure from "../app.config";
import type { ConfigContext } from "expo/config";
const paths: string[] = [];
afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(
    paths.splice(0).map((p) => rm(p, { recursive: true, force: true })),
  );
});
it("enables only the requested web prefix while preserving app identity", () => {
  const ctx = {
    config: {
      name: "Modebt",
      slug: "modebt",
      experiments: { typedRoutes: true },
    },
  } as ConfigContext;
  vi.stubEnv("EXPO_PUBLIC_WEB_BASE", "/ai");
  expect(configure(ctx).experiments).toMatchObject({
    baseUrl: "/ai",
    typedRoutes: true,
  });
  vi.stubEnv("EXPO_PUBLIC_WEB_BASE", "");
  expect(configure(ctx).experiments?.baseUrl).toBeUndefined();
});
it("postprocess copies lead assets, replaces viewport/title, and is idempotent; missing shell is allowed", async () => {
  const root = await mkdtemp(join(tmpdir(), "modebt-pwa-"));
  paths.push(root);
  const out = join(root, "out"),
    source = join(root, "shell");
  await mkdir(out);
  await mkdir(source);
  const index = join(out, "index.html");
  await writeFile(
    index,
    '<html><head><title>Old</title><meta name="viewport" content="old"/></head><body><div id="root"></div></body></html>',
  );
  const run = () =>
    execFileSync(process.execPath, [
      "scripts/pwa-postprocess.mjs",
      out,
      source,
    ]);
  run();
  expect(await readFile(index, "utf8")).toContain("<title>Modebt AI</title>");
  await writeFile(
    join(source, "head.html"),
    '<meta name="viewport" content="viewport-fit=cover"><link rel="manifest" href="/ai/manifest.webmanifest">',
  );
  await writeFile(join(source, "manifest.webmanifest"), '{"name":"Modebt AI"}');
  await writeFile(join(source, "icon.png"), "icon");
  run();
  const once = await readFile(index, "utf8");
  run();
  const twice = await readFile(index, "utf8");
  expect(twice).toBe(once);
  expect(twice.match(/name="viewport"/g)).toHaveLength(1);
  expect(twice).toContain("viewport-fit=cover");
  expect(await readFile(join(out, "icon.png"), "utf8")).toBe("icon");
});

it("retires old cache workers without reloading or intercepting active chats", async () => {
  const { runInNewContext } = await import("node:vm");
  const source = await readFile("web/pwa/sw.js", "utf8");
  const handlers: Record<string, (e?: unknown) => unknown> = {};
  const skipWaiting = vi.fn(), claim = vi.fn().mockResolvedValue(undefined), unregister = vi.fn().mockResolvedValue(true);
  runInNewContext(source, { self: { addEventListener: (name: string, fn: typeof handlers[string]) => { handlers[name] = fn; }, skipWaiting, clients: { claim }, registration: { unregister } } });
  handlers.install();
  await new Promise<void>((resolve, reject) => handlers.activate({ waitUntil: (promise: Promise<void>) => promise.then(resolve, reject) }));
  expect(skipWaiting).toHaveBeenCalledOnce(); expect(claim).toHaveBeenCalledOnce(); expect(unregister).toHaveBeenCalledOnce();
  expect(handlers.fetch).toBeUndefined();
  expect(source).not.toMatch(/\.navigate\(|\.reload\(/);
});
