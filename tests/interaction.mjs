import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { followUpCases, roleRoute } from "../public/course.mjs";
import { teacherTestSite } from "./teacher-context.mjs";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const helper = await teacherTestSite();
const base = helper.base;
const safari = process.env.CULTURE_SPOT_ENGINE === "webkit";
const browser = safari ? await webkit.launch()
  : await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined });
const device = devices[safari ? "iPhone 13" : "Pixel 7"];
const errors = [];
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

async function open(context, fragment) {
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(new URL(fragment, base).href);
  return page;
}

try {
  const teacher = await browser.newContext({ ...device, viewport: { width: 320, height: 760 } });
  if (!safari) await teacher.grantPermissions(["clipboard-read", "clipboard-write"]);
  await helper.signIn(teacher);
  const page = await open(teacher, "#teach");
  await page.locator("#teacher-scene").selectOption("handover");
  const share = page.getByRole("button", { name: "인계자 링크 복사" });
  await share.click();
  await page.locator(".teacher-roles [role=status]").filter({ hasText: /복사/ }).waitFor();
  const shared = new URL(roleRoute("handover", 0), base).href;
  if (!safari) assert.equal(await page.evaluate(() => navigator.clipboard.readText()), shared);
  else {
    const fallback = page.getByRole("textbox", { name: "복사할 역할 링크" });
    if (await fallback.isVisible()) assert.equal(await fallback.inputValue(), shared);
    else assert.equal(await page.locator(".teacher-roles [role=status]").textContent(), "역할 링크를 복사했습니다.");
  }

  const student = await browser.newContext({ ...device, viewport: { width: 320, height: 760 } });
  const phone = await open(student, new URL(shared).hash);
  await phone.getByRole("heading", { name: "인계자", exact: true }).waitFor();
  assert.equal(await phone.locator("#role-task").textContent(), followUpCases.handover.turns[0][1]);
  const draft = phone.getByLabel("발표할 문장", { exact: true });
  const prepared = "담당과 시점을 교대 노트에 남깁니다.";
  assert.ok(await phone.locator("#role-copy-response").isDisabled());
  await draft.fill(prepared);
  assert.ok(await phone.locator("#role-copy-response").isEnabled());
  await phone.getByRole("link", { name: "인수자", exact: true }).click();
  await phone.getByRole("heading", { name: "인수자", exact: true }).waitFor();
  assert.equal(await draft.inputValue(), "");
  assert.equal(await phone.locator("#role-task").textContent(), followUpCases.handover.turns[1][1]);
  await phone.getByRole("link", { name: "인계자", exact: true }).click();
  await phone.getByRole("heading", { name: "인계자", exact: true }).waitFor();
  assert.equal(await draft.inputValue(), prepared);
  assert.equal(new URL(phone.url()).search, "");
  assert.equal(new URL(phone.url()).hash, "#role-handover-1");
  assert.ok(await noOverflow(phone));
  await phone.addStyleTag({ content: "html { font-size: 200%; }" });
  assert.ok(await noOverflow(phone));
  assert.ok((await phone.locator("#role-copy-response").boundingBox()).height >= 44);
  await phone.locator("#role-copy-response").click();
  await phone.locator("#role-copy-status").filter({ hasText: /복사/ }).waitFor();
  const copyFallback = phone.getByRole("textbox", { name: "복사할 발표 문장" });
  if (await copyFallback.isVisible()) assert.equal(await copyFallback.inputValue(), `인계자 · ${prepared}`);
  else assert.equal(await phone.locator("#role-copy-status").textContent(), "발표 문장을 복사했습니다.");
  await phone.getByRole("link", { name: "그림과 단서 보기" }).click();
  await phone.locator("#clues button").first().waitFor();
  await phone.locator("#clues button").first().click();
  await phone.locator("#follow-up > summary").click();
  await phone.getByRole("link", { name: "인수자 역할로 시작" }).click();
  await phone.getByRole("heading", { name: "인수자", exact: true }).waitFor();
  await phone.getByRole("link", { name: "그림과 단서 보기" }).click();
  await phone.locator("#clues button").first().waitFor();
  assert.equal(await phone.locator("#total-count").textContent(), "1 / 16");

  for (let i = 0; i < 3; i++) await page.locator("#teacher-next").click();
  const counts = page.getByRole("group", { name: "모둠 발표 확인" });
  const allCounts = counts.getByRole("spinbutton");
  assert.equal(await allCounts.count(), 4);
  await allCounts.nth(0).fill("6");
  await allCounts.nth(0).press("Tab");
  await allCounts.nth(1).fill("4");
  await allCounts.nth(1).press("Tab");
  await allCounts.nth(2).fill("8");
  await allCounts.nth(2).press("Tab");
  assert.equal(await allCounts.nth(2).inputValue(), "6");
  assert.match(await counts.getByRole("status").textContent(), /기준 1 · 4\/6모둠/);
  assert.ok(await noOverflow(page));
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  assert.ok(await noOverflow(page));
  assert.ok((await allCounts.nth(0).boundingBox()).height >= 44);
  await page.reload();
  assert.equal(await allCounts.nth(0).inputValue(), "6");
  assert.equal(await allCounts.nth(1).inputValue(), "4");
  assert.match(await counts.getByRole("status").textContent(), /기준 2 · 6\/6모둠/);
  const another = await browser.newContext(device);
  await helper.signIn(another);
  const separate = await open(another, "#teach");
  for (let i = 0; i < 3; i++) await separate.locator("#teacher-next").click();
  assert.equal(await separate.getByLabel("발표를 들은 모둠 수").inputValue(), "0");
  assert.deepEqual(errors, []);
  console.log(`${safari ? "WebKit iPhone 13" : "Chromium Pixel 7"}: 역할별 링크, 초안 복사·전환, 320px 조작, 모둠 수 제한 및 복구 확인`);
} finally {
  await browser.close();
  await helper.close();
}
