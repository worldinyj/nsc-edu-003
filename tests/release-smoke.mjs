import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { scenes } from "../public/scenes.mjs";

const { chromium, devices } = createRequire(import.meta.url)("playwright");
const site = new URL(process.env.CULTURE_SPOT_TEST_URL);
const publicSite = new URL("https://culture-spot.ai.studio/");
const temp = await mkdtemp(join(tmpdir(), "culture-spot-release-"));
const decoder = join(temp, "decode-qr");
let browser;

function decode(path) {
  return execFileSync(decoder, [path], { encoding: "utf8", timeout: 8000 }).trim();
}

async function printPdf(page, name) {
  assert.equal(await page.locator("body").getAttribute("data-release-print"), "called");
  const path = join(temp, `${name}.pdf`);
  await page.emulateMedia({ media: "print" });
  await page.pdf({ path, format: "A4", printBackground: true });
  await page.emulateMedia({ media: "screen" });
  assert.ok((await stat(path)).size > 1000);
  return path;
}

try {
  const swift = fileURLToPath(new URL("./decode-qr.swift", import.meta.url));
  execFileSync("swiftc", [swift, "-o", decoder], { timeout: 30000 });
  browser = await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined });
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  const failures = [];
  page.on("pageerror", error => failures.push(error.message));
  page.on("response", response => {
    if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`);
  });
  await page.addInitScript(() => {
    window.print = () => { document.body.dataset.releasePrint = "called"; };
  });
  assert.equal((await page.goto(site.href)).status(), 200);
  await page.getByRole("button", { name: "단서 보기", exact: true }).click();
  await page.locator("#clues button").first().click();
  assert.equal(await page.locator("#total-count").textContent(), "1 / 16");
  await page.locator(".practice summary").click();
  await page.locator(".practice-choices button").first().click();
  await page.getByText("함께 토론하기", { exact: true }).waitFor();
  await page.getByRole("button", { name: "단서 활동지 인쇄" }).click();
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.locator("#text-worksheet li:visible").count(), 4);
  await printPdf(page, "clues");
  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => {
    delete document.body.dataset.releasePrint;
    window.dispatchEvent(new Event("afterprint"));
  });
  await page.getByRole("link", { name: "교실 공유", exact: true }).click();
  await page.locator(".classroom-question").last().waitFor();
  assert.equal(await page.locator(".classroom-scene").count(), 4);
  assert.equal(await page.locator(".classroom-question").count(), 16);
  for (const image of await page.locator(".classroom-map img").all()) {
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(node => node.decode());
  }
  const picker = page.getByLabel("공유할 화면");
  const hashes = ["#classroom", "#student", ...scenes.map(({ id }) => `#play-${id}`)];
  assert.deepEqual(await picker.locator("option").evaluateAll(items => items.map(item => item.value)), hashes);
  for (const hash of hashes) {
    await picker.selectOption(hash);
    await page.getByRole("button", { name: "QR 코드", exact: true }).click();
    const dialog = page.getByRole("dialog");
    const image = dialog.getByRole("img");
    await image.evaluate(node => node.decode());
    const picture = join(temp, `${hash.slice(1)}.png`);
    await image.screenshot({ path: picture });
    const expected = new URL(hash, publicSite).href;
    assert.equal(decode(picture), expected);
    assert.equal(await dialog.getByRole("link").getAttribute("href"), expected);
    if (hash === "#classroom" || hash === "#play-operating-experience") {
      await dialog.getByRole("button", { name: "QR 인쇄" }).click();
      const printName = `printed-${hash.slice(1)}`;
      const pdf = await printPdf(page, printName);
      const info = execFileSync("pdfinfo", [pdf], { encoding: "utf8", timeout: 8000 });
      assert.match(info, /^Pages:\s+1$/m);
      assert.match(info, /^Page size:.*\(A4\)/m);
      const rendered = join(temp, printName);
      execFileSync("pdftoppm", ["-f", "1", "-l", "1", "-r", "120", "-singlefile", "-png", pdf, rendered], { timeout: 8000 });
      assert.equal(decode(rendered + ".png"), expected);
      await page.evaluate(() => { delete document.body.dataset.releasePrint; });
    }
    await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  }
  await page.getByRole("link", { name: "교사용 수업 모드" }).click();
  for (const name of ["개별 탐색 시작", "결과 공개", "토론 시작"]) {
    await page.getByRole("button", { name, exact: true }).click();
  }
  assert.equal(await page.locator("#teacher-stage-title").textContent(), "토론");
  assert.deepEqual(failures, []);
  const mobile = await browser.newContext({ ...devices["Pixel 7"], serviceWorkers: "block" });
  const phone = await mobile.newPage();
  for (const scene of scenes) {
    const destination = new URL(`#play-${scene.id}`, site);
    const response = await phone.goto(destination.href);
    if (response) assert.equal(response.status(), 200);
    await phone.getByRole("heading", { name: scene.title, exact: true }).waitFor();
    await phone.locator("#scene-image").evaluate(image => image.decode());
    await phone.locator("#clues button").first().tap();
    assert.equal(await phone.locator("#scene-count").textContent(), "1 / 4 발견");
  }
  console.log("PASS game, practice, classroom, teacher, four mobile entries, six decoded QRs and three A4 PDFs");
} finally {
  if (browser) await browser.close();
  await rm(temp, { recursive: true, force: true });
}
