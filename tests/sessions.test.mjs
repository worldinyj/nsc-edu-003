import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { test } from "node:test";
import { createSessionApi } from "../scripts/sessions/api.mjs";
import { scenes } from "../public/scenes.mjs";

const token = () => randomBytes(32).toString("hex");
const teacher = token();
const [a1, a2, b1] = [token(), token(), token()];
const [scene, other] = scenes;
const [first, second] = scene.spots;
const draft = (id, choice) => ({ clues: [id], answers: { [id]: choice } });

test("anonymous rooms isolate data and enforce expiry, retention, and deletion", async t => {
  let now = 0;
  const env = { CULTURE_SESSION_MODE: "memory", CULTURE_SESSION_HOST_KEY: teacher };
  const api = createSessionApi({ env, now: () => now });
  const server = createServer((req, res) => void api(req, res, req.url));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const root = `http://127.0.0.1:${server.address().port}/api/sessions`;

  async function send(path, method, bearer, body, status = 200) {
    const headers = {};
    if (bearer) headers.Authorization = `Bearer ${bearer}`;
    if (body) headers["Content-Type"] = "application/json";
    const response = await fetch(root + path, { method, headers, body: body && JSON.stringify(body) });
    assert.equal(response.status, status, `${method} ${path}`);
    assert.equal(response.headers.get("cache-control"), "no-store");
    return response.json();
  }

  assert.deepEqual(await send("/status", "GET"), { enabled: true });
  const options = { scene: scene.id, minutes: 15 };
  await send("", "POST", a1, options, 403);
  const [a, b] = await Promise.all([send("", "POST", teacher, options, 201), send("", "POST", teacher, options, 201)]);
  assert.notEqual(a.code, b.code);
  await Promise.all([send(`/${a.code}/join`, "POST", a1), send(`/${a.code}/join`, "POST", a2), send(`/${b.code}/join`, "POST", b1)]);
  await send(`/${b.code}/submit`, "POST", a1, draft(first.id, 0), 403);
  await send(`/${a.code}/submit`, "POST", a1, draft(other.spots[0].id, 0), 400);
  await send(`/${a.code}/submit`, "POST", a1, { ...draft(first.id, 0), studentName: "synthetic" }, 400);
  await Promise.all([
    send(`/${a.code}/submit`, "POST", a1, draft(first.id, 1)),
    send(`/${a.code}/submit`, "POST", a2, draft(first.id, 0)),
    send(`/${b.code}/submit`, "POST", b1, draft(second.id, 2)),
  ]);
  assert.equal((await send(`/${a.code}/join`, "POST", a1)).submitted, true);
  await send(`/${a.code}/submit`, "POST", a1, draft(first.id, 0));
  await send(`/${b.code}`, "GET", a.owner, null, 403);
  await send(`/${b.code}`, "DELETE", a.owner, null, 403);
  await send(`/${b.code}`, "GET", b1, null, 403);
  const getA = () => send(`/${a.code}`, "GET", a.owner);
  const getB = () => send(`/${b.code}`, "GET", b.owner);
  const [classA, classB] = await Promise.all([getA(), getB()]);
  assert.deepEqual([classA.participants, classA.respondents, classA.results[0].choices], [2, 2, [2, 0, 0]]);
  assert.deepEqual([classB.participants, classB.respondents, classB.results[0].found, classB.results[1].choices], [1, 1, 0, [0, 0, 1]]);
  assert.equal(classA.results[1].found, 0);
  assert.ok(!JSON.stringify(classA).includes(a1));
  now = 1000;
  await send(`/${a.code}/close`, "POST", a.owner);
  await send(`/${a.code}/join`, "POST", a1, null, 410);
  assert.equal((await getA()).status, "closed");
  assert.equal((await getA()).purgeAt, now + 86400000);
  now = b.expiresAt;
  await send(`/${b.code}/submit`, "POST", b1, draft(second.id, 0), 410);
  assert.equal((await getB()).status, "closed");
  await send(`/${a.code}`, "DELETE", a.owner);
  await send(`/${a.code}`, "GET", a.owner, null, 404);
  assert.equal((await getB()).respondents, 1);
  now = b.expiresAt + 86400000;
  await send(`/${b.code}`, "GET", b.owner, null, 410);
});
