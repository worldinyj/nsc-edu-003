import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { scenes } from "../public/scenes.mjs";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const site = new URL(process.env.CULTURE_SPOT_TEST_URL ?? "http://127.0.0.1:8745/");
const publicRoot = "https://culture-spot.ai.studio/";
const work = await mkdtemp(join(tmpdir(), "culture-spot-student-"));
const decoder = fileURLToPath(new URL("./decode-qr.swift", import.meta.url));
const chrome = await chromium.launch({ channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined });
const safari = await webkit.launch();
const issues = [];

function observe(page) {
  page.on("pageerror", error => issues.push(error.message));
  page.on("response", response => {
    if (response.status() >= 400) issues.push(response.url());
  });
}

async function firstClue(page, scene) {
  await page.getByRole("heading", { name: scene.title, exact: true }).waitFor();
  assert.ok(await page.getByRole("button", { name: new RegExp(`장면 .* ${scene.title}`) })
    .evaluate(button => button.getAttribute("aria-pressed") === "true"));
  const image = page.locator("#scene-image");
  await image.evaluate(img => img.decode());
  assert.equal(await image.getAttribute("src"), scene.image.replace("/assets/", "/assets/mobile/"));
  await image.scrollIntoViewIfNeeded();
  const rect = await image.boundingBox();
  const clue = scene.spots[0];
  await page.touchscreen.tap(rect.x + rect.width * clue.x / 100, rect.y + rect.height * clue.y / 100);
  assert.equal(await page.locator("#notebook-body h3").textContent(), clue.title);
  assert.equal(await page.locator("#total-count").textContent(), "1 / 16");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

try {
  const teacher = await chrome.newContext();
  await teacher.grantPermissions(["clipboard-read", "clipboard-write"]);
  const page = await teacher.newPage();
  observe(page);
  await page.goto(new URL("#classroom", site).href);
  const picker = page.getByLabel("공유할 화면");
  const choices = ["#classroom", "#student", ...scenes.map(scene => `#play-${scene.id}`)];
  assert.deepEqual(await picker.locator("option").evaluateAll(items => items.map(item => item.value)), choices);

  const decoded = new Map();
  for (const hash of choices) {
    await picker.selectOption(hash);
    await page.getByRole("button", { name: "공유 링크 복사", exact: true }).click();
    await page.getByText("교실 공유 링크를 복사했습니다.", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), new URL(hash, site).href);
    await page.getByRole("button", { name: "QR 코드", exact: true }).click();
    const dialog = page.getByRole("dialog");
    const code = dialog.getByRole("img");
    await code.evaluate(img => img.decode());
    const picturePath = join(work, `${hash.slice(1)}.png`);
    await code.screenshot({ path: picturePath });
    const scanned = execFileSync("swift", [decoder, picturePath], { encoding: "utf8" }).trim();
    assert.equal(scanned, new URL(hash, publicRoot).href);
    assert.equal(await dialog.getByRole("link").getAttribute("href"), scanned);
    assert.ok(await dialog.getByRole("button", { name: "QR 인쇄" }).isEnabled());
    decoded.set(hash, new URL(new URL(scanned).hash, site).href);
    await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  }

  for (const [browser, device] of [[safari, "iPhone 13"], [chrome, "Pixel 7"]]) {
    const startContext = await browser.newContext(devices[device]);
    const start = await startContext.newPage();
    observe(start);
    await start.goto(decoded.get("#student"));
    await start.getByRole("heading", { name: "학생용 시작 화면" }).waitFor();
    await start.getByText(/한 장면에 약 3–5분/).waitFor();
    const navigation = start.getByRole("navigation", { name: "학생용 장면 선택" });
    assert.equal(await navigation.getByRole("link").count(), 4);
    await navigation.getByRole("link", { name: /작업 전 브리핑/ }).tap();
    await firstClue(start, scenes[0]);
    await startContext.close();

    for (const scene of scenes) {
      const context = await browser.newContext(devices[device]);
      const phone = await context.newPage();
      observe(phone);
      const address = decoded.get(`#play-${scene.id}`);
      const response = await phone.goto(address);
      assert.equal(response.status(), 200);
      assert.equal(phone.url(), address);
      assert.ok(!(await phone.getByRole("heading", { name: "학생용 시작 화면" }).isVisible()));
      await firstClue(phone, scene);
      await phone.reload();
      assert.equal(await phone.locator("#total-count").textContent(), "1 / 16");
      assert.equal(await phone.locator("#scene-image").getAttribute("src"), scene.image.replace("/assets/", "/assets/mobile/"));
      await context.close();
    }
    console.log(`PASS ${device}: start screen and first clue, all four scanned scene links and touch clues, progress restored`);
  }
  assert.deepEqual(issues, []);
  console.log("PASS six rendered QR codes, teacher link copy, scene labels and print controls, no browser errors");
} finally {
  await Promise.all([chrome.close(), safari.close()]);
}
