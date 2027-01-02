// CULTURE SPOT SP · privacy notice page (draft, before operator approval).
// Loopback mock server with synthetic settings only; checks the page is served safely and says what the code does.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createSpotServer, loadContentFiles } from "../../server/spot-server.mjs";

const files = loadContentFiles();
const INSTRUCTOR = "test-instructor-token-synthetic-0001";
const read = path => readFileSync(new URL(`../../public/spot/${path}`, import.meta.url), "utf8");

async function start() {
  const server = createSpotServer({ ...files, instructorToken: INSTRUCTOR });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const close = () => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); });
  return { base, close };
}

test("GET /privacy.html: 200 HTML with the security headers and the key statements", async t => {
  const app = await start();
  t.after(app.close);
  const res = await fetch(`${app.base}/privacy.html`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /^text\/html/);
  const csp = res.headers.get("content-security-policy");
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /style-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("referrer-policy"), "no-referrer");
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  const text = await res.text();
  assert.match(text, /<html lang="ko">/);
  assert.match(text, /<h1[^>]*>개인정보 안내<\/h1>/);
  assert.match(text, /초안 · 운영 승인 전/);
  assert.match(text, /href="\.\/spot\.css"/);
  assert.doesNotMatch(text, /<script|\sstyle=|\son[a-z]+=|<style/i, "no inline script or style (CSP)");
  for (const sentence of [
    "교육생의 이름, 연락처, 기기 정보는 받지 않아요.",
    "무작위 토큰", "토큰의 해시값",
    "영역별 선택",
    "숫자를 숨겨서",
    "120분이 지나거나 강사가 지우면",
    "이 기기의 브라우저에만 저장돼요",
    "‘처음부터 다시’",
    "강사만 Google 계정으로 로그인",
    "수업을 진행한 강사",
  ]) assert.ok(text.includes(sentence), sentence);
});

test("HEAD /privacy.html has no body; the page names no company", async t => {
  const app = await start();
  t.after(app.close);
  const head = await fetch(`${app.base}/privacy.html`, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  const text = read("privacy.html");
  assert.doesNotMatch(text, /주식회사|\(주\)|㈜|Inc\.|Corp/);
});

test("index.html and 404.html link to the privacy notice in their footers", () => {
  const footer = html => /<footer[^>]*>([\s\S]*?)<\/footer>/.exec(html)?.[1] ?? "";
  assert.match(footer(read("index.html")), /<a href="\.\/privacy\.html">개인정보 안내<\/a>/);
  assert.match(footer(read("404.html")), /<a href="\/privacy\.html">개인정보 안내<\/a>/);
});

test("the served index.html keeps the footer link", async t => {
  const app = await start();
  t.after(app.close);
  const res = await fetch(`${app.base}/`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /href="\.\/privacy\.html">개인정보 안내</);
});
