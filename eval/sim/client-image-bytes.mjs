// Local browser resize only. No server, API client, keys or model requests.
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(resolve(root, "mobile/package.json"));
const { chromium } = require("@playwright/test"),
  ts = require("typescript");
const output = process.argv[2] ?? "/tmp/modebt-r15-images";
await mkdir(output, { recursive: true });
const source = await readFile(
  resolve(root, "mobile/lib/image-resize.ts"),
  "utf8",
);
const js = ts
  .transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  })
  .outputText.replace(/^export /gm, "");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  await page.setContent("<html><body></body></html>");
  await page.addScriptTag({ content: js + "\nwindow.resize=resizeWebImage;" });
  const rows = [];
  for (const set of ["ocr", "ocr-hard"])
    for (const name of (await readdir(resolve(root, "eval/data", set)))
      .filter((n) => /\.(jpg|jpeg|png)$/i.test(n))
      .sort()) {
      const input = await readFile(resolve(root, "eval/data", set, name));
      const value = await page.evaluate(async (b64) => {
        const b = new Blob([
          Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)),
        ]);
        const r = await window.resize(b);
        return {
          originalBytes: r.originalBytes,
          bytes: r.bytes,
          width: r.width,
          height: r.height,
          data: await new Promise((resolve) => {
            const fr = new FileReader();
            fr.onload = () => resolve(fr.result.split(",")[1]);
            fr.readAsDataURL(r.blob);
          }),
        };
      }, input.toString("base64"));
      const dest = resolve(output, set);
      await mkdir(dest, { recursive: true });
      await writeFile(
        resolve(dest, name.replace(/\.[^.]+$/, ".jpg")),
        Buffer.from(value.data, "base64"),
      );
      const { data, ...stats } = value;
      rows.push({
        set,
        name,
        ...stats,
        uploadBeforeMs: (input.length * 8) / 10000,
        uploadAfterMs: (value.bytes * 8) / 10000,
      });
    }
  const summary = {
    label:
      "Measured browser JPEG resize; upload time arithmetic at 10 Mbps, excludes network overhead",
    images: rows.length,
    beforeBytes: rows.reduce((s, r) => s + r.originalBytes, 0),
    afterBytes: rows.reduce((s, r) => s + r.bytes, 0),
    rows,
  };
  await writeFile(
    resolve(output, "bytes.json"),
    JSON.stringify(summary, null, 2),
  );
  console.log(JSON.stringify({ ...summary, rows: undefined }));
} finally {
  await browser.close();
}
