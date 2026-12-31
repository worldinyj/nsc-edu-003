import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
const require = createRequire(import.meta.url);
const { chromium, webkit, devices } = require("playwright");
import { percent, storageKey } from "../public/engine.mjs";
import { sampleSize, scenes } from "../public/scenes.mjs";

const base = process.env.CULTURE_SPOT_TEST_URL ?? "http://127.0.0.1:8733/";
const useWebKit = process.env.CULTURE_SPOT_ENGINE === "webkit";
const browser = useWebKit ? await webkit.launch()
  : await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined });
const mobileDevice = useWebKit ? "iPhone 13" : "Pixel 7";
const issues = [];
async function openPage(context) {
  const tab = await context.newPage();
  tab.on("pageerror", error => issues.push(error.message));
  tab.on("response", response => { if (response.status() >= 400) issues.push(response.url()); });
  await tab.goto(base);
  await tab.locator("#scene-image").evaluate(img => img.decode());
  await tab.getByRole("heading", { name: /그림에서 찾는 원자력안전문화/ }).waitFor();
  return tab;
}
async function touchSpot(page, spot, isTouch) {
  await page.locator("#scene-image").scrollIntoViewIfNeeded();
  const box = await page.locator("#scene-image").boundingBox();
  const x = box.x + box.width * spot.x / 100;
  const y = box.y + box.height * spot.y / 100;
  if (isTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}
try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1060 } });
  const page = await openPage(desktop);
  if (process.env.CULTURE_SPOT_SCREENSHOTS) {
    await mkdir(process.env.CULTURE_SPOT_SCREENSHOTS, { recursive: true });
    await page.screenshot({ path: process.env.CULTURE_SPOT_SCREENSHOTS + "/desktop.png", fullPage: true });
  }
  await page.getByRole("button", { name: "플레이 방법" }).focus();
  await page.keyboard.press("Enter");
  assert.ok(await page.getByRole("dialog").isVisible());
  await page.keyboard.press("Escape");
  assert.ok(!(await page.getByRole("dialog").isVisible()));

  await touchSpot(page, { x: 5, y: 95 });
  assert.match(await page.locator("#board-caption").textContent(), /단서가 없습니다/);
  for (const spot of scenes[0].spots) {
    await touchSpot(page, spot);
    assert.equal(await page.locator("#notebook-body h3").textContent(), spot.title);
  }
  await touchSpot(page, scenes[0].spots[0]);
  assert.equal(await page.locator("#scene-count").textContent(), "4 / 4 발견");
  await page.getByRole("button", { name: "가상 히트맵 보기" }).click();
  assert.equal(await page.locator(".blob").count(), 4);
  await page.getByRole("button", { name: "질문할 기회 만들기 90퍼센트" }).click();
  assert.match(await page.locator(".topic").textContent(), /40명 중 36명/);
  if (process.env.CULTURE_SPOT_SCREENSHOTS) {
    await page.screenshot({ path: process.env.CULTURE_SPOT_SCREENSHOTS + "/heatmap.png", fullPage: true });
  }
  await page.reload();
  assert.equal(await page.locator("#total-count").textContent(), "4 / 16");
  await page.getByRole("button", { name: /교대 인수인계/ }).click();
  assert.match(await page.locator("#scene-image").getAttribute("src"), /handover/);
  await page.getByRole("button", { name: "단서 보기" }).focus();
  await page.keyboard.press("Enter");
  const first = page.locator("#clues button").first();
  await first.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#notebook-body h3").textContent(), "후속 확인 사항 적어 두기");
  assert.equal(await page.locator("#clues button:focus").count(), 1);
  await page.getByRole("button", { name: "이 장면 다시 탐색" }).click();
  await page.getByRole("button", { name: "취소", exact: true }).click();
  assert.equal(await page.locator("#total-count").textContent(), "5 / 16");
  await page.getByRole("button", { name: "이 장면 다시 탐색" }).click();
  await page.getByRole("button", { name: "다시 탐색", exact: true }).click();
  await page.getByText("4 / 16", { exact: true }).waitFor();

  for (const previousSceneCount of [2, 3]) {
    const legacy = await browser.newContext(devices[mobileDevice]);
    const savedScenes = scenes.slice(0, previousSceneCount);
    const saved = Object.fromEntries(savedScenes.map(({ id, spots }) => [id, spots.map(spot => spot.id)]));
    await legacy.addInitScript(({ key, saved }) => localStorage.setItem(key, JSON.stringify(saved)), { key: storageKey, saved });
    const legacyPage = await openPage(legacy);
    assert.equal(await legacyPage.locator("#total-count").textContent(), `${previousSceneCount * 4} / 16`);
    for (const scene of scenes.slice(previousSceneCount)) {
      await legacyPage.getByRole("button", { name: new RegExp(scene.title) }).tap();
      assert.equal(await legacyPage.locator("#scene-count").textContent(), "0 / 4 발견");
    }
    await legacy.close();
  }

  const mobile = await browser.newContext(devices[mobileDevice]);
  const phone = await openPage(mobile);
  for (const scene of scenes) {
    await phone.getByRole("button", { name: new RegExp(scene.title) }).tap();
    await phone.locator("#scene-image").evaluate(img => img.decode());
    for (const spot of scene.spots) {
      await touchSpot(phone, spot, true);
      assert.equal(await phone.locator("#notebook-body h3").textContent(), spot.title);
      const lesson = phone.getByRole("region", { name: "원자력안전문화 심화 학습" });
      await lesson.getByText("판단 연습", { exact: true }).tap();
      const feedback = lesson.locator(".practice-feedback");
      assert.ok(!(await feedback.isVisible()));
      for (const [index, [label, explanation]] of spot.lesson.choices.entries()) {
        const option = lesson.getByRole("button", { name: label, exact: true });
        await option.tap();
        assert.equal(await option.getAttribute("aria-pressed"), "true");
        const verdict = index === spot.lesson.preferred ? "상황에 맞는 대응입니다" : "더 적절한 대응";
        const detail = await feedback.textContent();
        assert.ok(detail.includes(verdict));
        assert.ok(detail.includes(explanation));
        assert.ok(detail.includes(spot.lesson.discussion));
        assert.ok((await phone.locator("#announce").textContent()).includes("함께 토론하기\n"));
      }
    }
    await phone.getByRole("button", { name: "가상 히트맵 보기" }).tap();
    assert.equal(await phone.locator(".blob").count(), scene.spots.length);
    for (const spot of scene.spots) {
      const rate = percent(spot.count, sampleSize);
      await phone.getByRole("button", { name: `${spot.title} ${rate}퍼센트`, exact: true }).tap();
      assert.equal(await phone.locator(".topic strong").textContent(),
        `가상 ${sampleSize}명 중 ${spot.count}명 선택 · ${rate}%`);
    }
    await phone.getByRole("button", { name: "그림 탐색", exact: true }).tap();
  }
  assert.equal(await phone.locator("#total-count").textContent(), "16 / 16");
  await phone.reload();
  assert.equal(await phone.locator("#total-count").textContent(), "16 / 16");
  for (const scene of scenes) {
    await phone.getByRole("button", { name: new RegExp(`${scene.title}.*4개 중 4개 발견`) }).tap();
    assert.equal(await phone.locator("#scene-count").textContent(), "4 / 4 발견");
  }
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  if (process.env.CULTURE_SPOT_SCREENSHOTS) {
    await phone.evaluate(() => scrollTo(0, 0));
    await phone.screenshot({ path: process.env.CULTURE_SPOT_SCREENSHOTS + "/mobile.png", fullPage: true });
  }
  assert.deepEqual(issues, []);
  console.log(`PASS ${mobileDevice}: 네 장면, 단서·연습 각각 16개, 피드백 48개, 히트맵 16개, 기존 8/12개와 새로고침 후 16개 기록 복구, 브라우저 오류 0`);
} finally {
  await browser.close();
}
