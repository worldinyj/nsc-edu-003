import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { scenes, sampleSize } from "../public/scenes.mjs";
import { percent, storageKey } from "../public/engine.mjs";

const require = createRequire(import.meta.url);
const { chromium, webkit, devices } = require("playwright");
const location = new URL(process.env.CULTURE_SPOT_TEST_URL ?? "http://127.0.0.1:8742/");
const share = new URL(location.href);
share.search = "";
share.hash = "classroom";
const testAddress = new URL(location.href);
testAddress.searchParams.set("classroom-test", "preview-only");
const screenshots = process.env.CULTURE_SPOT_CLASSROOM_SCREENSHOT;
const chrome = await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined });
const safari = await webkit.launch();
const errors = [];

function observe(page) {
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    if (response.status() >= 400) errors.push(response.url());
  });
}

async function verifyShare(page) {
  await page.getByRole("heading", { name: "교실 공유", exact: true }).waitFor();
  assert.ok(!(await page.locator("#main").isVisible()));
  assert.equal(await page.locator(".classroom-scene").count(), 4);
  assert.equal(await page.locator(".classroom-clue").count(), 16);
  assert.equal(await page.locator(".classroom-map .blob").count(), 16);
  for (const scene of scenes) {
    const section = page.getByRole("region", { name: scene.title, exact: true });
    await section.locator("img").scrollIntoViewIfNeeded();
    await section.locator("img").evaluate(img => img.decode());
    for (const [index, spot] of scene.spots.entries()) {
      const clue = section.getByRole("listitem").nth(index);
      const text = await clue.textContent();
      assert.ok(text.includes(spot.title));
      assert.ok(text.includes(spot.observation));
      assert.ok(text.includes(spot.lesson.discussion));
      assert.ok(text.includes(`${spot.count}/${sampleSize}명 · ${percent(spot.count, sampleSize)}%`));
    }
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

try {
  const desktop = await chrome.newContext();
  await desktop.grantPermissions(["clipboard-read", "clipboard-write"]);
  const game = await desktop.newPage();
  observe(game);
  await game.goto(testAddress.href);
  await game.getByRole("button", { name: "단서 보기", exact: true }).click();
  await game.getByRole("button", { name: /^단서 1 ·/ }).first().click();
  assert.equal(await game.locator("#total-count").textContent(), "1 / 16");
  await game.getByRole("link", { name: "교실 공유", exact: true }).click();
  await verifyShare(game);
  await game.getByRole("button", { name: "공유 링크 복사" }).click();
  await game.getByText("교실 공유 링크를 복사했습니다.", { exact: true }).waitFor();
  const copied = await game.evaluate(() => navigator.clipboard.readText());
  assert.equal(copied, share.href);
  await game.getByRole("link", { name: "게임으로 돌아가기" }).click();
  assert.equal(await game.locator("#total-count").textContent(), "1 / 16");

  const android = await chrome.newContext(devices["Pixel 7"]);
  await android.grantPermissions(["clipboard-read", "clipboard-write"]);
  const androidPage = await android.newPage();
  observe(androidPage);
  await androidPage.goto(copied);
  await verifyShare(androidPage);
  assert.equal(await androidPage.evaluate(key => localStorage.getItem(key), storageKey), null);
  await androidPage.getByRole("link", { name: "게임으로 돌아가기" }).tap();
  assert.equal(await androidPage.locator("#total-count").textContent(), "0 / 16");
  await androidPage.getByRole("button", { name: "단서 보기", exact: true }).tap();
  await androidPage.locator("#clues button").first().tap();
  assert.equal(await androidPage.locator("#total-count").textContent(), "1 / 16");
  const savedProgress = await androidPage.evaluate(key => localStorage.getItem(key), storageKey);
  await androidPage.getByRole("link", { name: "교실 공유", exact: true }).tap();
  await androidPage.getByRole("button", { name: "공유 링크 복사" }).tap();
  await androidPage.getByText("교실 공유 링크를 복사했습니다.", { exact: true }).waitFor();
  assert.equal(await androidPage.evaluate(() => navigator.clipboard.readText()), copied);
  await androidPage.reload();
  await androidPage.getByRole("link", { name: "게임으로 돌아가기" }).tap();
  assert.equal(await androidPage.locator("#total-count").textContent(), "1 / 16");
  assert.equal(await androidPage.evaluate(key => localStorage.getItem(key), storageKey), savedProgress);

  const phoneContext = await safari.newContext(devices["iPhone 13"]);
  await phoneContext.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  const phone = await phoneContext.newPage();
  observe(phone);
  await phone.goto(copied);
  assert.equal(await phone.evaluate(key => localStorage.getItem(key), storageKey), null);
  if (screenshots) await phone.screenshot({ path: screenshots, fullPage: false });
  await verifyShare(phone);
  await phone.setViewportSize({ width: 320, height: 720 });
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await phone.getByRole("navigation", { name: "교실 공유 장면 이동" })
    .getByRole("link", { name: "운전경험 학습 회의" }).tap();
  assert.equal(new URL(phone.url()).hash, "#classroom-operating-experience");
  await phone.reload();
  assert.equal(await phone.locator("#classroom-operating-experience").isVisible(), true);
  await phone.getByRole("button", { name: "공유 링크 복사" }).tap();
  assert.equal(await phone.getByRole("textbox", { name: "교실 공유 주소" }).inputValue(), copied);
  await phone.getByRole("link", { name: "게임으로 돌아가기" }).tap();
  assert.equal(await phone.locator("#total-count").textContent(), "0 / 16");
  assert.deepEqual(errors, []);
  console.log("PASS classroom: 4 maps, 16 clues/questions/rates, clean clipboard links, Pixel 7 progress and reload, iPhone 13 direct link, section reload and copy fallback");
} finally {
  await Promise.all([chrome.close(), safari.close()]);
}
