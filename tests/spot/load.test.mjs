// CULTURE SPOT SP · synthetic classroom load on the loopback mock server.
// 100 synthetic participants from one address (like one classroom Wi-Fi). Not a physical pilot.
import assert from "node:assert/strict";
import test from "node:test";
import { createSpotServer, loadContentFiles } from "../../server/spot-server.mjs";

const files = loadContentFiles();
const INSTRUCTOR = "load-instructor-token-synthetic-0001";
const START = Date.parse("2027-01-02T10:00:00Z");

async function start() {
  const clock = { t: START };
  const server = createSpotServer({ ...files, instructorToken: INSTRUCTOR, now: () => clock.t });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const timings = [];
  const call = async (method, path, { body, token, headers = {} } = {}) => {
    const init = { method, headers: { ...headers } };
    if (token) init.headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) { init.body = JSON.stringify(body); init.headers["Content-Type"] = "application/json"; }
    const t0 = performance.now();
    const response = await fetch(base + path, init);
    const text = await response.text();
    timings.push(performance.now() - t0);
    return { status: response.status, json: text ? JSON.parse(text) : null };
  };
  const close = () => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); });
  return { server, clock, call, close, timings };
}

const p95 = values => [...values].sort((a, b) => a - b)[Math.floor(values.length * 0.95)];

for (const size of [10, 30, 100, 300]) {
  test(`합성 ${size}명 교실: 같은 주소에서 참가·제출·중복·재접속·공개·집계`, async t => {
    const app = await start();
    t.after(app.close);
    const { call, server, clock, timings } = app;
    const created = await call("POST", "/api/spot/sessions", { body: { contentId: "spot-daily-3" }, headers: { "X-Spot-Instructor": INSTRUCTOR } });
    const { sessionId, joinCode, instructorKey, projectorKey } = created.json;

    const joins = await Promise.all(Array.from({ length: size }, () => call("POST", "/api/spot/join", { body: { joinCode } })));
    assert.ok(joins.every(r => r.status === 200), "every synthetic participant joins from one address");
    const tokens = joins.map(r => r.json.participantToken);
    assert.equal(new Set(tokens).size, size);

    await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "explore", sceneId: "office" } });
    const regions = files.content.scenes[0].regions.map(r => r.id);
    const choiceFor = (i, r) => ((i + r) % 3 === 0 ? "opportunity" : "practice");
    const expected = Object.fromEntries(regions.map(id => [id, { practice: 0, opportunity: 0 }]));
    const posts = [];
    tokens.forEach((token, i) => regions.forEach((regionId, r) => {
      expected[regionId][choiceFor(i, r)] += 1;
      posts.push(call("POST", `/api/spot/sessions/${sessionId}/responses`, { token, body: { regionId, choiceId: choiceFor(i, r) } }));
    }));
    const submitted = await Promise.all(posts);
    assert.ok(submitted.every(r => r.status === 201), `${size * 4} submissions accepted`);

    // Duplicate storm: everyone presses 제출 again with the other choice. Nothing changes.
    const dupes = await Promise.all(tokens.map((token, i) => call("POST", `/api/spot/sessions/${sessionId}/responses`, { token, body: { regionId: regions[0], choiceId: choiceFor(i, 0) === "practice" ? "opportunity" : "practice" } })));
    assert.ok(dupes.every((r, i) => r.status === 409 && r.json.choiceId === choiceFor(i, 0)), "duplicates rejected, first answer kept");

    // Reconnect and polling rounds: no response is re-sent.
    const before = server.spotStats().responsePosts;
    for (let round = 0; round < 3; round += 1) {
      const states = await Promise.all(tokens.map(token => call("GET", `/api/spot/sessions/${sessionId}/state`, { token })));
      assert.ok(states.every(r => r.status === 200 && Object.keys(r.json.submitted).length === 4));
    }
    const rejoined = await Promise.all(tokens.slice(0, 5).map(token => call("POST", "/api/spot/join", { token, body: { joinCode } })));
    assert.ok(rejoined.every(r => r.status === 200 && Object.keys(r.json.submitted).length === 4));
    assert.equal(server.spotStats().responsePosts, before, "no re-sent responses on reconnect or polling");

    await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "reveal" } });
    const agg = await call("GET", `/api/spot/sessions/${sessionId}/aggregate`, { token: projectorKey });
    assert.equal(agg.status, 200);
    for (const id of regions) {
      const cell = agg.json.regions[id];
      const rare = Object.values(expected[id]).some(n => n > 0 && n < 3);
      if (size >= 5 && !rare) {
        assert.equal(cell.shown, true, `${id} shown`);
        assert.deepEqual({ practice: cell.practice, opportunity: cell.opportunity }, expected[id]);
        assert.equal(cell.total, size);
      } else {
        assert.equal(cell.shown, false);
        assert.equal("practice" in cell, false);
      }
    }
    const reveals = await Promise.all(tokens.map(token => call("GET", `/api/spot/sessions/${sessionId}/reveal?sceneId=office`, { token })));
    assert.ok(reveals.every(r => r.status === 200 && r.json.regions.length === 4));

    // A 30-minute lesson keeps the session; after the 120-minute retention it is gone.
    clock.t = START + 30 * 60_000; server.spotSweep();
    assert.equal((await call("GET", `/api/spot/sessions/${sessionId}/state`, { token: instructorKey })).status, 200);
    clock.t = START + 121 * 60_000; server.spotSweep();
    assert.equal((await call("GET", `/api/spot/sessions/${sessionId}/state`, { token: instructorKey })).status, 404);

    const worst = p95(timings);
    t.diagnostic(`${size}명: 요청 ${timings.length}건, p95 ${worst.toFixed(1)}ms, 최대 ${Math.max(...timings).toFixed(1)}ms`);
    // Everyone fires at once here (a worst-case burst), so the largest class gets a wider bound.
    const bound = size >= 300 ? 4000 : 1500;
    assert.ok(worst < bound, `p95 under ${bound}ms (was ${worst.toFixed(1)}ms)`);
  });
}

