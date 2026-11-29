// Renders the iOS app icon (full-bleed square; iOS applies its own corner mask) from the Modebt logo.
// Usage: node scripts/make-app-icon.mjs  -> mobile/assets/icon.png (1024) and favicon.png (64)
import { chromium } from "playwright";
const svg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
<rect width="64" height="64" fill="#A50064"/>
<g transform="translate(32 32.5) scale(1.12) translate(-32 -32.5)">
<path d="m13 23 32-10a4 4 0 0 1 5 3l2 6H14Z" fill="#F28DBE"/>
<rect x="9" y="23" width="46" height="29" rx="6" fill="#FFF5FA"/>
<path d="M39 28v17m-5-14h9" fill="none" stroke="#A50064" stroke-width="3.6" stroke-linecap="round"/>
<circle cx="33.5" cy="40" r="5.5" fill="none" stroke="#A50064" stroke-width="3.6"/>
<path d="M14 34v-3a3 3 0 0 1 3-3m33 13v3a3 3 0 0 1-3 3" fill="none" stroke="#D82D8B" stroke-width="2.2" stroke-linecap="round"/>
</g></svg>`;
const b = await chromium.launch({ channel: "chrome" });
for (const [size, out] of [[1024, "mobile/assets/icon.png"], [64, "mobile/assets/favicon.png"]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<html><body style="margin:0">${svg(size)}</body></html>`);
  await p.locator("svg").screenshot({ path: out, omitBackground: false });
}
await b.close();
