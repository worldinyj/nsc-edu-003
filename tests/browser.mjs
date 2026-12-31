import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
import { scenes } from "../public/scenes.mjs";

const base = process.env.CULTURE_SPOT_TEST_URL ?? "http://127.0.0.1:8733/";
const browser = await chromium.launch({
  channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined,
});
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

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  });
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
  }
  assert.equal(await phone.locator("#total-count").textContent(), "16 / 16");
  await phone.getByRole("button", { name: "가상 히트맵 보기" }).tap();
  assert.equal(await phone.locator(".blob").count(), 4);
  await phone.getByRole("button", { name: "완료와 재발방지 효과를 구분하기 35퍼센트" }).tap();
  assert.match(await phone.locator(".topic").textContent(), /40명 중 14명/);
  await phone.reload();
  assert.equal(await phone.locator("#total-count").textContent(), "16 / 16");
  await phone.getByRole("button", { name: /운전경험 학습 회의.*4개 중 4개 발견/ }).tap();
  await phone.locator("#scene-image").evaluate(img => img.decode());
  assert.match(await phone.locator("#scene-image").getAttribute("src"), /operating-experience/);
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  if (process.env.CULTURE_SPOT_SCREENSHOTS) {
    await phone.evaluate(() => scrollTo(0, 0));
    await phone.screenshot({ path: process.env.CULTURE_SPOT_SCREENSHOTS + "/mobile.png", fullPage: true });
  }
  assert.deepEqual(issues, []);
  console.log("PASS 데스크톱 탐색과 가상 히트맵, 키보드, 재접속, 초기화, 모바일 단서 16개와 연습 16개 및 새 장면 히트맵, 브라우저 오류 0");
} finally {
  await browser.close();
}