test("합성 300명 교실: 3초마다 고르게 나눠 오는 상태 확인(실제 수업 리듬)에서 응답이 빠르다", async t => {
  const app = await start();
  t.after(app.close);
  const { call, timings } = app;
  const created = await call("POST", "/api/spot/sessions", { body: { contentId: "spot-daily-3" }, headers: { "X-Spot-Instructor": INSTRUCTOR } });
  const { sessionId, joinCode, instructorKey } = created.json;
  const tokens = [];
  for (let i = 0; i < 300; i += 30) {
    const batch = await Promise.all(Array.from({ length: 30 }, () => call("POST", "/api/spot/join", { body: { joinCode } })));
    tokens.push(...batch.map(r => r.json.participantToken));
  }
  await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "explore" } });
  timings.length = 0;
  const pending = [];
  const round = 3000;
  const started = performance.now();
  for (let i = 0; i < tokens.length * 2; i += 1) {
    const at = (i % tokens.length) * (round / tokens.length) + Math.floor(i / tokens.length) * round;
    const wait = at - (performance.now() - started);
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
    pending.push(call("GET", `/api/spot/sessions/${sessionId}/state`, { token: tokens[i % tokens.length] }));
    if (i % 60 === 0) pending.push(call("GET", `/api/spot/sessions/${sessionId}/state`, { token: instructorKey }));
  }
  const results = await Promise.all(pending);
  assert.ok(results.every(r => r.status === 200));
  const worst = p95(timings);
  t.diagnostic(`300명 고르게: 요청 ${timings.length}건(6초), p95 ${worst.toFixed(1)}ms, 최대 ${Math.max(...timings).toFixed(1)}ms`);
  assert.ok(worst < 300, `steady p95 under 300ms (was ${worst.toFixed(1)}ms)`);
});
