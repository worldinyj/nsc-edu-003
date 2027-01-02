// QR encoder (public/spot/spot-qr.mjs). Structural checks always run; a decode check runs where jsQR is installed
// (CI installs it for tests only; it is never a runtime dependency).
import assert from "node:assert/strict";
import test from "node:test";
import { encodeQr, qrSvg } from "../../public/spot/spot-qr.mjs";

const JOIN = "https://spot.example.test/spot/#join=ABC234"; // synthetic address
let jsQR = null;
try { jsQR = (await import("jsqr")).default; } catch { jsQR = null; }

function finderOk(m, x0, y0) {
  for (let dy = 0; dy < 7; dy += 1) for (let dx = 0; dx < 7; dx += 1) {
    const d = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
    if (m[y0 + dy][x0 + dx] !== (d !== 2)) return false;
  }
  return true;
}

test("QR 구조: 버전·크기·세 개의 위치 패턴·타이밍 패턴", () => {
  const { version, size, modules } = encodeQr(JOIN);
  assert.equal(size, version * 4 + 17);
  assert.ok(version >= 2 && version <= 4, `join link fits a small QR (v${version})`);
  assert.ok(finderOk(modules, 0, 0) && finderOk(modules, size - 7, 0) && finderOk(modules, 0, size - 7));
  for (let i = 8; i < size - 8; i += 1) { assert.equal(modules[6][i], i % 2 === 0); assert.equal(modules[i][6], i % 2 === 0); }
  assert.equal(modules[size - 8][8], true, "dark module");
  assert.throws(() => encodeQr("x".repeat(400)), /qr-too-long/);
});

test("QR SVG: 순백 바탕, 4모듈 여백, 검은 모듈만, 접근 이름", () => {
  const svg = qrSvg(JOIN, { label: "참가 <QR>" });
  const { size } = encodeQr(JOIN);
  assert.match(svg, new RegExp(`viewBox="0 0 ${size + 8} ${size + 8}"`));
  assert.match(svg, /<rect width="\d+" height="\d+" fill="#fff"\/>/);
  assert.match(svg, /fill="#000"/);
  assert.match(svg, /aria-label="참가 &lt;QR&gt;"/);
  const coords = [...svg.matchAll(/M(\d+) (\d+)h1/g)].map(m => [Number(m[1]), Number(m[2])]);
  assert.ok(coords.length > 100);
  assert.ok(coords.every(([x, y]) => x >= 4 && y >= 4 && x < size + 4 && y < size + 4), "nothing inside the quiet zone");
});

test("QR 해독: jsQR로 읽으면 원래 주소가 나온다 (버전 1~10)", { skip: jsQR ? false : "jsqr not installed here (CI installs it)" }, () => {
  for (const text of ["A", JOIN, "http://127.0.0.1:8740/spot/#join=K7M2QP", "참가 코드 ABC234", "x".repeat(120), "y".repeat(200)]) {
    const { size, modules } = encodeQr(text);
    const scale = 5, full = (size + 8) * scale;
    const px = new Uint8ClampedArray(full * full * 4).fill(255);
    modules.forEach((row, y) => row.forEach((dark, x) => {
      if (!dark) return;
      for (let dy = 0; dy < scale; dy += 1) for (let dx = 0; dx < scale; dx += 1) {
        const i = (((y + 4) * scale + dy) * full + (x + 4) * scale + dx) * 4;
        px[i] = px[i + 1] = px[i + 2] = 0;
      }
    }));
    assert.equal(jsQR(px, full, full)?.data, text);
  }
});
