import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { teacherTestSite } from "./teacher-context.mjs";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const helper = await teacherTestSite();
const site = helper.base;
const target = hash => new URL(hash, site).href;

async function fits(page) {
  const { viewport, content } = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  assert.equal(viewport, 320);
  assert.ok(content <= viewport, `${page.url()}: content ${content}px, viewport ${viewport}px`);
}

async function focusIs(page, selector) {
  assert.ok(await page.locator(selector).evaluate(node => node === document.activeElement), selector);
}

async function confirmTargetSize(page) {
  const undersized = await page.locator("button:visible, select:visible, .route-link:visible, .qr-address:visible, summary:visible")
    .evaluateAll(nodes => nodes.filter(node => !node.disabled)
      .filter(node => node.getBoundingClientRect().height < 44)
      .map(node => node.textContent.trim()));
  assert.deepEqual(undersized, []);
}

for (const [engine, device] of [[webkit, "iPhone 13"], [chromium, "Pixel 7"]]) {
  const browser = await engine.launch(engine === chromium
    ? { channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined } : {});
  try {
    const context = await browser.newContext({ ...devices[device], viewport: { width: 320, height: 600 } });
    await context.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        document.documentElement.style.fontSize = "200%";
      }, { once: true });
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(target("#student"));
    const student = page.locator("#student");
    await student.getByRole("heading", { name: "학생용 시작 화면" }).waitFor();
    await fits(page);
    await confirmTargetSize(page);
    await student.getByRole("link", { name: /운전경험 학습 회의/ }).tap();
    await page.locator("#direct-scene-title").getByText("운전경험 학습 회의").waitFor();
    await fits(page);
    const toggle = page.locator("#hint");
    if (await toggle.getAttribute("aria-expanded") === "true") await toggle.tap();
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    await toggle.tap();
    await page.getByRole("region", { name: "단서 목록" }).waitFor();
    assert.equal(await page.locator("#hint").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("#clues li").count(), 4);
    const first = page.locator("#clues button").first();
    await first.press("Enter");
    await focusIs(page, "#clues li:first-child button");
    assert.equal(await first.getAttribute("aria-pressed"), "true");
    assert.match(await first.textContent(), /발견/);
    assert.match(await page.locator("#announce").textContent(), /1개 발견/);
    await page.getByRole("link", { name: "선택한 단서의 관찰 노트로 이동" }).press("Enter");
    await focusIs(page, "#notebook-title");
    await page.getByText("판단 연습", { exact: true }).press("Enter");
    await page.locator(".practice-choices button").first().press("Enter");
    assert.match(await page.locator("#announce").textContent(), /함께 토론하기/);
    await fits(page);
    await confirmTargetSize(page);
    await page.getByRole("button", { name: "가상 히트맵", exact: true }).tap();
    assert.equal(await page.locator("#clue-panel").isVisible(), false);
    assert.match(await page.locator("#notebook-body .entry-list").textContent(), /%/);
    await fits(page);

    await page.goto(target("#classroom"));
    await helper.signIn(context);
    await page.getByRole("link", { name: "교사용 수업 모드" }).press("Enter");
    await page.getByRole("heading", { name: "교사용 수업 모드" }).waitFor();
    await focusIs(page, "#teach");
    await page.getByLabel("수업 장면").selectOption("operating-experience");
    await page.locator("#teach").getByLabel("수업 시간").selectOption("30");
    await fits(page);
    await confirmTargetSize(page);
    await page.getByRole("button", { name: "학생용 QR 코드" }).press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    await focusIs(page, "#classroom-qr button[autofocus]");
    const address = dialog.getByRole("link");
    assert.equal(await address.getAttribute("href"), "https://culture-spot.ai.studio/#play-operating-experience");
    await fits(page);
    await confirmTargetSize(page);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await focusIs(page, "#teacher-qr");
    await page.getByRole("button", { name: "학생용 QR 코드" }).tap();
    await dialog.getByRole("button", { name: "닫기" }).tap();
    await dialog.waitFor({ state: "hidden" });
    for (const label of ["개별 탐색 시작", "결과 공개", "토론 시작", "수업 마치기"]) {
      await page.getByRole("button", { name: label, exact: true }).tap();
      await focusIs(page, "#teacher-stage-title");
      await fits(page);
    }
    await page.getByRole("link", { name: "교실 공유 화면", exact: true }).tap();
    await page.locator("#classroom-title").waitFor();
    await fits(page);
    if (site.hostname === "culture-spot.ai.studio") {
      await page.getByLabel("공유할 화면").selectOption("#play-operating-experience");
      await page.getByRole("button", { name: "QR 코드", exact: true }).tap();
      await dialog.getByRole("link").tap();
      await dialog.waitFor({ state: "hidden" });
      await page.locator("#direct-scene-title").getByText("운전경험 학습 회의").waitFor();
      await fits(page);
    }
    assert.deepEqual(errors, []);
    console.log(`PASS ${device}: 320px + 200% text, 44px controls, clues and feedback, four teaching stages, QR and focus`);
  } finally {
    await browser.close();
  }
}
await helper.close();
