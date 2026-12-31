import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { scenes, sampleSize } from "../public/scenes.mjs";
import { percent, storageKey } from "../public/engine.mjs";

const require = createRequire(import.meta.url);
const { chromium, webkit, devices } = require("playwright");
const location = new URL(process.env.CULTURE_SPOT_TEST_URL ?? "http://127.0.0.1:8742/");
const share = new URL("#classroom", location);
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

const qrDestination = "https://culture-spot.ai.studio/#classroom";

async function verifyQr(page) {
  const open = page.getByRole("button", { name: "QR 코드", exact: true });
  await open.click();
  const dialog = page.getByRole("dialog", { name: "CULTURE SPOT 교실 공유" });
  await dialog.getByRole("img").evaluate(img => img.decode());
  assert.equal(await dialog.getByRole("link", { name: qrDestination, exact: true }).getAttribute("href"), qrDestination);
  const print = dialog.getByRole("button", { name: "QR 인쇄" });
  assert.ok(await print.isEnabled());
  return dialog;
}

try {
  const desktop = await chrome.newContext();
  await desktop.grantPermissions(["clipboard-read", "clipboard-write"]);
  const game = await desktop.newPage();
  observe(game);
  await game.goto(location.href);
  await game.getByRole("button", { name: "단서 보기", exact: true }).click();
  await game.getByRole("button", { name: /^단서 1 ·/ }).first().click();
  assert.equal(await game.locator("#total-count").textContent(), "1 / 16");
  await game.getByRole("link", { name: "교실 공유", exact: true }).click();
  await verifyShare(game);
  const qr = await verifyQr(game);
  await game.evaluate(() => {
    window.print = () => { document.body.dataset.testPrinted = "true"; };
  });
  await qr.getByRole("button", { name: "QR 인쇄" }).click();
  assert.equal(await game.locator("body").getAttribute("data-test-printed"), "true");
  if (process.env.CULTURE_SPOT_QR_PRINT) {
    await game.pdf({ path: process.env.CULTURE_SPOT_QR_PRINT, format: "A4" });
  }
  await game.keyboard.press("Escape");
  assert.ok(!(await qr.isVisible()));
  assert.ok(await game.getByRole("button", { name: "QR 코드", exact: true })
    .evaluate(button => button === document.activeElement));

  await game.getByRole("button", { name: "공유 링크 복사" }).click();
  await game.getByText("교실 공유 링크를 복사했습니다.", { exact: true }).waitFor();
  const copied = await game.evaluate(() => navigator.clipboard.readText());
  assert.equal(copied, share.href);
  await game.getByRole("link", { name: "게임으로 돌아가기" }).click();
  assert.equal(await game.locator("#total-count").textContent(), "1 / 16");

  const android = await chrome.newContext(devices["Pixel 7"]);
  const androidPage = await android.newPage();
  observe(androidPage);
  await androidPage.goto(copied);
  await verifyShare(androidPage);

  const phoneContext = await safari.newContext(devices["iPhone 13"]);
  await phoneContext.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  const phone = await phoneContext.newPage();
  observe(phone);
  await phone.goto(copied);
  assert.equal(await phone.evaluate(key => localStorage.getItem(key), storageKey), null);
  if (screenshots) await phone.screenshot({ path: screenshots, fullPage: false });
  await verifyShare(phone);
  const phoneQr = await verifyQr(phone);
  if (process.env.CULTURE_SPOT_QR_SCREENSHOT) {
    await phoneQr.screenshot({ path: process.env.CULTURE_SPOT_QR_SCREENSHOT });
  }
  await phoneQr.getByRole("button", { name: "닫기", exact: true }).tap();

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
  console.log("PASS classroom: four maps, all 16 clues/questions/rates, clipboard, Pixel 7 and iPhone 13 fresh direct links, section reload, copy fallback, QR projection/print and progress");
} finally {
  await Promise.all([chrome.close(), safari.close()]);
}
