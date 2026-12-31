import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createTeacherAccess } from "../scripts/teacher-access.mjs";
import { createCultureServer } from "../scripts/serve.mjs";
import { createTeacherStore } from "../scripts/sessions/store.mjs";
import { scenes } from "../public/scenes.mjs";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const base = "http://127.0.0.1:8759/";
const origin = new URL(base);
const env = { CULTURE_SESSION_MODE: "memory" };
const teacherAccess = createTeacherAccess({
  env, origin, store: createTeacherStore(env),
  async authorize({ state, nonce }) {
    return { target: new URL(`/teacher/callback?state=${state}&code=${nonce}`, base).href, verifier: "mock-verifier" };
  },
  async verify({ code }) {
    return { sub: "test-google-sub", nonce: code, email_verified: true, email: "pasionyj@gmail.com" };
  },
});
const server = createCultureServer({ env, teacher: teacherAccess });
await new Promise(resolve => server.listen(Number(origin.port), origin.hostname, resolve));
const chrome = await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || "chrome" });
const safari = await webkit.launch();
const a = await safari.newContext(devices["iPhone 13"]);
const b = await chrome.newContext(devices["Pixel 7"]);
const scene = scenes[0];
const issues = [];

function watch(page) { page.on("pageerror", error => issues.push(error.message)); }

try {
  const teacher = await b.newPage();
  watch(teacher);
  await teacher.goto(new URL("#teach", base).href);
  await teacher.getByText("익명 수업 개설과 반별 집계", { exact: true }).tap();
  assert.equal(await teacher.getByRole("button", { name: "수업 코드 발급" }).count(), 0);
  await teacher.getByRole("link", { name: "Google로 강사 로그인" }).tap();
  await teacher.getByText("익명 수업 개설과 반별 집계", { exact: true }).tap();
  await teacher.getByText("강사로 로그인했습니다.").waitFor();

  async function createRoom() {
    await teacher.getByRole("button", { name: "수업 코드 발급" }).tap();
    await teacher.getByText("집계를 갱신했습니다.", { exact: true }).waitFor();
    return [await teacher.locator("#session-room-list").inputValue(), await teacher.getByLabel("학생 참여 링크").inputValue()];
  }

  const [aCode, aLink] = await createRoom();
  const [bCode, bLink] = await createRoom();
  assert.notEqual(aCode, bCode);
  assert.ok(await teacher.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  async function participate(context, link, index) {
    const page = await context.newPage();
    watch(page);
    await page.goto(link);
    await page.getByRole("button", { name: "수업 참여", exact: true }).tap();
    await page.locator("#session-student").waitFor();
    await page.locator("#clues button").nth(index).tap();
    assert.equal(await page.locator("#notebook-body h3").textContent(), scene.spots[index].title);
    assert.equal(await page.locator("#total-count").textContent(), "1 / 16");
    await page.getByRole("button", { name: "현재 응답 제출" }).tap();
    await page.getByText(/^제출 완료/).waitFor();
    await page.reload();
    await page.getByText(/^제출 완료/).waitFor();
    assert.equal(await page.locator("#total-count").textContent(), "1 / 16");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    return page;
  }

  await participate(a, aLink, 0);
  const secondRoom = await participate(b, bLink, 1);
  const switched = await participate(a, bLink, 1);
  await switched.getByRole("button", { name: "개별 탐색으로 돌아가기" }).tap();
  await switched.locator("#student-scenes a").first().tap();
  assert.equal(await switched.locator("#total-count").textContent(), "0 / 16");

  async function checkRoom(code, counts, foundIndex) {
    await teacher.locator("#session-room-list").selectOption(code);
    await teacher.getByRole("button", { name: "집계 새로고침" }).tap();
    await teacher.getByText(counts, { exact: true }).waitFor();
    const cards = teacher.locator(".session-results summary");
    assert.match(await cards.nth(foundIndex).textContent(), new RegExp(`단서 발견 ${foundIndex + 1}/${foundIndex + 1}`));
    assert.match(await cards.nth(1 - foundIndex).textContent(), /단서 발견 0\//);
  }
  await checkRoom(aCode, "참여 1명 · 제출 1명", 0);
  await checkRoom(bCode, "참여 2명 · 제출 2명", 1);
  await teacher.getByRole("button", { name: "참여 종료" }).tap();
  await teacher.getByText("수업 참여를 종료했습니다.", { exact: true }).waitFor();
  await secondRoom.getByRole("button", { name: "현재 응답 제출" }).tap();
  await secondRoom.getByText("이 수업의 참여 시간이 끝났습니다.", { exact: true }).waitFor();
  for (const code of [bCode, aCode]) {
    await teacher.locator("#session-room-list").selectOption(code);
    await teacher.getByRole("button", { name: "수업 기록 삭제" }).waitFor();
    teacher.once("dialog", dialog => dialog.accept());
    await teacher.getByRole("button", { name: "수업 기록 삭제" }).tap();
    await teacher.getByText("수업 기록을 삭제했습니다.", { exact: true }).waitFor();
  }
  await secondRoom.goto(bLink);
  await secondRoom.getByRole("button", { name: "수업 참여", exact: true }).tap();
  await secondRoom.getByText("수업을 찾을 수 없거나 삭제됐습니다.", { exact: true }).waitFor();
  await teacher.getByRole("button", { name: "강사 로그아웃" }).tap();
  await teacher.getByText("익명 수업 개설과 반별 집계", { exact: true }).tap();
  await teacher.getByRole("link", { name: "Google로 강사 로그인" }).waitFor();
  assert.deepEqual(issues, []);
  console.log("PASS iPhone 13 WebKit and Pixel 7 Chrome: join, clue, submit, reload, switch room, aggregate, close and delete.");
} finally {
  await Promise.all([chrome.close(), safari.close()]);
  await new Promise(resolve => server.close(resolve));
}
