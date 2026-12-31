import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { contentEdition, courseContents, sceneAssessments } from "../public/course.mjs";
import { scenes } from "../public/scenes.mjs";
import { storageKey, studyKey } from "../public/engine.mjs";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const safari = process.env.CULTURE_SPOT_ENGINE === "webkit";
const browser = safari ? await webkit.launch()
  : await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined });
const device = devices[safari ? "iPhone 13" : "Pixel 7"];
const site = new URL(process.env.CULTURE_SPOT_TEST_URL ?? "http://127.0.0.1:8760/");
const discovered = Object.fromEntries(scenes.map(({ id, spots }) => [id, spots.map(spot => spot.id)]));
const first = scenes[0];
const firstClue = first.spots[0];
const previousDraft = { answers: ["확인한 사실", "대조할 근거", "대응을 고른 이유"], submitted: true };

try {
  const context = await browser.newContext({ ...device, viewport: { width: 320, height: 710 } });
  await context.addInitScript(({ storageKey, studyKey, discovered, spotId, previousDraft }) => {
    window.print = () => { document.body.dataset.contentPrint = "true"; };
    if (sessionStorage.getItem("content-test-seeded")) return;
    sessionStorage.setItem("content-test-seeded", "1");
    localStorage.setItem(storageKey, JSON.stringify(discovered));
    localStorage.setItem(studyKey, JSON.stringify({ lastScene: "briefing", review: [spotId], answers: { [spotId]: 1 } }));
    sessionStorage.setItem("nsc-edu-003.assessment.v1.briefing", JSON.stringify(previousDraft));
    sessionStorage.setItem("nsc-edu-003.teacher.v1", JSON.stringify({
      scene: "briefing", duration: 15, step: 3, large: false, groups: {},
    }));
  }, { storageKey, studyKey, discovered, spotId: firstClue.id, previousDraft });
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", error => problems.push(error.message));
  page.on("response", response => { if (response.status() >= 400) problems.push(response.url()); });
  const editionText = `콘텐츠 판본 ${contentEdition}`;
  const hasEdition = async selector => {
    const badge = page.locator(`${selector} [data-content-edition]`).first();
    assert.equal(await badge.textContent(), editionText);
    assert.equal(await badge.getAttribute("data-content-edition"), contentEdition);
  };
  await page.goto(new URL("#student", site).href);
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  const welcome = page.locator(".guide-welcome");
  await welcome.evaluate(img => img.decode());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === 320));
  assert.equal(await page.locator('meta[name="culture-spot-content-edition"]').getAttribute("content"), contentEdition);
  await page.getByRole("link", { name: /작업 전 브리핑/ }).tap();
  await hasEdition("#main");
  await page.locator(".observe-guide img").scrollIntoViewIfNeeded();
  await page.locator(".observe-guide img").evaluate(img => img.decode());
  assert.equal(await page.locator("#total-count").textContent(), "16 / 16");
  await page.locator("#clues button").first().tap();
  assert.match(await page.locator("#notebook-body p").first().textContent(), /관찰한 사실/);
  assert.equal(await page.locator(".practice-choices button").nth(1).getAttribute("aria-pressed"), "true");
  await page.getByRole("button", { name: "복습 목록에서 빼기" }).waitFor();
  await page.getByRole("button", { name: "마무리 평가로 이동" }).tap();
  const feedback = page.locator(".assessment-feedback");
  await feedback.waitFor();
  await feedback.locator("img").scrollIntoViewIfNeeded();
  await feedback.locator("img").evaluate(img => img.decode());
  assert.equal(await page.locator("#assessment-answer-3").inputValue(), previousDraft.answers[2]);
  await page.getByRole("button", { name: "학생용 활동지 인쇄" }).tap();
  await hasEdition("#text-worksheet");
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));

  await page.goto(new URL("#classroom", site).href);
  await page.locator(".classroom-scene").last().waitFor();
  await hasEdition("#classroom");
  for (const scene of scenes) {
    const section = page.locator(`#classroom-${scene.id}`);
    await section.getByText("장면 출처와 적용 범위", { exact: true }).tap();
    assert.match(await section.locator(".scene-provenance").textContent(), new RegExp(courseContents[scene.id].source));
    assert.equal(await section.locator(".classroom-clue").count(), scene.spots.length);
    for (const [index, spot] of scene.spots.entries()) {
      const clue = section.locator(".classroom-clue").nth(index);
      assert.ok((await clue.textContent()).includes(spot.observation));
      assert.equal(await clue.locator(".learning-point").textContent(), spot.learningPoint);
    }
  }
  await page.getByRole("button", { name: "QR 코드", exact: true }).tap();
  await page.getByRole("dialog").waitFor();
  await hasEdition("#classroom-qr");
  await page.getByRole("dialog").getByRole("button", { name: "닫기" }).tap();
  await page.getByText("강사용 수업 구성", { exact: true }).tap();
  await page.getByRole("button", { name: "토론 자료 인쇄" }).tap();
  await page.emulateMedia({ media: "print" });
  assert.ok(await page.locator("#classroom .content-edition").isVisible());
  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.getByRole("link", { name: "교사용 수업 모드" }).tap();
  await hasEdition("#teach");
  await page.getByRole("heading", { name: "토론", exact: true }).waitFor();
  assert.equal(await page.locator("#teacher-stage-title").textContent(), "토론");
  await page.getByRole("button", { name: "강사용 채점지 인쇄" }).tap();
  await hasEdition("#text-worksheet");
  assert.ok((await page.locator("#text-worksheet").textContent()).includes(sceneAssessments[first.id].example));
  assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey), discovered);
  assert.deepEqual(problems, []);
  console.log(`PASS ${safari ? "iPhone WebKit" : "Android Chrome"}: four scenes, shared edition and citations, guide assets, same-edition prints and previous records`);
} finally {
  await browser.close();
}
