import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const base = new URL(process.env.CULTURE_SPOT_TEST_URL ?? "http://127.0.0.1:18754/");
const safari = process.env.CULTURE_SPOT_ENGINE === "webkit";
const browser = safari ? await webkit.launch()
  : await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined });
const device = devices[safari ? "iPhone 13" : "Pixel 7"];
const errors = [];

try {
  const context = await browser.newContext({ ...device, viewport: { width: 320, height: 740 } });
  await context.addInitScript(() => {
    window.audioPlays = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.dataset.gameSound) window.audioPlays.push(this.dataset.gameSound);
      return play.call(this);
    };
  });
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  const requests = [];
  page.on("request", request => { if (request.url().includes("/assets/sound/")) requests.push(request.url()); });
  await page.goto(new URL("#play-briefing", base).href);
  const musicButton = page.getByRole("button", { name: "배경음", exact: true });
  const effectsButton = page.getByRole("button", { name: "효과음", exact: true });
  const clueButtons = page.locator("#clues button");
  await clueButtons.first().click();
  assert.equal(await page.locator("audio").count(), 0);
  assert.deepEqual(requests, []);

  const main = page.locator("#main");
  const mainTop = await main.evaluate(element => element.getBoundingClientRect().top + window.scrollY);
  await page.locator(".sound-settings > summary").click();
  assert.equal(await main.evaluate(element => element.getBoundingClientRect().top + window.scrollY), mainTop);
  const panel = await page.locator(".sound-panel").boundingBox();
  assert.ok(panel.x >= 0 && panel.x + panel.width <= 320);
  assert.equal(await effectsButton.getAttribute("aria-pressed"), "false");
  assert.equal(await musicButton.getAttribute("aria-pressed"), "false");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await effectsButton.click();
  await page.locator(".sound-settings > summary").click();
  await clueButtons.nth(1).click();
  await page.waitForFunction(() => document.querySelector('[data-game-sound="clue"]')?.currentTime > 0);
  await clueButtons.nth(1).click();
  assert.deepEqual(await page.evaluate(() => window.audioPlays), ["clue"]);
  await clueButtons.nth(2).click();
  await clueButtons.nth(3).click();
  await page.waitForFunction(() => document.querySelector('[data-game-sound="complete"]')?.currentTime > 0);
  assert.equal(await page.locator("[data-game-sound=music]").count(), 0);
  await page.locator("#scene-assessment > summary").click();
  await page.locator("#scene-assessment .assessment-feedback summary").click();
  await page.waitForFunction(() => document.querySelector('[data-game-sound="review"]')?.currentTime > 0);
  assert.deepEqual(await page.evaluate(() => window.audioPlays), ["clue", "clue", "complete", "review"]);

  await page.locator(".sound-settings > summary").click();
  await musicButton.click();
  assert.equal(await page.locator("[data-game-sound=music]").count(), 0);
  await page.locator("#scene-assessment > summary").click();
  await page.waitForFunction(() => {
    const player = document.querySelector('[data-game-sound="music"]');
    return player && !player.paused && player.currentTime > 0;
  });
  assert.equal(await page.locator("[data-game-sound=music]").getAttribute("loop"), "");
  const music = page.locator("[data-game-sound=music]");
  const duration = await music.evaluate(player => player.duration);
  assert.ok(duration >= 23.5 && duration <= 23.8, `Unexpected loop duration: ${duration}`);
  await page.waitForFunction(() => {
    const player = document.querySelector("[data-game-sound=music]");
    return player.currentTime > player.duration - 0.8;
  }, null, { timeout: 35_000 });
  async function verifyWrap() {
    await page.waitForFunction(() => {
      const player = document.querySelector("[data-game-sound=music]");
      return !player.paused && player.currentTime > 0.08 && player.currentTime < 1.5;
    }, null, { timeout: 4_000 });
  }
  await verifyWrap();
  await music.evaluate(player => { player.currentTime = player.duration - 0.6; });
  await verifyWrap();

  await page.locator("#follow-up > summary").click();
  await page.waitForFunction(() => document.querySelector("[data-game-sound=music]").paused);
  await page.locator("#follow-up > summary").click();
  await page.waitForFunction(() => !document.querySelector("[data-game-sound=music]").paused);
  await page.evaluate(() => { location.hash = "classroom"; });
  await page.getByRole("heading", { name: "교실 공유", exact: true }).waitFor();
  await page.waitForFunction(() => document.querySelector('[data-game-sound="music"]').paused);
  await page.evaluate(() => { location.hash = "student"; });
  await page.waitForFunction(() => !document.querySelector('[data-game-sound="music"]').paused);
  await page.evaluate(() => { location.hash = "main"; });
  await page.getByRole("button", { name: "플레이 방법" }).click();
  await page.getByRole("dialog").waitFor();
  await page.waitForFunction(() => document.querySelector('[data-game-sound="music"]').paused);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector('[data-game-sound="music"]').paused);
  await page.evaluate(() => { window.dispatchEvent(new Event("beforeprint")); });
  await page.waitForFunction(() => document.querySelector('[data-game-sound="music"]').paused);
  await page.evaluate(() => { window.dispatchEvent(new Event("afterprint")); });
  await page.waitForFunction(() => !document.querySelector('[data-game-sound="music"]').paused);
  await musicButton.click();
  await effectsButton.click();
  await page.waitForFunction(() => document.querySelector('[data-game-sound="music"]').paused);
  assert.equal(await musicButton.getAttribute("aria-pressed"), "false");
  assert.equal(await effectsButton.getAttribute("aria-pressed"), "false");
  await page.reload();
  assert.equal(await page.locator("audio").count(), 0);
  assert.deepEqual(errors, []);

  const mp3 = new URL("./assets/sound/study-room-loop.mp3", base);
  const range = await context.request.get(mp3.href, { headers: { Range: "bytes=0-1" } });
  assert.equal(range.status(), 206);
  assert.match(range.headers()["content-range"], /^bytes 0-1\/\d+$/);
  assert.equal((await range.body()).length, 2);
  assert.equal((await context.request.get(mp3.href, { headers: { Range: "bytes=999999-" } })).status(), 416);
  console.log(`${safari ? "WebKit" : "Chromium"}: ${duration.toFixed(2)}초 배경음 자연 반복 2회·기본 무음·효과음·역할/평가/교실 공유/인쇄 일시정지·범위 요청 검증`);
} finally {
  await browser.close();
}
