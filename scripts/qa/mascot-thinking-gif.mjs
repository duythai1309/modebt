import { chromium } from "@playwright/test";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const assets = new URL("../../public/illustrations/", import.meta.url);
const images = await Promise.all(["dollar-mascot-thoughtful.png", "dollar-mascot-thoughtful-blink.png", "dollar-mascot-thoughtful-fidget.png"].map(async name => "data:image/png;base64," + (await readFile(new URL(name, assets))).toString("base64")));
const size = 256, count = 60, delay = 50;
const browser = await chromium.launch({ channel: "chrome" });
const frames = [];
try {
  const page = await browser.newPage();
  await page.setContent('<canvas id="frame" width="256" height="256"></canvas>');
  await page.evaluate(async sources => {
    window.mascotFrames = await Promise.all(sources.map(async src => { const i = new Image(); i.src = src; await i.decode(); return i; }));
  }, images);
  for (let frame = 0; frame < count; frame++) {
    const png = await page.evaluate(({ frame, count }) => {
      const canvas = document.getElementById("frame"), ctx = canvas.getContext("2d");
      const phase = frame / count * Math.PI * 2;
      ctx.clearRect(0, 0, 256, 256);
      ctx.fillStyle = "rgba(116,48,88,.09)";
      ctx.beginPath(); ctx.ellipse(128, 221, 31, 3.5, 0, 0, Math.PI * 2); ctx.fill();
      // Deliberately no rotation, reflection or flipping. A small breathing motion.
      const y = 11 + Math.sin(phase) * 2;
      const smooth = t => t * t * (3 - 2 * t);
      const tap = (up, hold, release, end) => frame < up || frame >= end ? 0
        : frame < hold ? smooth((frame - up) / (hold - up))
        : frame < release ? 1 : 1 - smooth((frame - release) / (end - release));
      const amount = Math.max(tap(6, 12, 18, 24), tap(32, 36, 42, 48));
      // Two authored limb poses: fingers tap the chin and the right foot lifts.
      // Premultiplied additive blending keeps the body opaque between keyframes.
      const layer = document.createElement("canvas"); layer.width = 256; layer.height = 256;
      const paint = layer.getContext("2d");
      paint.globalAlpha = 1 - amount;
      paint.drawImage(window.mascotFrames[frame >= 54 && frame <= 56 ? 1 : 0], 28, y, 200, 200);
      paint.globalCompositeOperation = "lighter";
      paint.globalAlpha = amount;
      paint.drawImage(window.mascotFrames[2], 28, y, 200, 200);
      ctx.drawImage(layer, 0, 0);
      for (let i = 0; i < 3; i++) {
        const wave = (Math.sin(phase * 2 - i * 1.5) + 1) / 2;
        ctx.globalAlpha = .3 + .7 * wave;
        ctx.fillStyle = ["#A50064", "#D349AD", "#A67AE3"][i];
        ctx.beginPath(); ctx.arc(108 + i * 20, 242 - wave * 3, 3.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      return canvas.toDataURL("image/png").split(",")[1];
    }, { frame, count });
    frames.push(await sharp(Buffer.from(png, "base64")).ensureAlpha().raw().toBuffer());
  }
} finally { await browser.close(); }
const output = fileURLToPath(new URL("dollar-mascot-thinking.gif", assets));
await sharp(Buffer.concat(frames), { raw: { width: size, height: size * count, channels: 4, pageHeight: size } })
  .gif({ loop: 0, delay: Array(count).fill(delay), effort: 7, colours: 128, dither: .2 }).toFile(output);
const meta = await sharp(output, { animated: true }).metadata();
if (meta.format !== "gif" || meta.pages < 2 || meta.loop !== 0 || !meta.hasAlpha || meta.delay.reduce((a,b)=>a+b,0) !== count*delay) throw new Error("Invalid animated transparent GIF");
console.log(JSON.stringify({ output, width: meta.width, frameHeight: meta.pageHeight, frames: meta.pages, loop: meta.loop, durationMs: meta.delay.reduce((a, b) => a + b, 0) }));
const mobileOutput = fileURLToPath(new URL("dollar-mascot-thinking-mobile.gif", assets));
const smallFrames = await Promise.all(frames.map(frame => sharp(frame, { raw: { width: size, height: size, channels: 4 } }).resize({ width: 144 }).raw().toBuffer()));
await sharp(Buffer.concat(smallFrames), { raw: { width: 144, height: 144 * count, channels: 4, pageHeight: 144 } })
  .gif({ loop: 0, delay: Array(count).fill(delay), effort: 7, colours: 128, dither: .2 }).toFile(mobileOutput);
const mobile = await sharp(mobileOutput, { animated: true }).metadata();
if (mobile.width !== 144 || mobile.pageHeight !== 144 || mobile.pages < 2 || mobile.delay.reduce((a,b)=>a+b,0) !== count*delay) throw new Error("Invalid mobile GIF");
console.log(JSON.stringify({ mobileOutput, width: mobile.width, frameHeight: mobile.pageHeight, frames: mobile.pages }));
