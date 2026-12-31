import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium, devices } = createRequire(import.meta.url)("playwright");
const site = new URL(process.env.CULTURE_SPOT_TEST_URL ?? "http://127.0.0.1:8752/");
const browser = await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined });
const results = [];
try {
  for (let run = 0; run < 5; run++) {
    const context = await browser.newContext(devices["Pixel 7"]);
    try {
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false, latency: 150, downloadThroughput: 50000, uploadThroughput: 25000,
        connectionType: "cellular3g",
      });
      const response = await page.goto(site.href, { waitUntil: "commit" });
      assert.equal(response.status(), 200);
      await page.waitForFunction(() => Boolean(document.getElementById("scene-image")?.getAttribute("src")));
      const sample = await page.locator("#scene-image").evaluate(async image => {
        await image.decode();
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const resource = performance.getEntriesByName(image.currentSrc).at(-1);
        return {
          ms: Math.round(performance.now()),
          image: new URL(image.currentSrc).pathname,
          imageBytes: resource?.encodedBodySize,
          htmlBytes: performance.getEntriesByType("navigation")[0].encodedBodySize,
        };
      });
      results.push(sample);
      console.log(JSON.stringify(sample));
    } finally {
      await context.close();
    }
  }
  console.log(JSON.stringify({ medianMs: results.map(result => result.ms).sort((a, b) => a - b)[2] }));
} finally {
  await browser.close();
}
