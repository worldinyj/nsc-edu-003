import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { teacherTestSite } from "./teacher-context.mjs";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const helper = await teacherTestSite();
const site = helper.base;
const target = hash => new URL(hash, site).href;

for (const [engine, device] of [[chromium, "Pixel 7"], [webkit, "iPhone 13"]]) {
  const browser = await engine.launch(engine === chromium
    ? { channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined } : {});
  try {
    const context = await browser.newContext(devices[device]);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const failedImage = "**/assets/mobile/briefing.webp";
    await page.route(failedImage, route => route.fulfill({ status: 503, body: "test unavailable" }));
    await page.goto(target("#play-briefing"));
    await page.getByText("장면 그림을 불러오지 못했습니다.", { exact: false }).waitFor();
    assert.equal(await page.locator("#board").isVisible(), false);
    const clue = n => page.locator("#clues button").nth(n);
    await clue(0).tap();
    const practice = page.locator(".practice");
    await practice.locator("summary").tap();
    await practice.locator(".practice-choices button").nth(1).tap();
    assert.match(await practice.locator(".practice-feedback").textContent(), /함께 토론하기/);
    await page.getByRole("button", { name: "복습 목록에 담기" }).tap();
    await page.evaluate(() => { window.print = () => {}; });
    await page.getByRole("button", { name: "단서 활동지 인쇄" }).tap();
    await page.emulateMedia({ media: "print" });
    assert.equal(await page.locator("#text-worksheet").isVisible(), true);
    assert.equal(await page.locator("#text-worksheet li").count(), 4);
    await page.emulateMedia({ media: "screen" });
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));

    await page.unroute(failedImage);
    await page.getByRole("button", { name: "그림 다시 불러오기" }).tap();
    await page.locator("#scene-image").evaluate(img => img.decode());
    await page.locator("#image-status").waitFor({ state: "hidden" });
    assert.equal(await page.locator("#scene-count").textContent(), "1 / 4 발견");

    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    assert.ok(await page.evaluate(async () => {
      const response = await caches.match(new URL("./", location.href).href);
      return response?.ok && (await response.text()).includes("text-worksheet");
    }));
    await context.setOffline(true);
    await page.locator("#network-status").waitFor();
    await clue(1).tap();
    assert.equal(await page.locator("#scene-count").textContent(), "2 / 4 발견");

    // WebKit's offline emulation blocks main-frame reload before the worker can respond.
    if (engine === webkit) await context.setOffline(false);
    const reloaded = await page.reload({ waitUntil: "domcontentloaded" });
    assert.equal(reloaded.status(), 200);
    if (engine === chromium) await page.locator("#network-status").waitFor();
    assert.equal(await page.locator("#scene-count").textContent(), "2 / 4 발견");
    await clue(0).tap();
    assert.equal(await practice.locator(".practice-choices button").nth(1).getAttribute("aria-pressed"), "true");
    await page.getByRole("button", { name: "복습 목록에서 빼기" }).waitFor();

    await context.setOffline(false);
    await helper.signIn(context);
    await page.goto(target("#teach"));
    await page.getByRole("button", { name: "개별 탐색 시작" }).tap();
    await page.getByRole("button", { name: "결과 공개", exact: true }).tap();
    await page.getByRole("button", { name: "토론 시작" }).tap();
    assert.equal(await page.locator(".teacher-questions li").count(), 4);
    await page.reload({ waitUntil: "domcontentloaded" });
    assert.equal(await page.locator("#teacher-stage-title").textContent(), "토론");
    await page.getByRole("link", { name: "교실 공유 화면", exact: true }).tap();
    await page.locator("#classroom-scenes .classroom-question").last().waitFor();
    assert.equal(await page.locator("#classroom-scenes .classroom-question").count(), 16);

    await context.setOffline(false);
    await page.locator("#network-status").waitFor({ state: "hidden" });
    await page.goto(target("#play-briefing"));
    await page.locator("#scene-image").evaluate(img => img.decode());
    assert.equal(await page.locator("#scene-count").textContent(), "2 / 4 발견");
    assert.deepEqual(errors, []);
    console.log(`PASS ${device}: image 503, text and print, retry, disconnect, ${engine === chromium ? "offline reload" : "reload after reconnect"}, saved answers and study, teacher discussion, reconnect`);
  } finally {
    await browser.close();
  }
}
await helper.close();
