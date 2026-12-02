import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const mobile = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export async function postprocess(
  output = resolve(mobile, "../public/ai"),
  source = resolve(mobile, "web/pwa"),
) {
  let files;
  try {
    files = await readdir(source);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    files = [];
  }
  await mkdir(output, { recursive: true });
  for (const file of files) {
    if (file !== "head.html")
      await cp(resolve(source, file), resolve(output, file), {
        recursive: true,
      });
  }
  const index = resolve(output, "index.html");
  let html = await readFile(index, "utf8");
  // Re-running the postprocessor replaces its previous insertion.
  html = html.replace(
    /<!-- modebt-pwa:start -->[\s\S]*?<!-- modebt-pwa:end -->\s*/g,
    "",
  );
  html = html.replace(
    /<title\b[^>]*>[\s\S]*?<\/title>/i,
    "<title>Modebt AI</title>",
  );
  if (files.includes("head.html")) {
    const head = await readFile(resolve(source, "head.html"), "utf8");
    html = html.replace(
      /<meta\b(?=[^>]*\bname\s*=\s*["']viewport["'])[^>]*>/gi,
      "",
    );
    if (!/<\/head>/i.test(html))
      throw new Error("PWA export is missing </head>");
    html = html.replace(
      /<\/head>/i,
      `<!-- modebt-pwa:start -->\n${head}\n<!-- modebt-pwa:end -->\n</head>`,
    );
  }
  await writeFile(index, html.replace(/^[ \t]+$/gm, ""));
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await postprocess(
    process.argv[2] ? resolve(process.argv[2]) : undefined,
    process.argv[3] ? resolve(process.argv[3]) : undefined,
  );
}
