import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { classroomOrigin, contentEdition, sceneAssessments } from "../public/course.mjs";
import { scenes } from "../public/scenes.mjs";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const base = new URL(process.env.CULTURE_SPOT_TEST_URL ?? "http://127.0.0.1:18748/");
const safari = process.env.CULTURE_SPOT_ENGINE === "webkit";
const printDir = !safari && process.env.CULTURE_SPOT_ASSESSMENT_PDF_DIR;
const browser = safari ? await webkit.launch()
  : await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined });
const device = devices[safari ? "iPhone 13" : "Pixel 7"];
const errors = [];
const decodedDir = printDir && await mkdtemp(join(tmpdir(), "culture-assessment-"));
const pdfs = { student: [], teacher: [], guide: [] };
const decoder = decodedDir && join(decodedDir, "decode-qr");
if (printDir) {
  await mkdir(printDir, { recursive: true });
  const swift = fileURLToPath(new URL("./decode-qr.swift", import.meta.url));
  execFileSync("swiftc", [swift, "-o", decoder]);
}

async function capturePrint(page, button, item, audience, duration) {
  await button.click();
  const sheet = page.locator("#text-worksheet");
  assert.match(await sheet.locator("h1").textContent(), new RegExp(item.title));
  assert.equal(await sheet.locator("[data-content-edition]").textContent(), `콘텐츠 판본 ${contentEdition}`);
  const hasRubric = audience === "teacher";
  assert.equal(await sheet.locator(".response-line").count(), audience === "student" ? 3 : 0);
  const printed = await sheet.textContent();
  assert.equal(printed.includes("응답 예시 ·"), hasRubric);
  assert.equal(printed.includes("0점은"), hasRubric);
  assert.equal(printed.includes("내 답변"), false);
  if (audience === "guide") {
    assert.ok(printed.includes(`${duration}분 진행안`), printed);
    assert.ok(printed.includes("준비물") && printed.includes("투사·토론 질문"));
    assert.ok(item.spots.every(spot => printed.includes(spot.lesson.discussion)));
  }
  const expectedUrl = new URL(`#play-${item.id}`, classroomOrigin).href;
  assert.equal(await sheet.locator("a").getAttribute("href"), expectedUrl);
  if (printDir) {
    const path = join(decodedDir, `${item.id}-${audience}.pdf`);
    const raster = join(decodedDir, `${item.id}-${audience}`);
    await page.pdf({ path, format: "A4" });
    const info = execFileSync("pdfinfo", [path], { encoding: "utf8" });
    assert.match(info, /^Pages:\s+1$/m);
    execFileSync("pdftoppm", ["-f", "1", "-l", "1", "-r", "180", "-png", "-singlefile", path, raster]);
    const qr = execFileSync(decoder, [`${raster}.png`], { encoding: "utf8" });
    assert.equal(qr.trim(), expectedUrl);
    pdfs[audience].push(path);
  }
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  assert.ok(!(await sheet.isVisible()));
}

try {
  const context = await browser.newContext({ ...device, viewport: { width: 320, height: 740 } });
  await context.addInitScript(() => { window.print = () => {}; });
  const student = await context.newPage();
  const teacher = await context.newPage();
  for (const page of [student, teacher]) page.on("pageerror", error => errors.push(error.message));
  await student.goto(base.href);
  await teacher.goto(new URL("#teach", base).href);
  await student.addStyleTag({ content: "html { font-size: 200%; }" });
  for (const [index, item] of scenes.entries()) {
    await student.locator("#scene-list button").nth(index).click();
    const assessment = student.locator("#scene-assessment");
    await student.getByRole("button", { name: "마무리 평가로 이동" }).tap();
    const criterion = sceneAssessments[item.id];
    const feedback = assessment.locator(".assessment-feedback");
    const submit = assessment.getByRole("button", { name: "피드백 확인" });
    const responses = assessment.getByRole("textbox");
    assert.equal(await feedback.isVisible(), false);
    assert.deepEqual(await assessment.locator("label").allTextContents(),
      criterion.criteria.map(({ label, prompt }) => `${label} · ${prompt}`));
    await submit.tap();
    assert.equal(await responses.first().getAttribute("aria-invalid"), "true");
    assert.equal(await feedback.isVisible(), false);
    for (const [answerIndex, { complete }] of criterion.criteria.entries()) {
      await responses.nth(answerIndex).fill(complete);
    }
    await submit.tap();
    await feedback.waitFor();
    assert.equal(await feedback.locator(".assessment-example").textContent(), criterion.example);
    assert.equal(await feedback.locator(".assessment-answer").count(), 3);
    assert.match(await feedback.textContent(), /0–2점/);
    for (const dimension of criterion.criteria) {
      assert.ok((await feedback.textContent()).includes(`1점 · ${dimension.partial}`));
      assert.ok((await feedback.textContent()).includes(`2점 · ${dimension.complete}`));
    }
    assert.equal(await student.evaluate(() => document.activeElement.id), "assessment-feedback-title");
    await responses.first().fill("<b>관찰 메모</b>");
    assert.equal(await feedback.isVisible(), false);
    await submit.tap();
    assert.match(await feedback.locator(".assessment-answer").first().textContent(), /<b>관찰 메모<\/b>/);
    assert.equal(await feedback.locator(".assessment-answer b").count(), 0);
    assert.ok(await student.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await capturePrint(student, assessment.getByRole("button", { name: "학생용 활동지 인쇄" }), item, "student");
    await teacher.locator("#teacher-scene").selectOption(item.id);
    await capturePrint(teacher, teacher.getByRole("button", { name: "강사용 채점지 인쇄" }), item, "teacher");
    const duration = [10, 15, 30][index % 3];
    await teacher.locator("#teacher-duration").selectOption(String(duration));
    await capturePrint(teacher, teacher.getByRole("button", { name: "교사용 수업 안내 인쇄" }), item, "guide", duration);
  }
  await student.reload();
  await student.getByRole("button", { name: "마무리 평가로 이동" }).tap();
  assert.equal(await student.locator("#assessment-answer-1").inputValue(), "<b>관찰 메모</b>");
  assert.equal(await student.locator(".assessment-feedback").isVisible(), true);
  await student.locator("#scene-list button").first().tap();
  await student.getByRole("button", { name: "마무리 평가로 이동" }).tap();
  assert.equal(await student.locator("#assessment-answer-2").inputValue(), sceneAssessments.briefing.criteria[1].complete);
  assert.equal(await student.locator("#total-count").textContent(), "0 / 16");

  for (let i = 0; i < 3; i++) await teacher.locator("#teacher-next").click();
  const rubric = teacher.locator(".assessment-kit details");
  assert.equal(await rubric.getAttribute("open"), null);
  await teacher.getByText("문항과 0–2점 채점 기준", { exact: true }).click();
  assert.ok((await rubric.innerText()).includes(sceneAssessments["operating-experience"].criteria[2].complete));
  assert.deepEqual(errors, []);

  if (printDir) {
    for (const audience of ["student", "teacher", "guide"]) {
      execFileSync("pdfunite", [...pdfs[audience], join(printDir, `culture-spot-${audience}-assessment-v${contentEdition}.pdf`)]);
    }
  }
  console.log(`${safari ? "WebKit iPhone 13" : "Chromium Pixel 7"}: 네 장면 응답·피드백·복구, 320px·200%, 학생용·강사용 인쇄 자료 검증${printDir ? ", A4 12쪽 QR 해독" : ""}`);
} finally {
  await browser.close();
  if (decodedDir) await rm(decodedDir, { recursive: true, force: true });
}
