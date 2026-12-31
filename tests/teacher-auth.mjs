import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { createTeacherAccess } from "../scripts/teacher-access.mjs";
import { createCultureServer } from "../scripts/serve.mjs";

const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");
const providerOrigin = new URL("http://127.0.0.1");
const testAccounts = ["teacher", "other", "unverified", "wrong-subject", "wrong-nonce", "wrong-state"];
const account = "instructor@example.test";
const origin = new URL("http://127.0.0.1");
const access = createTeacherAccess({
  origin,
  teacherEmail: account,
  expectedSubject: "teacher-subject",
  async authorize({ state, nonce }) {
    const url = new URL("/authorize", providerOrigin);
    url.searchParams.set("state", state);
    return { target: url.href, verifier: nonce };
  },
  async verify({ code, verifier }) {
    if (!["teacher", "other", "unverified", "wrong-subject", "wrong-nonce"].includes(code)) {
      throw new Error("Unknown test account");
    }
    return {
      sub: code === "wrong-subject" ? "other-subject" : "teacher-subject",
      nonce: code === "wrong-nonce" ? "invalid" : verifier,
      email: code === "other" ? "other@example.test" : account,
      email_verified: code !== "unverified",
    };
  },
});

const server = await createCultureServer({ access, enablePilot: true });
server.listen(0, origin.hostname);
await once(server, "listening");
origin.port = server.address().port;

const provider = createServer((request, response) => {
  const state = new URL(request.url, providerOrigin).searchParams.get("state");
  const links = testAccounts.map(code => {
    const callback = new URL("/teacher/callback", origin);
    callback.searchParams.set("state", code === "wrong-state" ? "invalid" : state);
    callback.searchParams.set("code", code === "wrong-state" ? "teacher" : code);
    return `<p><a href="${callback.href.replaceAll("&", "&amp;")}">${code}</a></p>`;
  });
  response.writeHead(200, { "Content-Type": "text/html" }).end(
    '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Test identity provider</title>' + links.join(""));
});
provider.listen(0, providerOrigin.hostname);
await once(provider, "listening");
providerOrigin.port = provider.address().port;

async function signIn(page, code) {
  const login = page.getByRole("link", { name: "Google로 로그인" });
  assert.equal(await login.evaluate(link => getComputedStyle(link).color), "rgb(255, 255, 255)");
  await login.tap();
  await page.getByRole("link", { name: code, exact: true }).tap();
}

try {
  for (const [engine, profile] of [[chromium, "Pixel 7"], [webkit, "iPhone 13"]]) {
    const browser = await engine.launch(engine === chromium
      ? { channel: process.env.CULTURE_SPOT_CHROME_CHANNEL || undefined } : {});
    try {
      const student = await browser.newContext(devices[profile]);
      const phone = await student.newPage();
      const errors = [];
      phone.on("pageerror", error => errors.push(error.message));
      let response = await phone.goto(new URL("/#play-handover", origin).href);
      assert.equal(response.status(), 200);
      assert.doesNotMatch(await response.text(), /function renderTeacher\(/);
      await phone.locator("#clues button").first().tap();
      assert.equal(await phone.locator("#total-count").textContent(), "1 / 16");
      await phone.reload();
      assert.equal(await phone.locator("#total-count").textContent(), "1 / 16");
      assert.equal(await phone.locator("#teach").count(), 0);
      assert.equal((await student.request.get(new URL("/app.mjs", origin).href)).status(), 404);
      assert.equal((await student.request.get(new URL("/dist-private/teacher.html", origin).href)).status(), 404);
      assert.equal((await student.request.get(new URL("/pilot/", origin).href)).status(), 401);
      await phone.goto(new URL("/#classroom", origin).href);
      assert.equal(await phone.locator("#lesson-planner").count(), 0);
      await phone.goto(new URL("/#teach", origin).href);
      await phone.getByRole("heading", { name: "교사용 로그인" }).waitFor();
      await signIn(phone, "other");
      await phone.getByText("이 Google 계정에는 교사용 권한이 없습니다.").waitFor();
      assert.equal((await student.request.get(new URL("/teacher", origin).href)).status(), 401);
      assert.deepEqual(errors, []);

      const host = await browser.newContext(devices[profile]);
      const page = await host.newPage();
      await page.goto(origin.href);
      const guideButton = page.getByRole("button", { name: "강사용 수업 안내", exact: true });
      await guideButton.tap();
      const guide = page.getByRole("dialog", { name: "강사용 수업 안내" });
      assert.equal(await guide.locator("ol li").count(), 4);
      await guide.getByRole("link", { name: "교사용 수업 모드 열기" }).tap();
      await signIn(page, "teacher");
      await page.getByRole("heading", { name: "교사용 수업 모드" }).waitFor();
      assert.equal(new URL(page.url()).pathname, "/teacher");
      const cookies = await host.cookies();
      assert.ok(cookies.some(cookie => cookie.name === "cs-teacher-session" && cookie.httpOnly && cookie.sameSite === "Lax"));
      const protectedPage = await host.request.get(new URL("/teacher", origin).href);
      assert.equal(protectedPage.headers()["cache-control"], "no-store");
      assert.equal((await host.request.get(new URL("/pilot/", origin).href)).status(), 200);
      await page.locator("#teacher-scene").selectOption("handover");
      await page.locator("#teacher-next").tap();
      await guideButton.tap();
      await guide.getByRole("button", { name: "닫기" }).tap();
      assert.equal(await page.locator("#teacher-stage-title").textContent(), "개별 탐색");
      await page.reload();
      assert.equal(await page.locator("#teacher-stage-title").textContent(), "개별 탐색");
      await page.getByRole("link", { name: "교실 공유 화면" }).tap();
      await page.locator("#lesson-planner").waitFor();
      await page.goto(new URL("/teacher#teach", origin).href);
      const foreignLogout = await host.request.post(new URL("/teacher/logout", origin).href, {
        headers: { Origin: "https://unrelated.example.test" },
      });
      assert.equal(foreignLogout.status(), 403);
      assert.equal((await host.request.get(new URL("/teacher", origin).href)).status(), 200);
      await page.getByRole("button", { name: "로그아웃" }).tap();
      await page.waitForURL(origin.href);
      assert.equal((await host.request.get(new URL("/teacher", origin).href)).status(), 401);
      assert.equal((await host.request.get(new URL("/pilot/", origin).href)).status(), 401);

      for (const code of ["wrong-state", "unverified", "wrong-subject", "wrong-nonce"]) {
        const failed = await browser.newContext(devices[profile]);
        const attempt = await failed.newPage();
        await attempt.goto(new URL("/teacher", origin).href);
        await signIn(attempt, code);
        await attempt.getByText(code === "wrong-state" ? /로그인 요청이 만료/ : /교사용 권한이 없습니다/).waitFor();
        assert.equal((await failed.request.get(new URL("/teacher", origin).href)).status(), 401);
        await failed.close();
      }
      console.log(`PASS ${profile}: 학생 비로그인·강사 안내·지정 계정 허용·다른 계정 차단·세션과 기록지 보호`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await Promise.all([server, provider].map(listener => new Promise(resolve => listener.close(resolve))));
}
