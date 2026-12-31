import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const safari = process.env.CULTURE_SPOT_ENGINE === "webkit";
const browser = safari ? await webkit.launch()
  : await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined });
const device = devices[safari ? "iPhone 13" : "Pixel 7"];
const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const site = process.env.CULTURE_SPOT_TEST_URL;
const target = site ? new URL("./pilot.html", site).href : new URL("../dist/pilot.html", import.meta.url).href;
const errors = [];

try {
  const context = await browser.newContext({ ...device, viewport: { width: 320, height: 740 }, acceptDownloads: true });
  const page = await context.newPage();
  const external = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => { if (/^https?:/.test(request.url()) && !request.url().startsWith(site ?? "file:")) external.push(request.url()); });
  if (site) {
    await page.goto(new URL("#teach", site).href);
    await page.getByRole("link", { name: "강사 이용 안내" }).tap();
    await page.waitForURL(target + "#instructor-guide");
    await page.getByRole("heading", { name: "강사 이용 안내" }).waitFor();
    await page.getByRole("link", { name: "교사용 수업 모드 열기" }).tap();
    await page.getByRole("link", { name: "파일럿 관찰 기록지" }).tap();
    await page.waitForURL(target);
  } else await page.goto(target);
  assert.equal(await page.locator("#pilot-release").textContent(), version);
  assert.equal(await page.locator("#pilot-edition").textContent(), "0.12.0");
  await page.getByRole("link", { name: "수업 중 문제 해결과 문의" }).tap();
  await page.getByRole("heading", { name: "수업 중 문제 해결과 문의" }).waitFor();
  assert.equal(await page.getByRole("link", { name: /GitHub Issues/ }).getAttribute("href"), "https://github.com/worldinyj/nsc-edu-003/issues");
  const fill = async values => {
    for (const [name, value] of Object.entries(values)) {
      await page.locator(`[name="${name}"]`).fill(String(value));
    }
  };
  const fakeClass = {
    classCode: "pilot-a", date: "2027-01-01", participants: 10, qrAttempts: 9, qrOpened: 8,
    started: 9, completed: 7, blocked: 2, timingObserved: 5, times: "24, 18, 41, 30",
    score0: 1, score1: 2, score2: 3, actualMinutes: 17,
  };
  await fill(fakeClass);
  await page.locator('[name="scene"]').selectOption("handover");
  await page.locator('[name="issue"]').selectOption("evidence");
  const clue = page.locator('[name="clue"]');
  const firstClue = await clue.locator("option").nth(1).getAttribute("value");
  await clue.selectOption(firstClue);
  await page.locator('[name="inquiry"]').selectOption("learning");
  await page.locator('[name="impact"]').selectOption("blocked");
  assert.match(await page.locator("#follow-up").textContent(), /^우선 수정/);
  for (const [id, value] of [
    ["qr-rate", "88.9%"], ["start-rate", "90.0%"], ["completion-rate", "77.8%"],
    ["blocked-rate", "20.0%"], ["first-clue-median", "27.0초 (4명)"], ["within-30", "60.0%"], ["overtime", "2분"], ["evidence-rate", "50.0%"],
  ]) assert.equal(await page.locator("#" + id).textContent(), value);

  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok((await page.getByRole("button", { name: "집계 CSV 저장" }).boundingBox()).height >= 44);

  const exportButton = page.getByRole("button", { name: "집계 CSV 저장" });
  await fill({ qrOpened: 10 });
  await exportButton.click();
  assert.equal(await page.locator("#form-status").textContent(), "QR 접속 성공 인원은 QR 시도 인원 이하여야 합니다.");
  assert.ok(await page.locator('[name="qrOpened"]').evaluate(input => input === document.activeElement));
  await fill({ qrOpened: 8, score0: "", score1: 2, score2: 3 });
  await exportButton.click();
  assert.match(await page.locator("#form-status").textContent(), /모두 정수/);
  await fill(fakeClass);
  await page.reload();
  assert.equal(await page.locator('[name="classCode"]').inputValue(), fakeClass.classCode);
  assert.equal(await page.locator('[name="times"]').inputValue(), fakeClass.times);
  assert.equal(await page.locator("#first-clue-median").textContent(), "27.0초 (4명)");

  async function exportCsv(expectedName) {
    const downloaded = page.waitForEvent("download");
    await exportButton.click();
    const file = await downloaded;
    assert.equal(file.suggestedFilename(), expectedName);
    const [header, data] = (await readFile(await file.path(), "utf8")).trim().split("\r\n");
    return Object.fromEntries(header.split(",").map((name, index) => [name, data.split(",")[index]]));
  }
  const csv = await exportCsv("culture-spot-pilot-PILOT-A-2027-01-01.csv");
  assert.equal(csv.scene, "handover");
  assert.equal(csv.class_code, "PILOT-A");
  assert.equal(csv.first_visit_observed_count, "5");
  assert.equal(csv.timed_count, "4");
  assert.equal(csv.first_clue_median_seconds, "27.0");
  assert.equal(csv.evidence_full_pct, "50.0");
  assert.equal(csv.main_issue, "evidence");
  assert.equal(csv.overtime_minutes, "2");
  assert.equal(csv.observed_clue_id, firstClue);
  assert.equal(csv.main_inquiry, "learning");
  assert.equal(csv.lesson_impact, "blocked");
  assert.equal(csv.content_edition, "0.12.0");
  assert.ok(!Object.hasOwn(csv, "times"));

  page.once("dialog", dialog => dialog.dismiss());
  await page.getByRole("button", { name: "이 수업 기록 비우기" }).click();
  assert.equal(await page.locator('[name="classCode"]').inputValue(), "pilot-a");
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "이 수업 기록 비우기" }).click();
  await page.reload();
  assert.equal(await page.locator('[name="classCode"]').inputValue(), "");

  await fill({ classCode: "PILOT-B", date: "2027-01-01", participants: 2, qrAttempts: 0, qrOpened: 0, started: 0, completed: 0, blocked: 0 });
  await page.locator('[name="qrMode"]').selectOption("none");
  assert.equal(await page.locator("#qr-rate").textContent(), "미측정");
  assert.equal(await page.locator("#completion-rate").textContent(), "미측정");
  assert.equal(await page.locator("#evidence-rate").textContent(), "미측정");
  const second = await exportCsv("culture-spot-pilot-PILOT-B-2027-01-01.csv");
  assert.equal(second.qr_open_pct, "");
  assert.equal(second.evidence_graded, "");
  assert.equal(second.overtime_minutes, "");
  assert.equal(second.observed_clue_id, "");
  assert.equal(second.started_pct, "0.0");

  const restricted = await browser.newContext(device);
  await restricted.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException("Simulated", "QuotaExceededError"); };
  });
  const blocked = await restricted.newPage();
  blocked.on("pageerror", error => errors.push(error.message));
  await blocked.goto(target);
  await blocked.locator('[name="classCode"]').fill("PILOT-C");
  assert.match(await blocked.locator("#storage-status").textContent(), /임시 저장을 사용할 수 없습니다/);
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  console.log(`${safari ? "WebKit" : "Chromium"}: 수업 지원·가상 두 수업·초과 시간·단서·문의·CSV·복구·320px/200% 검증`);
} finally {
  await browser.close();
}
