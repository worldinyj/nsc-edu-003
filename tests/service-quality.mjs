import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { followUpCases } from "../public/course.mjs";
import { scenes } from "../public/scenes.mjs";
import { teacherTestSite } from "./teacher-context.mjs";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const helper = await teacherTestSite();
const base = helper.base;
const safari = process.env.CULTURE_SPOT_ENGINE === "webkit";
const browser = safari ? await webkit.launch()
  : await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined });
const device = devices[safari ? "iPhone 13" : "Pixel 7"];
const errors = [];

try {
  const context = await browser.newContext({ ...device, serviceWorkers: "block" });
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  const initialAssets = new Set();
  page.on("response", response => {
    if (response.url().includes("/assets/")) initialAssets.add(new URL(response.url()).pathname);
  });
  await page.goto(base.href);
  await page.locator("#scene-image").evaluate(img => img.decode());
  assert.ok([...initialAssets].every(path => !/assets\/(?:mobile\/)?(handover|raising-concerns|operating-experience)\.webp$/.test(path)));
  await page.locator("#start-learning").click();
  assert.equal(await page.locator("#clues button:focus").count(), 1);
  await page.locator("#clues button").first().click();
  await page.getByRole("button", { name: "복습 목록에 담기" }).click();

  const handoverImage = /\/assets\/(?:mobile\/)?handover\.webp$/;
  await page.route(handoverImage, route => route.abort());
  await page.locator("#scene-list button").nth(1).click();
  await page.locator("#retry-scene-image").waitFor();
  assert.equal(await page.locator("#clues button:visible").count(), 4);
  await page.unroute(handoverImage);
  await page.locator("#retry-scene-image").click();
  await page.locator("#retry-scene-image").waitFor({ state: "hidden" });
  await page.locator("#scene-image").evaluate(img => img.decode());

  await context.setOffline(true);
  await page.locator("#network-status").waitFor();
  await page.locator("#clues button").first().click();
  assert.equal(await page.locator("#total-count").textContent(), "2 / 16");
  await context.setOffline(false);
  await page.locator("#network-status").waitFor({ state: "hidden" });
  await page.reload();
  assert.match(await page.locator("#start-learning").textContent(), /이어하기 · 교대 인수인계/);
  assert.equal(await page.locator("#total-count").textContent(), "2 / 16");
  await page.locator("#review-box summary").click();
  const bookmark = page.locator("#review-list").getByRole("button", { name: new RegExp(scenes[0].spots[0].title) });
  await bookmark.click();
  assert.equal(await page.locator("#notebook-body h3").textContent(), scenes[0].spots[0].title);

  await page.getByRole("link", { name: "교실 공유", exact: true }).click();
  await page.getByRole("link", { name: /^이어하기/ }).waitFor();
  await helper.signIn(context);
  await page.goto(new URL("/teacher#classroom", base).href);
  await page.locator("#lesson-planner summary").click();
  for (const [duration, count] of [["15", 2], ["30", 4], ["10", 1]]) {
    await page.locator("#lesson-duration").selectOption(duration);
    assert.equal(await page.locator("#lesson-scenes input:checked").count(), count);
  }
  await page.locator("#lesson-scenes input[value=handover]").click();
  assert.equal(await page.locator("#lesson-scenes input:checked").count(), 1);
  await page.locator("#lesson-scenes input[value=briefing]").click();
  await page.locator("#lesson-scenes input[value=handover]").click();
  assert.match(await page.locator("#lesson-agenda").textContent(), /남은 확인 항목/);
  await page.locator("#lesson-projection").click();
  assert.equal(await page.locator(".classroom-scene:visible").count(), 1);
  assert.equal(await page.locator(".classroom-answer:visible").count(), 0);
  await page.locator("#lesson-reveal").click();
  assert.equal(await page.locator(".classroom-answer:visible").count(), 4);
  await page.evaluate(() => { window.print = () => { document.body.dataset.worksheet = "yes"; }; });
  await page.locator("#lesson-print").click();
  assert.equal(await page.locator("body.worksheet-print").getAttribute("data-worksheet"), "yes");
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.locator(".classroom-scene:visible").count(), 1);
  assert.equal(await page.locator(".classroom-question:visible").count(), 4);
  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  assert.equal(await page.locator("body.worksheet-print").count(), 0);

  await page.locator("#classroom-handover").getByRole("button", { name: "장면 QR" }).click();
  const dialog = page.getByRole("dialog", { name: "교대 인수인계 · 교실 공유" });
  await dialog.getByRole("img").evaluate(img => img.decode());
  assert.equal(await dialog.locator("a").getAttribute("href"), "https://culture-spot.ai.studio/#classroom-handover");
  assert.ok(await dialog.getByRole("button", { name: "QR 인쇄" }).isEnabled());
  await page.keyboard.press("Escape");
  assert.ok(!(await dialog.isVisible()));

  await page.goto(new URL("#classroom-handover", base).href);
  await page.locator('#classroom-start[href="#play-handover"]').waitFor();
  await page.locator("#classroom-start").click();
  await page.locator("#clues button").first().waitFor();
  assert.match(await page.locator("#scene-image").getAttribute("src"), /handover/);
  assert.equal(await page.locator("#total-count").textContent(), "2 / 16");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  for (const [index, scene] of scenes.entries()) {
    await page.locator("#scene-list button").nth(index).click();
    const followUp = page.locator("#follow-up");
    if (await followUp.getAttribute("open") === null) await followUp.locator("summary").first().click();
    const item = followUpCases[scene.id];
    assert.equal(await followUp.locator("h3").textContent(), item.title);
    assert.deepEqual(await followUp.locator(".case-roles li p").allTextContents(), item.turns.map(([, task]) => task));
    assert.equal(await followUp.locator(".case-criteria:visible").count(), 0);
    await followUp.locator(".case-feedback summary").click();
    assert.equal(await followUp.locator(".case-feedback p").textContent(), item.example);
    assert.deepEqual(await followUp.locator(".case-criteria li").allTextContents(), item.criteria);
    assert.equal(await page.locator("#total-count").textContent(), "2 / 16");
  }

  const blocked = await browser.newContext(device);
  await blocked.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException("Test", "QuotaExceededError"); };
  });
  const blockedPage = await blocked.newPage();
  blockedPage.on("pageerror", error => errors.push(error.message));
  await blockedPage.goto(base.href);
  await blockedPage.locator("#start-learning").click();
  await blockedPage.locator("#clues button").first().click();
  await blockedPage.locator("#storage-status").waitFor();
  assert.equal(await blockedPage.locator("#total-count").textContent(), "1 / 16");
  assert.deepEqual(errors, []);
  console.log(`${safari ? "WebKit iPhone 13" : "Chromium Pixel 7"}: 단서 안내·복습·네트워크/저장 장애·수업 구성·인쇄·장면 QR 검증 완료`);
} finally {
  await browser.close();
  await helper.close();
}
