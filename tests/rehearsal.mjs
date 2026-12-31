import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { followUpCases, sceneAssessments } from "../public/course.mjs";
import { teacherTestSite } from "./teacher-context.mjs";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const helper = await teacherTestSite({ enablePilot: true });
const base = helper.base;
const safari = process.env.CULTURE_SPOT_ENGINE === "webkit";
const browser = safari ? await webkit.launch()
  : await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined });
const withSound = process.env.CULTURE_SPOT_REHEARSAL_SOUND === "yes";
const errors = [];
const remote = [];
const item = "handover";
const simulated = [];
const track = page => {
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.origin !== base.origin && /^https?:$/.test(url.protocol)) remote.push(url.origin);
  });
};
const sceneUrl = hash => new URL(hash, base);
const start = new Date("2027-01-01T09:00:00+09:00");

try {
  const teacher = await browser.newContext({ acceptDownloads: true });
  if (!safari) await teacher.grantPermissions(["clipboard-read", "clipboard-write"]);
  let teacherSoundRequests = 0;
  await helper.signIn(teacher);
  const host = await teacher.newPage();
  teacher.on("request", request => {
    if (new URL(request.url()).pathname.includes("/assets/sound/")) teacherSoundRequests++;
  });
  const learner = await browser.newContext(devices[safari ? "iPhone 13" : "Pixel 7"]);
  const phone = await learner.newPage();
  track(host);
  track(phone);
  await host.addInitScript(() => { window.print = () => {}; });
  await host.goto(sceneUrl("#teach").href);
  assert.ok(await host.locator(".dori-check").isVisible());
  await phone.goto(sceneUrl("#student").href);
  assert.ok(await phone.locator(".dori-wave").isVisible());
  assert.match(await phone.locator(".dori-banner").evaluate(el => getComputedStyle(el).backgroundImage), /classroom-desk\.webp/);
  await host.clock.install({ time: start });
  const first = new Date(+start + 60_000);
  await host.clock.pauseAt(first);
  await host.locator("#teacher-scene").selectOption(item);
  await host.locator("#teacher-duration").selectOption("15");

  async function stage(name, elapsedBefore, minutes, log = true) {
    assert.equal(await host.locator("#teacher-stage-title").textContent(), name);
    assert.match(await host.locator("#teacher-time").textContent(), new RegExp(`${minutes}분 / 전체 15분`));
    assert.equal(await host.evaluate(() => Date.now()), +first + elapsedBefore * 60_000);
    if (log) simulated.push({ name, from: elapsedBefore, to: elapsedBefore + minutes });
  }
  async function advance(minutes) {
    await host.clock.fastForward(minutes * 60_000);
    await host.locator("#teacher-next").click();
  }
  async function copiedLink(button, expected, scope = host) {
    await button.click();
    const fallback = scope.getByRole("textbox", { name: /공유 주소|복사할 역할 링크/ }).filter({ visible: true });
    const note = scope.getByRole("status").filter({ hasText: /복사했습니다|길게 누르거나 선택/ });
    await note.first().waitFor();
    if (await fallback.count()) assert.equal(await fallback.first().inputValue(), expected.href);
    else if (!safari) assert.equal(await host.evaluate(() => navigator.clipboard.readText()), expected.href);
    else assert.match(await note.first().textContent(), /복사했습니다/);
  }

  async function enableSound(page) {
    await page.locator(".sound-settings > summary").click();
    await page.getByRole("button", { name: "배경음", exact: true }).click();
    await page.getByRole("button", { name: "효과음", exact: true }).click();
    await page.locator(".sound-settings > summary").click();
  }
  async function verifyPhoneMusic(playing) {
    await phone.waitForFunction(expectPlayback => {
      const music = document.querySelector("[data-game-sound=music]");
      return music && (expectPlayback ? !music.paused && music.currentTime > 0 : music.paused);
    }, playing);
  }
  async function verifyCue(name) {
    await phone.waitForFunction(cue => document.querySelector(`[data-game-sound="${cue}"]`)?.currentTime > 0, name);
  }

  await stage("준비", 0, 2);
  if (withSound) await enableSound(host);
  assert.ok(await host.getByText(/기존 QR은 공개판 그림을 엽니다/).isVisible());
  const localGame = sceneUrl("#play-handover");
  await copiedLink(host.getByRole("button", { name: "학생용 링크 복사", exact: true }), localGame);
  await host.getByRole("button", { name: "학생용 QR 코드", exact: true }).click();
  const qrDialog = host.getByRole("dialog");
  assert.equal(await qrDialog.getByRole("link").getAttribute("href"), "https://culture-spot.ai.studio/#play-handover");
  await qrDialog.getByRole("button", { name: "닫기", exact: true }).click();
  await host.getByRole("button", { name: "학생용 활동지 인쇄" }).click();
  assert.equal(await host.locator("#text-worksheet .response-line").count(), 3);
  await host.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await host.getByRole("button", { name: "강사용 채점지 인쇄" }).click();
  assert.match(await host.locator("#text-worksheet").textContent(), /0점은/);
  await host.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await advance(2);

  await stage("개별 탐색", 2, 5);
  await phone.goto(localGame.href);
  if (withSound) {
    await enableSound(phone);
    await verifyPhoneMusic(true);
  }
  const clues = phone.locator("#clues button");
  await clues.first().waitFor();
  await clues.first().tap();
  if (withSound) await verifyCue("clue");
  for (let i = 1; i < 4; i++) await clues.nth(i).tap();
  if (withSound) await verifyCue("complete");
  assert.equal(await phone.locator("#total-count").textContent(), "4 / 16");
  await phone.locator(".practice summary").click();
  await phone.locator(".practice-choices button").first().click();
  assert.ok(await phone.locator(".practice-feedback").isVisible());
  await phone.getByRole("button", { name: "복습 목록에 담기" }).click();
  await advance(5);

  await stage("결과 공개", 7, 3);
  assert.equal(await host.locator("#teacher-stage .blob").count(), 4);
  assert.match(await host.locator("#teacher-stage-body").textContent(), /가상 참가자 40명/);
  assert.equal(await host.locator(".teacher-pilot").count(), 0);
  await advance(3);

  await stage("토론", 10, 5);
  const [role1, role2] = followUpCases[item].turns.map(([role]) => role);
  const localRole = sceneUrl("#role-handover-1");
  await copiedLink(host.getByRole("button", { name: role1 + " 링크 복사" }), localRole, host.locator(".teacher-roles"));
  await phone.goto(localRole.href);
  await phone.getByRole("heading", { name: role1, exact: true }).waitFor();
  if (withSound) await verifyPhoneMusic(false);
  await phone.getByLabel("발표할 문장", { exact: true }).fill("미확인 항목 · 인수 담당자가 다음 브리핑 전까지 확인");
  await phone.getByRole("link", { name: role2, exact: true }).click();
  await phone.getByRole("heading", { name: role2, exact: true }).waitFor();
  if (withSound) await verifyPhoneMusic(false);
  assert.equal(await phone.getByLabel("발표할 문장", { exact: true }).inputValue(), "");
  await phone.getByRole("link", { name: role1, exact: true }).click();
  await phone.getByRole("button", { name: "발표 문장 복사" }).click();
  await phone.locator("#role-copy-status").filter({ hasText: /복사/ }).waitFor();
  await phone.getByRole("link", { name: "그림과 단서 보기" }).click();
  if (withSound) await verifyPhoneMusic(true);
  await phone.locator("#scene-assessment > summary").click();
  if (withSound) await verifyPhoneMusic(false);
  const assessment = phone.locator("#scene-assessment");
  assert.ok(await assessment.locator(".dori-look").isVisible());
  assert.equal(await assessment.locator(".assessment-feedback").getAttribute("open"), null);
  assert.equal(await assessment.locator("ol li p").nth(1).textContent(), sceneAssessments[item].criteria[1].prompt);
  await assessment.locator(".assessment-feedback summary").click();
  assert.equal(await assessment.locator(".assessment-feedback p").textContent(), sceneAssessments[item].example);
  if (withSound) {
    await verifyCue("review");
    await verifyPhoneMusic(false);
  }
  await phone.reload();
  assert.equal(await phone.locator("audio").count(), 0);
  assert.equal(await phone.locator("#total-count").textContent(), "4 / 16");
  await phone.locator("#review-box > summary").click();
  assert.ok(await phone.locator("#review-list button").filter({ hasText: "교대 인수인계" }).isVisible());

  const groups = host.getByRole("group", { name: "모둠 발표 확인" }).getByRole("spinbutton");
  await groups.nth(0).fill("3");
  await groups.nth(0).press("Tab");
  await groups.nth(1).fill("2");
  await groups.nth(1).press("Tab");
  for (const [score, count] of [1, 2, 3].entries()) {
    await host.getByLabel(`근거 확인 ${score}점 인원`).fill(String(count));
  }
  await host.getByLabel("근거 확인 2점 인원").press("Tab");
  await host.reload();
  await stage("토론", 10, 5, false);
  assert.equal(await groups.nth(1).inputValue(), "2");
  assert.equal(await host.getByLabel("근거 확인 2점 인원").inputValue(), "3");
  const popup = host.waitForEvent("popup");
  await host.getByRole("button", { name: "평가 집계와 함께 파일럿 기록지 열기" }).click();
  const record = await popup;
  track(record);
  await record.getByRole("heading", { name: "교사용 화면의 평가 집계" }).waitFor();
  await record.getByRole("button", { name: "이 기록에 반영" }).click();
  assert.equal(await record.locator('[name="scene"]').inputValue(), item);
  assert.equal(await record.locator('[name="minutes"]').inputValue(), "15");
  for (const [score, expected] of ["1", "2", "3"].entries()) {
    assert.equal(await record.locator(`[name="score${score}"]`).inputValue(), expected);
  }
  const participants = {
    classCode: "REHEARSAL-A", date: "2027-01-01", participants: "10", qrAttempts: "9", qrOpened: "8",
    started: "9", completed: "7", blocked: "2", timingObserved: "5", times: "18,24,30,41",
  };
  for (const [name, value] of Object.entries(participants)) await record.locator(`[name="${name}"]`).fill(value);
  assert.equal(await record.locator("#evidence-rate").textContent(), "50.0%");
  assert.equal(await record.locator("#within-30").textContent(), "60.0%");
  await record.reload();
  assert.equal(await record.locator('[name="score2"]').inputValue(), "3");
  assert.equal(await record.locator('#first-clue-median').textContent(), "27.0초 (4명)");
  const downloading = record.waitForEvent("download");
  await record.getByRole("button", { name: "집계 CSV 저장" }).click();
  const download = await downloading;
  assert.match(download.suggestedFilename(), /^culture-spot-pilot-REHEARSAL-A/);
  const [header, data] = (await readFile(await download.path(), "utf8")).trim().split("\r\n");
  const result = Object.fromEntries(header.split(",").map((name, index) => [name, data.split(",")[index]]));
  assert.equal(result.evidence_graded, "6");
  assert.equal(result.evidence_score_2, "3");
  assert.equal(result.completed_pct_of_started, "77.8");
  assert.ok(!Object.hasOwn(result, "times"));
  await advance(5);
  assert.equal(await host.evaluate(() => Date.now()), +first + 15 * 60_000);
  assert.equal(await host.locator("#teacher-stage-title").textContent(), "준비");
  assert.equal(await host.locator("#teacher-status").textContent(), "수업을 마쳤습니다.");
  assert.deepEqual(errors, []);
  assert.deepEqual(remote, []);
  assert.equal(teacherSoundRequests, 0);
  assert.equal(await host.locator("audio").count(), 0);
  assert.equal(await record.locator("audio").count(), 0);
  console.log(JSON.stringify({ engine: safari ? "WebKit" : "Chromium", simulated, withSound, teacherSoundRequests, evidence: "3/6", firstWithin30: "3/5", remoteRequests: 0 }));
} finally {
  await browser.close();
  await helper.close();
}
