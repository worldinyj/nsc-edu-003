import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { classroomOrigin, sceneAssessments } from "../public/course.mjs";
import { scenes } from "../public/scenes.mjs";
import { teacherTestSite } from "./teacher-context.mjs";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const helper = await teacherTestSite();
const base = helper.base;
const safari = process.env.CULTURE_SPOT_ENGINE === "webkit";
const printDir = !safari && process.env.CULTURE_SPOT_ASSESSMENT_PDF_DIR;
const browser = safari ? await webkit.launch()
  : await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined });
const device = devices[safari ? "iPhone 13" : "Pixel 7"];
const errors = [];
const decodedDir = printDir && await mkdtemp(join(tmpdir(), "culture-assessment-"));
const pdfs = { student: [], teacher: [] };
if (printDir) await mkdir(printDir, { recursive: true });

async function capturePrint(page, button, item, audience) {
  await button.click();
  const sheet = page.locator("#text-worksheet");
  assert.match(await sheet.locator("h1").textContent(), new RegExp(item.title));
  const hasRubric = audience === "teacher";
  assert.equal(await sheet.locator(".response-line").count(), hasRubric ? 0 : 3);
  const printed = await sheet.textContent();
  assert.equal(printed.includes("응답 예시 ·"), hasRubric);
  assert.equal(printed.includes("0점은"), hasRubric);
  const expectedUrl = new URL(`#play-${item.id}`, classroomOrigin).href;
  assert.equal(await sheet.locator("a").getAttribute("href"), expectedUrl);
  if (printDir) {
    const path = join(decodedDir, `${item.id}-${audience}.pdf`);
    const raster = join(decodedDir, `${item.id}-${audience}`);
    await page.pdf({ path, format: "A4" });
    const info = execFileSync("pdfinfo", [path], { encoding: "utf8" });
    assert.match(info, /^Pages:\s+1$/m);
    execFileSync("pdftoppm", ["-f", "1", "-l", "1", "-r", "180", "-png", "-singlefile", path, raster]);
    const decoder = fileURLToPath(new URL("./decode-qr.swift", import.meta.url));
    const qr = execFileSync("swift", [decoder, `${raster}.png`], { encoding: "utf8" });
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
  await helper.signIn(context);
  const teacher = await context.newPage();
  for (const page of [student, teacher]) page.on("pageerror", error => errors.push(error.message));
  await student.goto(base.href);
  await teacher.goto(new URL("#teach", base).href);
  await student.addStyleTag({ content: "html { font-size: 200%; }" });
  for (const [index, item] of scenes.entries()) {
    await student.locator("#scene-list button").nth(index).click();
    const assessment = student.locator("#scene-assessment");
    await assessment.locator(":scope > summary").click();
    const criterion = sceneAssessments[item.id];
    assert.equal(await assessment.locator(".assessment-feedback").getAttribute("open"), null);
    assert.deepEqual(await assessment.locator("ol li p").allTextContents(), criterion.criteria.map(({ prompt }) => prompt));
    await assessment.locator(".assessment-feedback summary").click();
    assert.equal(await assessment.locator(".assessment-feedback p").textContent(), criterion.example);
    assert.ok(await student.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await capturePrint(student, assessment.getByRole("button", { name: "학생용 활동지 인쇄" }), item, "student");
    await teacher.locator("#teacher-scene").selectOption(item.id);
    await capturePrint(teacher, teacher.getByRole("button", { name: "강사용 채점지 인쇄" }), item, "teacher");
  }
  assert.equal(await student.locator("#total-count").textContent(), "0 / 16");

  for (let i = 0; i < 3; i++) await teacher.locator("#teacher-next").click();
  const rubric = teacher.locator(".assessment-kit details");
  assert.equal(await rubric.getAttribute("open"), null);
  await teacher.getByText("문항과 0–2점 채점 기준", { exact: true }).click();
  assert.ok((await rubric.innerText()).includes(sceneAssessments["operating-experience"].criteria[2].complete));
  assert.deepEqual(errors, []);

  if (printDir) {
    for (const audience of ["student", "teacher"]) {
      execFileSync("pdfunite", [...pdfs[audience], join(printDir, `culture-spot-${audience}-assessment-v0.11.0.pdf`)]);
    }
  }
  console.log(`${safari ? "WebKit iPhone 13" : "Chromium Pixel 7"}: 네 장면 마무리 평가, 320px·200%, 학생용·강사용 인쇄 자료 검증${printDir ? ", A4 8쪽 QR 해독" : ""}`);
} finally {
  await browser.close();
  await helper.close();
}
