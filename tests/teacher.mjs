import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { followUpCases } from "../public/course.mjs";
import { scenes } from "../public/scenes.mjs";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const site = new URL(process.env.CULTURE_SPOT_TEST_URL ?? "http://127.0.0.1:8747/");
const chrome = await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined });
const safari = await webkit.launch();
const errors = [];
const teacherUrl = new URL("#teach", site).href;

function observe(page) {
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    if (response.status() >= 400) errors.push(response.url());
  });
}

async function stage(page, label) {
  await page.getByRole("heading", { level: 2, name: label, exact: true }).waitFor();
  assert.equal(await page.locator("#teacher-steps [aria-current=step]").textContent(), label);
}

try {
  const desktop = await chrome.newContext();
  await desktop.grantPermissions(["clipboard-read", "clipboard-write"]);
  const page = await desktop.newPage();
  observe(page);
  await page.goto(new URL("#classroom", site).href);
  await page.getByRole("link", { name: "교사용 수업 모드" }).press("Enter");
  await stage(page, "준비");
  const scene = scenes[3];
  await page.getByLabel("수업 장면").selectOption(scene.id);
  await page.getByRole("group", { name: "수업 설정" }).getByLabel("수업 시간").selectOption("30");
  assert.match(await page.locator("#teacher-time").textContent(), /4분 \/ 전체 30분/);
  assert.equal(await page.locator("#teacher-stage .classroom-map").count(), 0);
  assert.equal(await page.locator("#teacher-stage .teacher-questions").count(), 0);
  await page.getByRole("button", { name: "큰 글씨", exact: true }).press("Enter");
  assert.equal(await page.getByRole("button", { name: "큰 글씨", exact: true }).getAttribute("aria-pressed"), "true");

  await page.getByRole("button", { name: "학생용 링크 복사" }).press("Enter");
  await page.getByText("학생용 장면 링크를 복사했습니다.").waitFor();
  const studentUrl = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(studentUrl, new URL("#play-operating-experience", site).href);
  await page.getByRole("button", { name: "학생용 QR 코드" }).press("Enter");
  const dialog = page.getByRole("dialog", { name: scene.title, exact: true });
  await dialog.getByRole("img").evaluate(img => img.decode());
  assert.equal(await dialog.getByRole("link").getAttribute("href"),
    "https://culture-spot.ai.studio/#play-operating-experience");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "개별 탐색 시작" }).press("Enter");
  await stage(page, "개별 탐색");
  assert.equal(await page.locator("#teacher-stage .classroom-map").count(), 0);
  assert.ok(!(await page.getByLabel("수업 장면").isVisible()));
  await page.getByRole("button", { name: "결과 공개", exact: true }).press("Enter");
  await stage(page, "결과 공개");
  await page.locator("#teacher-stage img").evaluate(img => img.decode());
  assert.equal(await page.locator("#teacher-stage .blob").count(), 4);
  assert.equal(await page.locator("#teacher-stage .classroom-clue").count(), 4);
  assert.equal(await page.locator("#teacher-stage .classroom-question").count(), 0);
  assert.match(await page.locator("#teacher-stage-body").textContent(), /가상 참가자 40명/);

  await page.reload();
  await stage(page, "결과 공개");
  assert.match(await page.locator("#teacher-time").textContent(), /운전경험 학습 회의.*6분 \/ 전체 30분/);
  assert.equal(await page.getByRole("button", { name: "큰 글씨", exact: true }).getAttribute("aria-pressed"), "true");
  await page.getByRole("button", { name: "토론 시작" }).press("Enter");
  await stage(page, "토론");
  assert.deepEqual(await page.locator(".teacher-questions li p").allTextContents(),
    scene.spots.map(spot => spot.lesson.discussion));
  assert.equal(await page.locator("#teacher-stage .case-exercise h3").textContent(), followUpCases[scene.id].title);
  await page.locator("#teacher-stage .case-feedback summary").press("Enter");
  assert.deepEqual(await page.locator("#teacher-stage .case-criteria li").allTextContents(),
    followUpCases[scene.id].criteria);
  await page.reload();
  await stage(page, "토론");
  assert.equal(await page.locator("#teacher-stage .case-exercise h3").textContent(), followUpCases[scene.id].title);
  await page.getByRole("button", { name: "이전 단계" }).press("Enter");
  await stage(page, "결과 공개");
  await page.getByRole("button", { name: "토론 시작" }).press("Enter");
  await page.getByRole("button", { name: "수업 마치기" }).press("Enter");
  await stage(page, "준비");
  await page.getByText("수업을 마쳤습니다.").waitFor();

  const mobileContext = await safari.newContext(devices["iPhone 13"]);
  const phone = await mobileContext.newPage();
  observe(phone);
  await phone.goto(teacherUrl);
  await stage(phone, "준비");
  await phone.getByLabel("수업 장면").selectOption("handover");
  await phone.getByRole("group", { name: "수업 설정" }).getByLabel("수업 시간").selectOption("10");
  await phone.getByRole("button", { name: "개별 탐색 시작" }).tap();
  await stage(phone, "개별 탐색");
  await phone.getByRole("button", { name: "결과 공개", exact: true }).tap();
  await stage(phone, "결과 공개");
  await phone.getByRole("button", { name: "토론 시작" }).tap();
  await stage(phone, "토론");
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await phone.getByRole("link", { name: "교실 공유 화면", exact: true }).tap();
  await phone.getByRole("heading", { name: "교실 공유", exact: true }).waitFor();

  const student = await mobileContext.newPage();
  observe(student);
  await student.goto(studentUrl);
  await student.getByRole("heading", { name: scene.title, exact: true }).waitFor();
  assert.ok(!(await student.getByRole("heading", { name: "교사용 수업 모드" }).isVisible()));
  assert.ok(!(await student.getByRole("link", { name: "교실 공유", exact: true }).isVisible()));
  if (!(await student.locator("#clues button").first().isVisible())) {
    await student.getByRole("button", { name: "단서 보기", exact: true }).tap();
  }
  await student.locator("#clues button").first().tap();
  assert.equal(await student.locator("#total-count").textContent(), "1 / 16");
  assert.deepEqual(errors, []);
  console.log("PASS teacher mode: four steps, times, projection, QR/link, reload, keyboard and iPhone touch, return and student first clue");
} finally {
  await Promise.all([chrome.close(), safari.close()]);
}
