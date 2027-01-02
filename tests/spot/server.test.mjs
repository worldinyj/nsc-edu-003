// CULTURE SPOT SP · loopback session server (track C).
// Every participant here is synthetic (test-made tokens on 127.0.0.1). This is a local mock check,
// not device, classroom or production verification.
import assert from "node:assert/strict";
import { request as httpRequest } from "node:http";
import test from "node:test";
import { JOIN_ALPHABET, createSpotServer, loadContentFiles, withContentBase } from "../../server/spot-server.mjs";

const files = loadContentFiles();
const INSTRUCTOR = "test-instructor-token-synthetic-0001";
const START = Date.parse("2027-01-02T09:00:00Z");

async function start(options = {}) {
  const clock = { t: START };
  const server = createSpotServer({ ...files, instructorToken: INSTRUCTOR, now: () => clock.t, ...options });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, { body, token, headers = {}, raw } = {}) => {
    const init = { method, headers: { ...headers } };
    if (token) init.headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) {
      init.body = raw ?? JSON.stringify(body);
      init.headers["Content-Type"] ??= "application/json";
    }
    const response = await fetch(base + path, init);
    const text = await response.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    return { status: response.status, headers: response.headers, json, text };
  };
  const close = () => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); });
  return { server, clock, base, call, close };
}

// Raw request so "../" is not normalised away by fetch.
function rawGet(base, path) {
  const { port } = new URL(base);
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: "127.0.0.1", port, path, method: "GET" }, res => {
      const chunks = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString("utf8"), headers: res.headers }));
    });
    req.on("error", reject);
    req.end();
  });
}

const ORIGIN = "https://spot.example.test"; // synthetic approved-mode origin, never a real host
const APPROVED = { mode: "approved", approved: true, origin: ORIGIN, instructorAuth: () => true };
const createApproved = (call, contentId = "spot-daily-3") => call("POST", "/api/spot/sessions", { body: { contentId }, headers: { Origin: ORIGIN } });

async function createSession(call, contentId = "spot-daily-3") {
  return call("POST", "/api/spot/sessions", { body: { contentId }, headers: { "X-Spot-Instructor": INSTRUCTOR } });
}

test("전체 흐름: 세션 생성→참가→탐색→제출→중복 409→공개→프로젝터 집계 (합성 참가자 8명)", async t => {
  const app = await start();
  t.after(app.close);
  const { call } = app;

  const denied = await call("POST", "/api/spot/sessions", { body: { contentId: "spot-daily-3" }, headers: { "X-Spot-Instructor": "wrong-token-wrong-token" } });
  assert.equal(denied.status, 401);

  const created = await createSession(call);
  assert.equal(created.status, 201);
  const { sessionId, joinCode, instructorKey, projectorKey, expiresAt } = created.json;
  assert.match(joinCode, new RegExp(`^[${JOIN_ALPHABET}]{6}$`));
  assert.doesNotMatch(joinCode, /[0O1IL]/);
  assert.equal(Buffer.from(instructorKey, "base64url").length, 16);
  assert.equal(Buffer.from(projectorKey, "base64url").length, 16);
  assert.equal(expiresAt, new Date(START + 120 * 60_000).toISOString());

  const synthetic = [];
  for (let i = 0; i < 8; i += 1) {
    const joined = await call("POST", "/api/spot/join", { body: { joinCode: joinCode.toLowerCase() } });
    assert.equal(joined.status, 200);
    assert.deepEqual(joined.json.submitted, {});
    assert.equal(joined.json.phase, "lobby");
    assert.equal(joined.json.contentId, "spot-daily-3");
    synthetic.push(joined.json.participantToken);
  }
  assert.equal(new Set(synthetic).size, 8);

  const early = await call("POST", `/api/spot/sessions/${sessionId}/responses`, { token: synthetic[0], body: { regionId: "office-r1", choiceId: "practice" } });
  assert.equal(early.status, 409);
  assert.equal(early.json.phase, "lobby");

  const instructorState = await call("GET", `/api/spot/sessions/${sessionId}/state`, { token: instructorKey });
  assert.deepEqual(instructorState.json, { phase: "lobby", sceneId: "office", participants: 8, joinCode, progress: { "office-r1": 0, "office-r2": 0, "office-r3": 0, "office-r4": 0 } });
  const projectorState = await call("GET", `/api/spot/sessions/${sessionId}/state`, { token: projectorKey });
  assert.deepEqual(projectorState.json, { phase: "lobby", sceneId: "office", joinCode, participants: 8 });

  const notInstructor = await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: synthetic[0], body: { phase: "explore" } });
  assert.equal(notInstructor.status, 403);
  const explore = await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "explore", sceneId: "office" } });
  assert.equal(explore.status, 200);
  assert.equal(explore.json.phase, "explore");

  // Synthetic pattern: office-r1 7 practice / 1 opportunity (rare cell), office-r4 5/3 (shown), office-r2 only 6 answer.
  const plan = { "office-r1": i => (i === 0 ? "opportunity" : "practice"), "office-r4": i => (i < 5 ? "practice" : "opportunity"), "office-r2": i => (i < 6 ? "opportunity" : null) };
  for (const [regionId, pick] of Object.entries(plan)) {
    for (let i = 0; i < synthetic.length; i += 1) {
      const choiceId = pick(i);
      if (!choiceId) continue;
      const posted = await call("POST", `/api/spot/sessions/${sessionId}/responses`, { token: synthetic[i], body: { regionId, choiceId } });
      assert.equal(posted.status, 201);
      assert.deepEqual(posted.json, { regionId, choiceId });
    }
  }
  const duplicate = await call("POST", `/api/spot/sessions/${sessionId}/responses`, { token: synthetic[0], body: { regionId: "office-r1", choiceId: "practice" } });
  assert.equal(duplicate.status, 409);
  assert.deepEqual({ regionId: duplicate.json.regionId, choiceId: duplicate.json.choiceId }, { regionId: "office-r1", choiceId: "opportunity" });

  const badRegion = await call("POST", `/api/spot/sessions/${sessionId}/responses`, { token: synthetic[1], body: { regionId: "elsewhere-r1", choiceId: "practice" } });
  assert.equal(badRegion.status, 400);
  const badChoice = await call("POST", `/api/spot/sessions/${sessionId}/responses`, { token: synthetic[1], body: { regionId: "meeting-r1", choiceId: "correct" } });
  assert.equal(badChoice.status, 400);

  const before = await call("GET", `/api/spot/sessions/${sessionId}/aggregate`, { token: projectorKey });
  assert.equal(before.status, 403);
  const participantAggregate = await call("GET", `/api/spot/sessions/${sessionId}/aggregate`, { token: synthetic[2] });
  assert.equal(participantAggregate.status, 403);

  const instructorView = await call("GET", `/api/spot/sessions/${sessionId}/aggregate`, { token: instructorKey });
  assert.equal(instructorView.status, 200);
  assert.equal(Object.keys(instructorView.json.regions).length, 12);

  await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "reveal" } });
  const projector = await call("GET", `/api/spot/sessions/${sessionId}/aggregate`, { token: projectorKey });
  assert.equal(projector.status, 200);
  assert.equal(projector.json.participants, 8);
  assert.deepEqual(Object.keys(projector.json.regions), ["office-r1", "office-r2", "office-r3", "office-r4"]);
  assert.deepEqual(projector.json.regions["office-r4"], { shown: true, total: 8, practice: 5, opportunity: 3 });
  assert.deepEqual(projector.json.regions["office-r1"], { shown: false, reason: "rare-cell" });
  assert.deepEqual(projector.json.regions["office-r2"], { shown: false, reason: "complement" });
  assert.deepEqual(projector.json.regions["office-r3"], { shown: false, reason: "sparse-region" });
  assert.equal(JSON.stringify(projector.json).includes(synthetic[0]), false);

  const afterReveal = await call("POST", `/api/spot/sessions/${sessionId}/responses`, { token: synthetic[7], body: { regionId: "office-r3", choiceId: "practice" } });
  assert.equal(afterReveal.status, 409);

  const unknownScene = await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "explore", sceneId: "plant-floor" } });
  assert.equal(unknownScene.status, 400);
});

test("다른 수업 묶음(spot-field-3): 그 묶음의 세 장면만 탐색·제출·공개·집계하고, 묶음 밖 장면·영역은 거부한다 (합성 참가자 6명)", async t => {
  const app = await start();
  t.after(app.close);
  const { call } = app;
  const entry = files.catalog.catalog.find(item => item.contentId === "spot-field-3");
  assert.deepEqual(entry.sceneIds, ["handover", "breakroom", "workshop"]);
  const created = await createSession(call, "spot-field-3");
  assert.equal(created.status, 201);
  const { sessionId, joinCode, instructorKey, projectorKey } = created.json;
  const trainees = [];
  for (let i = 0; i < 6; i += 1) {
    const joined = await call("POST", "/api/spot/join", { body: { joinCode } });
    assert.equal(joined.status, 200);
    assert.equal(joined.json.contentId, "spot-field-3");
    trainees.push(joined.json.participantToken);
  }
  const lobby = (await call("GET", `/api/spot/sessions/${sessionId}/state`, { token: instructorKey })).json;
  assert.equal(lobby.sceneId, "handover", "the set's first scene opens first");
  assert.deepEqual(Object.keys(lobby.progress), ["handover-r1", "handover-r2", "handover-r3", "handover-r4"]);

  assert.equal((await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "explore", sceneId: "office" } })).status, 400, "scene outside the set");
  const explore = await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "explore", sceneId: "workshop" } });
  assert.equal(explore.status, 200);
  assert.equal(explore.json.sceneId, "workshop");
  assert.equal((await call("POST", `/api/spot/sessions/${sessionId}/responses`, { token: trainees[0], body: { regionId: "office-r1", choiceId: "practice" } })).status, 400, "region outside the set");
  // Before reveal, a trainee gets no explanation for a new-scene region.
  assert.equal((await call("GET", `/api/spot/sessions/${sessionId}/reveal?sceneId=workshop`, { token: trainees[0] })).status, 403);
  for (let i = 0; i < trainees.length; i += 1) {
    const posted = await call("POST", `/api/spot/sessions/${sessionId}/responses`, { token: trainees[i], body: { regionId: "workshop-r1", choiceId: i < 3 ? "practice" : "opportunity" } });
    assert.equal(posted.status, 201);
  }
  const instructorAll = (await call("GET", `/api/spot/sessions/${sessionId}/aggregate`, { token: instructorKey })).json;
  const setRegions = entry.sceneIds.flatMap(id => files.content.scenes.find(scene => scene.sceneId === id).regions.map(region => region.id));
  assert.deepEqual(Object.keys(instructorAll.regions).sort(), [...setRegions].sort(), "aggregate covers only the set's 12 regions");
  await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "reveal" } });
  const projector = (await call("GET", `/api/spot/sessions/${sessionId}/aggregate`, { token: projectorKey })).json;
  assert.deepEqual(Object.keys(projector.regions), ["workshop-r1", "workshop-r2", "workshop-r3", "workshop-r4"]);
  assert.deepEqual(projector.regions["workshop-r1"], { shown: true, total: 6, practice: 3, opportunity: 3 });
  assert.equal(projector.regions["workshop-r2"].shown, false);
  const opened = await call("GET", `/api/spot/sessions/${sessionId}/reveal?sceneId=workshop`, { token: trainees[0] });
  assert.equal(opened.status, 200);
  const workshop = files.content.scenes.find(scene => scene.sceneId === "workshop");
  assert.deepEqual(opened.json.regions.map(region => region.id), workshop.regions.map(region => region.id));
  assert.equal(opened.json.regions[0].explanation, workshop.regions[0].explanation);
  assert.equal((await call("GET", `/api/spot/sessions/${sessionId}/reveal?sceneId=handover`, { token: trainees[0] })).status, 403, "other scene of the set stays closed");
});

test("시작 검증: 카탈로그의 묶음은 있는 장면 정확히 3개·중복 없음·같은 콘텐츠 판본이어야 한다", () => {
  const bad = [
    [c => { c.catalog[1].sceneIds = ["handover", "breakroom"]; }, /장면 수가 3/],
    [c => { c.catalog[1].sceneIds = ["handover", "handover", "workshop"]; }, /두 번/],
    [c => { c.catalog[1].sceneIds = ["handover", "breakroom", "plant-floor"]; }, /없는 장면 plant-floor/],
    [c => { c.catalog[2].contentVersion = "0.12.0-draft.2"; }, /contentVersion/],
    [c => { c.catalog[2].contentId = c.catalog[0].contentId; }, /contentId 중복/],
  ];
  for (const [inject, pattern] of bad) {
    const catalog = structuredClone(files.catalog);
    inject(catalog);
    assert.throws(() => createSpotServer({ ...files, catalog, instructorToken: INSTRUCTOR }), error => /카탈로그 검증 실패/.test(error.message) && pattern.test(error.message), String(pattern));
  }
  const fewer = structuredClone(files.content);
  fewer.scenes = fewer.scenes.slice(0, 2);
  assert.throws(() => createSpotServer({ ...files, content: fewer, catalog: null, instructorToken: INSTRUCTOR }), /장면 수가 3개보다 적음/);
});

test("재접속: join/state가 제출 내역을 돌려주고 서버는 추가 응답 POST를 0건 받는다", async t => {
  const app = await start();
  t.after(app.close);
  const { call, server } = app;
  const { sessionId, joinCode, instructorKey } = (await createSession(call)).json;
  const first = (await call("POST", "/api/spot/join", { body: { joinCode } })).json;
  await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "explore" } });
  await call("POST", `/api/spot/sessions/${sessionId}/responses`, { token: first.participantToken, body: { regionId: "office-r2", choiceId: "opportunity" } });
  const postsBefore = server.spotStats().responsePosts;

  const rejoined = await call("POST", "/api/spot/join", { token: first.participantToken, body: { joinCode } });
  assert.equal(rejoined.status, 200);
  assert.equal(rejoined.json.participantToken, first.participantToken);
  assert.deepEqual(rejoined.json.submitted, { "office-r2": "opportunity" });
  assert.equal(rejoined.json.phase, "explore");
  const state = await call("GET", `/api/spot/sessions/${sessionId}/state`, { token: first.participantToken });
  assert.deepEqual(state.json, { phase: "explore", sceneId: "office", submitted: { "office-r2": "opportunity" } });
  assert.equal("participants" in state.json, false);

  assert.equal(server.spotStats().responsePosts - postsBefore, 0, "reconnect must not re-send responses");
  assert.equal((await call("GET", `/api/spot/sessions/${sessionId}/state`, { token: instructorKey })).json.participants, 1);
});

test("다른 세션 토큰은 403, 토큰 없음·위조는 401", async t => {
  const app = await start();
  t.after(app.close);
  const { call } = app;
  const a = (await createSession(call)).json;
  const b = (await createSession(call)).json;
  assert.notEqual(a.joinCode, b.joinCode);
  const inA = (await call("POST", "/api/spot/join", { body: { joinCode: a.joinCode } })).json;
  await call("POST", `/api/spot/sessions/${b.sessionId}/phase`, { token: b.instructorKey, body: { phase: "explore" } });
  const cross = await call("POST", `/api/spot/sessions/${b.sessionId}/responses`, { token: inA.participantToken, body: { regionId: "office-r1", choiceId: "practice" } });
  assert.equal(cross.status, 403);
  assert.equal((await call("GET", `/api/spot/sessions/${b.sessionId}/state`, { token: a.instructorKey })).status, 403);
  assert.equal((await call("GET", `/api/spot/sessions/${b.sessionId}/aggregate`, { token: a.projectorKey })).status, 403);
  assert.equal((await call("DELETE", `/api/spot/sessions/${b.sessionId}`, { token: a.instructorKey })).status, 403);
  assert.equal((await call("GET", `/api/spot/sessions/${b.sessionId}/state`)).status, 401);
  assert.equal((await call("GET", `/api/spot/sessions/${b.sessionId}/state`, { token: "AAAAAAAAAAAAAAAAAAAAAA" })).status, 401);
  // Cross-session rejoin with a foreign token issues a fresh token instead of adopting the other session's one.
  const rejoin = await call("POST", "/api/spot/join", { token: inA.participantToken, body: { joinCode: b.joinCode } });
  assert.notEqual(rejoin.json.participantToken, inA.participantToken);
  assert.equal((await call("GET", "/api/spot/join")).status, 405);
  assert.equal((await call("POST", "/api/spot/join", { body: { joinCode: "ZZZZZZ" } })).status, 404);
});

test("종료는 제출과 참가를 막고, 삭제 후 세션은 404", async t => {
  const app = await start();
  t.after(app.close);
  const { call } = app;
  const { sessionId, joinCode, instructorKey, projectorKey } = (await createSession(call)).json;
  const p = (await call("POST", "/api/spot/join", { body: { joinCode } })).json;
  await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "explore" } });
  const closed = await call("POST", `/api/spot/sessions/${sessionId}/close`, { token: instructorKey });
  assert.equal(closed.status, 200);
  assert.equal(closed.json.phase, "closed");
  const blocked = await call("POST", `/api/spot/sessions/${sessionId}/responses`, { token: p.participantToken, body: { regionId: "office-r1", choiceId: "practice" } });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.json.phase, "closed");
  assert.equal((await call("POST", "/api/spot/join", { body: { joinCode } })).status, 409);
  assert.equal((await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "explore" } })).status, 409);
  assert.equal((await call("GET", `/api/spot/sessions/${sessionId}/aggregate`, { token: projectorKey })).status, 403);

  assert.equal((await call("DELETE", `/api/spot/sessions/${sessionId}`, { token: p.participantToken })).status, 403);
  const removed = await call("DELETE", `/api/spot/sessions/${sessionId}`, { token: instructorKey });
  assert.equal(removed.status, 204);
  for (const token of [instructorKey, projectorKey, p.participantToken]) {
    assert.equal((await call("GET", `/api/spot/sessions/${sessionId}/state`, { token })).status, 404);
  }
  assert.equal((await call("GET", `/api/spot/sessions/${sessionId}/aggregate`, { token: instructorKey })).status, 404);
  assert.equal((await call("POST", "/api/spot/join", { body: { joinCode } })).status, 404);
  assert.equal(app.server.spotStats().sessions, 0);
});

test("보존 시간이 지나면 세션을 삭제한다 (주입 시계)", async t => {
  const app = await start({ retentionMinutes: 30 });
  t.after(app.close);
  const { call, clock, server } = app;
  const { sessionId, joinCode, instructorKey } = (await createSession(call)).json;
  clock.t = START + 29 * 60_000;
  assert.equal((await call("GET", `/api/spot/sessions/${sessionId}/state`, { token: instructorKey })).status, 200);
  clock.t = START + 30 * 60_000;
  server.spotSweep();
  assert.equal(server.spotStats().sessions, 0);
  assert.equal((await call("GET", `/api/spot/sessions/${sessionId}/state`, { token: instructorKey })).status, 404);
  assert.equal((await call("POST", "/api/spot/join", { body: { joinCode } })).status, 404);
});

test("같은 주소(교실 Wi-Fi)의 정상 참가는 막지 않고, 틀린 코드만 주소별 분당 60회로 제한한다", async t => {
  const app = await start();
  t.after(app.close);
  const { call, clock, server } = app;
  const { joinCode } = (await createSession(call)).json;
  for (let i = 0; i < 80; i += 1) assert.equal((await call("POST", "/api/spot/join", { body: { joinCode } })).status, 200, `classroom join ${i + 1}`);
  assert.equal(server.spotStats().joinWindows, 0, "successful joins are not tracked");
  for (let i = 0; i < 60; i += 1) assert.equal((await call("POST", "/api/spot/join", { body: { joinCode: "ZZZZZZ" } })).status, 404);
  assert.equal((await call("POST", "/api/spot/join", { body: { joinCode: "ZZZZZZ" } })).status, 429);
  assert.equal(server.spotStats().joinWindows, 1);
  clock.t = START + 61_000;
  server.spotSweep();
  assert.equal(server.spotStats().joinWindows, 0);
  assert.equal((await call("POST", "/api/spot/join", { body: { joinCode: "ZZZZZZ" } })).status, 404);
});

test("모의 모드 설정은 qrAllowed=false, 승인 모드는 draft 콘텐츠로 세션을 만들 수 없다(409)", async t => {
  const demo = await start();
  t.after(demo.close);
  const config = await demo.call("GET", "/api/spot/config");
  assert.equal(config.status, 200);
  assert.deepEqual(config.json, { mode: "demo", approved: false, qrAllowed: false, instructorSignIn: false, contentVersion: files.content.contentVersion, reviewNotice: files.content.notice });

  const approvedFlagOnly = await start({ mode: "demo", approved: true });
  t.after(approvedFlagOnly.close);
  assert.equal((await approvedFlagOnly.call("GET", "/api/spot/config")).json.qrAllowed, false);

  const approvedDraft = await start(APPROVED);
  t.after(approvedDraft.close);
  assert.equal((await approvedDraft.call("GET", "/api/spot/config")).json.qrAllowed, true);
  assert.equal((await createApproved(approvedDraft.call)).status, 409);

  const unapprovedEnv = await start({ ...APPROVED, approved: false });
  t.after(unapprovedEnv.close);
  assert.equal((await unapprovedEnv.call("GET", "/api/spot/config")).json.qrAllowed, false);
  assert.equal((await createApproved(unapprovedEnv.call)).status, 409);

  // Synthetic fully-approved copy: only then may an approved-mode session be created.
  const content = structuredClone(files.content);
  content.scenes.forEach(scene => { scene.reviewStatus = "approved"; });
  const catalog = structuredClone(files.catalog);
  catalog.catalog.forEach(entry => { entry.reviewStatus = "approved"; });
  const approvedCopy = await start({ ...APPROVED, content, catalog });
  t.after(approvedCopy.close);
  assert.equal((await createApproved(approvedCopy.call)).status, 201);
  assert.equal((await createApproved(approvedCopy.call, "unknown-content")).status, 400);
});

test("본문 4KB 초과·JSON 아님·배열 본문은 거부한다", async t => {
  const app = await start();
  t.after(app.close);
  const { call } = app;
  const big = await call("POST", "/api/spot/join", { body: {}, raw: JSON.stringify({ joinCode: "A".repeat(5000) }) });
  assert.equal(big.status, 413);
  const text = await call("POST", "/api/spot/join", { body: {}, raw: "joinCode=ABCDEF", headers: { "Content-Type": "text/plain" } });
  assert.equal(text.status, 415);
  const broken = await call("POST", "/api/spot/join", { body: {}, raw: "{joinCode:" });
  assert.equal(broken.status, 400);
  const array = await call("POST", "/api/spot/join", { body: {}, raw: "[]" });
  assert.equal(array.status, 400);
  assert.throws(() => createSpotServer({ ...files, instructorToken: "short" }));
  const faulty = structuredClone(files.content);
  faulty.scenes[0].regions[0].attributeRefs = ["XX1"];
  assert.throws(() => createSpotServer({ ...files, content: faulty, instructorToken: INSTRUCTOR }), /콘텐츠 검증 실패/);
});

test("정적 제공은 경로 이탈을 막고 content JSON과 안내 그림만 허용한다", async t => {
  const app = await start();
  t.after(app.close);
  const { base, call } = app;
  for (const path of ["/../server/spot-server.mjs", "/%2e%2e/%2e%2e/package.json", "/content/../package.json", "/content/%2e%2e%2fpackage.json",
    "/assets/guide/../../../server/spot-server.mjs", "/..%5c..%5cpackage.json", "/.git/HEAD", "/content/sub/x.json", "/%00index.html", "/spot-engine.mjs%00.html"]) {
    const res = await rawGet(base, path);
    assert.equal(res.status, 404, path);
    assert.doesNotMatch(res.body, /createSpotServer|"name": "culture-spot"/);
  }
  const engine = await call("GET", "/spot-engine.mjs");
  assert.equal(engine.status, 200);
  assert.match(engine.headers.get("content-type"), /text\/javascript/);
  const scenes = await call("GET", "/content/scenes.json");
  assert.equal(scenes.status, 200);
  assert.equal(scenes.json.contentVersion, files.content.contentVersion);
  assert.equal((await call("GET", "/content/demo.json")).json.synthetic, true);
  const guide = await call("GET", "/assets/guide/dori-poses.webp");
  assert.equal(guide.status, 200);
  assert.equal(guide.headers.get("content-type"), "image/webp");
  assert.equal((await call("POST", "/spot-engine.mjs", { body: {} })).status, 405);
  const index = await call("GET", "/");
  if (index.status === 200) assert.match(index.text, /data-content-base="\/content\/"/);
  else assert.equal(index.status, 404); // track B's index.html not present yet
  assert.equal(withContentBase('<html lang="ko">'), '<html data-content-base="/content/" lang="ko">');
  assert.equal(withContentBase('<body data-content-base="../../content/">'), '<body data-content-base="/content/">');
});

test("모든 응답에 보안 헤더, API는 no-store", async t => {
  const app = await start();
  t.after(app.close);
  const { call } = app;
  for (const path of ["/api/spot/config", "/spot-engine.mjs", "/nope", "/api/spot/sessions/nope/state"]) {
    const res = await call("GET", path);
    const csp = res.headers.get("content-security-policy");
    assert.match(csp, /default-src 'self'/, path);
    assert.match(csp, /img-src 'self' data:/, path);
    assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/, path);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff", path);
    assert.equal(res.headers.get("referrer-policy"), "no-referrer", path);
    if (path.startsWith("/api/")) assert.equal(res.headers.get("cache-control"), "no-store", path);
  }
});

test("수업 서버는 정답 없는 scenes.json을 주고, 해설은 결과 공개 단계에만 교육생에게 내려준다", async t => {
  const app = await start();
  t.after(app.close);
  const { call } = app;
  const served = await call("GET", "/content/scenes.json");
  assert.equal(served.status, 200);
  assert.equal(served.json.publicOnly, true);
  assert.equal(served.json.scenes.length, files.content.scenes.length, "the whole scene pool, answers removed");
  assert.ok(served.json.scenes.length >= 6);
  for (const scene of served.json.scenes) {
    for (const region of scene.regions) {
      for (const hidden of ["interpretation", "attributeRefs", "explanation", "practiceAction", "reflectionPrompt", "roleScenario", "basis", "sourceRef", "pageRef"]) assert.equal(hidden in region, false, `${region.id}.${hidden}`);
    }
  }
  for (const region of files.content.scenes.flatMap(scene => scene.regions)) {
    assert.equal(served.text.includes(region.explanation), false, `${region.id} explanation served`);
    assert.equal(served.text.includes(region.practiceAction), false, `${region.id} practiceAction served`);
  }
  const explanation = files.content.scenes[0].regions[0].explanation;

  const { sessionId, joinCode, instructorKey } = (await createSession(call)).json;
  const trainee = (await call("POST", "/api/spot/join", { body: { joinCode } })).json;
  const reveal = `/api/spot/sessions/${sessionId}/reveal?sceneId=office`;
  assert.equal((await call("GET", reveal, { token: trainee.participantToken })).status, 403, "lobby");
  await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "explore", sceneId: "office" } });
  assert.equal((await call("GET", reveal, { token: trainee.participantToken })).status, 403, "explore");
  assert.equal((await call("GET", reveal, { token: instructorKey })).status, 200, "instructor may preview");
  await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "reveal" } });
  const opened = await call("GET", reveal, { token: trainee.participantToken });
  assert.equal(opened.status, 200);
  assert.equal(opened.json.regions.length, 4);
  assert.equal(opened.json.regions[0].explanation, explanation);
  assert.ok(opened.json.regions.every(region => region.interpretation && region.attributeRefs.length));
  assert.equal((await call("GET", `/api/spot/sessions/${sessionId}/reveal?sceneId=meeting`, { token: trainee.participantToken })).status, 403, "other scene");
});

test("강사는 영역별 제출 인원(선택 내용 없이)을, 프로젝터는 로비·탐색 동안 참가 코드를 받는다", async t => {
  const app = await start();
  t.after(app.close);
  const { call } = app;
  const { sessionId, joinCode, instructorKey, projectorKey } = (await createSession(call)).json;
  const lobby = (await call("GET", `/api/spot/sessions/${sessionId}/state`, { token: projectorKey })).json;
  assert.equal(lobby.joinCode, joinCode);
  const a = (await call("POST", "/api/spot/join", { body: { joinCode } })).json;
  const b = (await call("POST", "/api/spot/join", { body: { joinCode } })).json;
  await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "explore", sceneId: "office" } });
  await call("POST", `/api/spot/sessions/${sessionId}/responses`, { token: a.participantToken, body: { regionId: "office-r1", choiceId: "practice" } });
  await call("POST", `/api/spot/sessions/${sessionId}/responses`, { token: b.participantToken, body: { regionId: "office-r1", choiceId: "opportunity" } });
  const teach = (await call("GET", `/api/spot/sessions/${sessionId}/state`, { token: instructorKey })).json;
  assert.deepEqual(teach.progress, { "office-r1": 2, "office-r2": 0, "office-r3": 0, "office-r4": 0 });
  assert.equal(JSON.stringify(teach).includes("practice"), false, "no choices in instructor state");
  const trainee = (await call("GET", `/api/spot/sessions/${sessionId}/state`, { token: a.participantToken })).json;
  assert.equal("joinCode" in trainee || "progress" in trainee, false);
  await call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "reveal" } });
  assert.equal("joinCode" in (await call("GET", `/api/spot/sessions/${sessionId}/state`, { token: projectorKey })).json, false);
});


test("운영(approved) 모드: https origin·강사 로그인 확인 필수, 로컬 토큰 거부, 다른 출처 쓰기 차단, /teacher 연결", async t => {
  assert.throws(() => createSpotServer({ ...files, mode: "approved", approved: true, origin: ORIGIN }), /instructorAuth/);
  assert.throws(() => createSpotServer({ ...files, ...APPROVED, origin: "http://spot.example.test" }), /https/);
  assert.doesNotThrow(() => createSpotServer({ ...files, ...APPROVED, origin: "http://127.0.0.1:8740" }), "local rehearsal origin");
  assert.throws(() => createSpotServer({ ...files, ...APPROVED, origin: "https://spot.example.test/path" }), /https/);
  const content = structuredClone(files.content);
  content.scenes.forEach(scene => { scene.reviewStatus = "approved"; }); // synthetic approved copy for this test only
  const catalog = structuredClone(files.catalog);
  catalog.catalog.forEach(entry => { entry.reviewStatus = "approved"; });
  let signedIn = false;
  const routed = [];
  const app = await start({
    ...APPROVED, content, catalog, instructorToken: undefined,
    instructorAuth: () => signedIn,
    teacherRoutes: (request, response, path) => { routed.push(path); if (path !== "/teacher/login") return false; response.writeHead(303, { Location: "https://accounts.example.test/" }).end(); return true; },
  });
  t.after(app.close);
  const config = (await app.call("GET", "/api/spot/config")).json;
  assert.equal(config.instructorSignIn, true);
  assert.equal(config.publicOrigin, ORIGIN);
  assert.equal(config.qrAllowed, true);
  const noSignIn = await createApproved(app.call);
  assert.equal(noSignIn.status, 401);
  assert.equal(noSignIn.json.signIn, "/teacher/login");
  const tokenOnly = await app.call("POST", "/api/spot/sessions", { body: { contentId: "spot-daily-3" }, headers: { Origin: ORIGIN, "X-Spot-Instructor": INSTRUCTOR } });
  assert.equal(tokenOnly.status, 401, "local token is never accepted in approved mode");
  signedIn = true;
  assert.equal((await app.call("POST", "/api/spot/sessions", { body: { contentId: "spot-daily-3" } })).status, 403, "write without Origin");
  assert.equal((await app.call("POST", "/api/spot/sessions", { body: { contentId: "spot-daily-3" }, headers: { Origin: "https://evil.example.test" } })).status, 403);
  const created = await createApproved(app.call);
  assert.equal(created.status, 201);
  const join = await app.call("POST", "/api/spot/join", { body: { joinCode: created.json.joinCode }, headers: { Origin: ORIGIN } });
  assert.equal(join.status, 200);
  const login = await fetch(app.base + "/teacher/login", { redirect: "manual" });
  assert.equal(login.status, 303);
  assert.deepEqual(routed, ["/teacher/login"]);
  const back = await fetch(app.base + "/teacher", { redirect: "manual" });
  assert.equal(back.status, 303);
  assert.equal(back.headers.get("location"), "/#teach");
});

test("v0.11 강사 접근(createTeacherAccess)의 isTeacher는 로그인 쿠키가 없으면 false", async () => {
  const { createTeacherAccess } = await import("../../scripts/teacher-access.mjs").catch(() => ({}));
  if (!createTeacherAccess) return; // google-auth-library not installed in this workspace
  const access = createTeacherAccess({ origin: new URL(ORIGIN) });
  assert.equal(access.isTeacher({ headers: {} }), false);
  assert.equal(access.isTeacher({ headers: { cookie: "__Host-cs-teacher-session=forged" } }), false);
});

test("선택 파일 저장소: 재시작 뒤에도 세션·제출·토큰이 이어지고, 파일에는 토큰 원문이 없다", async t => {
  const { mkdtempSync, readFileSync, rmSync, writeFileSync, statSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "spot-store-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const storeFile = join(dir, "sessions.json");

  const first = await start({ storeFile });
  const { sessionId, joinCode, instructorKey, projectorKey } = (await createSession(first.call)).json;
  const people = [];
  for (let i = 0; i < 6; i += 1) people.push((await first.call("POST", "/api/spot/join", { body: { joinCode } })).json.participantToken);
  await first.call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "explore" } });
  for (const token of people) await first.call("POST", `/api/spot/sessions/${sessionId}/responses`, { token, body: { regionId: "office-r1", choiceId: "practice" } });
  await first.close();

  const saved = readFileSync(storeFile, "utf8");
  for (const secret of [instructorKey, projectorKey, ...people]) assert.equal(saved.includes(secret), false, "no raw token on disk");
  if (process.platform !== "win32") assert.equal(statSync(storeFile).mode & 0o077, 0, "owner-only file");

  const second = await start({ storeFile });
  t.after(second.close);
  assert.equal(second.server.spotRestored, 1);
  const state = await second.call("GET", `/api/spot/sessions/${sessionId}/state`, { token: instructorKey });
  assert.equal(state.status, 200);
  assert.equal(state.json.phase, "explore");
  assert.equal(state.json.participants, 6);
  assert.equal(state.json.progress["office-r1"], 6);
  const again = await second.call("POST", `/api/spot/sessions/${sessionId}/responses`, { token: people[0], body: { regionId: "office-r1", choiceId: "opportunity" } });
  assert.equal(again.status, 409, "earlier submission kept");
  const rejoin = await second.call("POST", "/api/spot/join", { token: people[1], body: { joinCode } });
  assert.equal(rejoin.json.participantToken, people[1]);
  assert.deepEqual(rejoin.json.submitted, { "office-r1": "practice" });
  await second.call("POST", `/api/spot/sessions/${sessionId}/phase`, { token: instructorKey, body: { phase: "reveal" } });
  const agg = await second.call("GET", `/api/spot/sessions/${sessionId}/aggregate`, { token: projectorKey });
  assert.equal(agg.json.regions["office-r1"].practice, 6);

  // A broken or foreign file starts empty instead of failing.
  writeFileSync(storeFile, "{not json");
  const third = await start({ storeFile });
  t.after(third.close);
  assert.equal(third.server.spotRestored, 0);
});

test("선택 파일 저장소: 만료된 세션과 다른 콘텐츠 버전의 파일은 되살리지 않는다", async t => {
  const { mkdtempSync, rmSync, readFileSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "spot-store-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const storeFile = join(dir, "sessions.json");
  const first = await start({ storeFile });
  await createSession(first.call);
  await first.close();

  const later = await start({ storeFile });
  t.after(later.close);
  assert.equal(later.server.spotRestored, 1);
  later.clock.t += 121 * 60_000;
  later.server.spotSweep();
  later.server.spotFlush();
  assert.equal(JSON.parse(readFileSync(storeFile, "utf8")).sessions.length, 0, "expiry is written back");

  const data = JSON.parse(readFileSync(storeFile, "utf8"));
  writeFileSync(storeFile, JSON.stringify({ ...data, contentVersion: "other" }));
  const other = await start({ storeFile });
  t.after(other.close);
  assert.equal(other.server.spotRestored, 0);
});

test("health answers without details; approved mode adds HSTS; slow clients time out", async t => {
  const demo = await start();
  t.after(demo.close);
  const health = await demo.call("GET", "/api/spot/health");
  assert.equal(health.status, 200);
  assert.deepEqual(health.json, { ok: true });
  assert.equal(health.headers.get("cache-control"), "no-store");
  assert.equal(health.headers.get("strict-transport-security"), null, "no HSTS on the loopback mock");
  assert.equal((await demo.call("POST", "/api/spot/health", { body: {} })).status, 405);
  assert.ok(demo.server.headersTimeout <= 15_000 && demo.server.requestTimeout <= 30_000 && demo.server.keepAliveTimeout <= 5_000);

  const approved = await start(APPROVED);
  t.after(approved.close);
  const config = await approved.call("GET", "/api/spot/config");
  assert.match(config.headers.get("strict-transport-security") ?? "", /max-age=31536000/);
  const page = await approved.call("GET", "/");
  assert.match(page.headers.get("strict-transport-security") ?? "", /max-age/);
  const redirect = await approved.call("GET", "/teacher", { raw: undefined });
  assert.match(redirect.headers.get("strict-transport-security") ?? "", /max-age/);
});

test("static files: ETag gives 304 on reload, text is gzipped when asked, images are not", async t => {
  const { request } = await import("node:http");
  const { gunzipSync } = await import("node:zlib");
  const app = await start();
  t.after(app.close);
  const get = (path, headers = {}) => new Promise((resolve, reject) => {
    const { port } = new URL(app.base);
    const req = request({ host: "127.0.0.1", port, path, headers }, res => {
      const chunks = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject); req.end();
  });
  const first = await get("/spot-ui.mjs");
  assert.equal(first.status, 200);
  assert.ok(first.headers.etag);
  assert.equal(first.headers["content-encoding"], undefined, "no gzip unless asked");
  const again = await get("/spot-ui.mjs", { "If-None-Match": first.headers.etag });
  assert.equal(again.status, 304);
  assert.equal(again.body.length, 0);
  assert.match(again.headers["content-security-policy"], /default-src 'self'/, "security headers on 304 too");
  const zipped = await get("/spot-ui.mjs", { "Accept-Encoding": "gzip, br" });
  assert.equal(zipped.headers["content-encoding"], "gzip");
  assert.match(zipped.headers.vary, /Accept-Encoding/);
  assert.ok(zipped.body.length < first.body.length / 2);
  assert.deepEqual(gunzipSync(zipped.body), first.body);
  const image = await get("/assets/guide/dori-poses.webp", { "Accept-Encoding": "gzip" });
  assert.equal(image.status, 200);
  assert.equal(image.headers["content-encoding"], undefined, "images already compressed");
  const scenes = await get("/content/scenes.json", { "Accept-Encoding": "gzip" });
  const publicText = gunzipSync(scenes.body).toString("utf8");
  assert.ok(!/"interpretation"|"attributeRefs"/.test(publicText), "compressed scenes still hide answers");
});

test("API fuzz: 1,500 malformed or hostile requests never cause a 500, and the server keeps working", async t => {
  const app = await start({ joinRateLimit: { max: 100000, windowMs: 60_000 } });
  t.after(app.close);
  const { call } = app;
  const { sessionId, joinCode, instructorKey } = (await createSession(call)).json;
  const participant = (await call("POST", "/api/spot/join", { body: { joinCode } })).json.participantToken;
  let seed = 20270102;
  const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const junk = [null, true, 0, -1, 1e309, "", "x".repeat(300), [], {}, { __proto__: { polluted: 1 } }, "__proto__", "constructor", "office-r1", "practice", "explore", "closed", "spot-daily-3", joinCode, ["office-r1"], { regionId: "office-r1" }];
  const pick = () => junk[rnd(junk.length)];
  const paths = ["/api/spot/sessions", "/api/spot/join", `/api/spot/sessions/${sessionId}`, `/api/spot/sessions/${sessionId}/state`, `/api/spot/sessions/${sessionId}/phase`,
    `/api/spot/sessions/${sessionId}/responses`, `/api/spot/sessions/${sessionId}/aggregate?sceneId=%00`, `/api/spot/sessions/${sessionId}/reveal?sceneId=constructor`,
    `/api/spot/sessions/${sessionId}/close`, "/api/spot/sessions/..%2f..%2fetc", "/api/spot/config", "/api/spot/health", "/api/spot/nope", "/api/", "/content/../server/spot-server.mjs", "/%E0%A4%A"];
  const methods = ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS", "HEAD"];
  const tokens = [undefined, instructorKey, participant, "A".repeat(16), "bad token!", "x".repeat(64)];
  let count = 0;
  for (let i = 0; i < 1500; i += 1) {
    const method = methods[rnd(methods.length)];
    const path = paths[rnd(paths.length)];
    const token = tokens[rnd(tokens.length)];
    const shape = rnd(5);
    const options = { token, headers: {} };
    if (method !== "GET" && method !== "HEAD") {
      if (shape === 0) { options.body = {}; options.raw = "{not json"; }
      else if (shape === 1) { options.body = {}; options.raw = JSON.stringify(pick()); }
      else if (shape === 2) { options.body = { contentId: pick(), joinCode: pick(), phase: pick(), sceneId: pick(), regionId: pick(), choiceId: pick() }; }
      else if (shape === 3) { options.body = {}; options.raw = "x".repeat(5000); }
      else { options.body = { regionId: pick(), choiceId: pick() }; options.headers["Content-Type"] = "text/plain"; }
    }
    if (rnd(4) === 0) options.headers["X-Spot-Instructor"] = rnd(2) ? INSTRUCTOR : "wrong";
    const result = await call(method, path, options);
    assert.ok(result.status < 500, `${method} ${path} shape ${shape} → ${result.status} ${result.text.slice(0, 80)}`);
    count += 1;
  }
  assert.equal(count, 1500);
  assert.equal(Object.prototype.polluted, undefined, "no prototype pollution");
  const health = await call("GET", "/api/spot/health");
  assert.equal(health.status, 200);
  const fresh = await createSession(call);
  assert.equal(fresh.status, 201, "server still creates sessions after the fuzz run");
});

test("request ids and the optional access log carry no tokens, codes or addresses", async t => {
  const lines = [];
  const app = await start({ accessLog: line => lines.push(line) });
  t.after(app.close);
  const { sessionId, joinCode, instructorKey } = (await createSession(app.call)).json;
  const join = await app.call("POST", "/api/spot/join", { body: { joinCode } });
  assert.match(join.headers.get("x-request-id") ?? "", /^[A-Za-z0-9_-]{8}$/);
  await app.call("GET", `/api/spot/sessions/${sessionId}/state`, { token: instructorKey });
  await app.call("GET", "/");
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.ok(lines.length >= 4);
  const all = lines.join("\n");
  for (const secret of [instructorKey, join.json.participantToken, joinCode, sessionId, "127.0.0.1"]) assert.equal(all.includes(secret), false, `log must not contain ${secret.slice(0, 4)}…`);
  const entry = JSON.parse(lines.find(line => line.includes("/state")));
  assert.deepEqual(Object.keys(entry).sort(), ["method", "ms", "rid", "route", "status", "t"]);
  assert.equal(entry.route, "/api/spot/sessions/:id/state");
  assert.ok(lines.some(line => JSON.parse(line).route === "static"));
});

test("404 page: unknown screens get the Korean page with the same security headers; HEAD has no body; API stays JSON", async t => {
  const app = await start();
  t.after(app.close);
  const { base, call } = app;
  for (const path of ["/no-such-screen", "/old/game.html", "/teach/"]) {
    const res = await call("GET", path);
    assert.equal(res.status, 404, path);
    assert.match(res.headers.get("content-type"), /^text\/html/, path);
    assert.match(res.text, /찾는 화면이 없어요/, path);
    assert.match(res.text, /href="\/#play"[^>]*>혼자 탐색</, path);
    assert.match(res.text, /href="\/#join"[^>]*>참가하기</, path);
    assert.match(res.text, /href="\/spot\.css"/, path);
    assert.doesNotMatch(res.text, /<script|\sstyle=|\son[a-z]+=/i, "no inline script or style (CSP)");
    const csp = res.headers.get("content-security-policy");
    assert.match(csp, /script-src 'self'/);
    assert.match(csp, /style-src 'self'/);
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("cache-control"), "no-cache");
  }
  const { request } = await import("node:http");
  const head = await new Promise((resolve, reject) => {
    const req = request(`${base}/no-such-screen`, { method: "HEAD" }, res => {
      let bytes = 0;
      res.on("data", chunk => { bytes += chunk.length; });
      res.on("end", () => resolve({ status: res.statusCode, bytes, type: res.headers["content-type"], length: Number(res.headers["content-length"]) }));
    });
    req.on("error", reject);
    req.end();
  });
  assert.equal(head.status, 404);
  assert.equal(head.bytes, 0);
  assert.match(head.type, /^text\/html/);
  assert.ok(head.length > 0, "HEAD reports the page length without sending it");
  // Missing assets stay small and plain; traversal attempts never see the page's files.
  const asset = await call("GET", "/missing.mjs");
  assert.equal(asset.status, 404);
  assert.match(asset.headers.get("content-type"), /^text\/plain/);
  const traversal = await rawGet(base, "/../server/spot-server.mjs");
  assert.equal(traversal.status, 404);
  assert.doesNotMatch(traversal.body, /createSpotServer/);
  const api = await call("GET", "/api/spot/no-such-route");
  assert.equal(api.status, 404);
  assert.match(api.headers.get("content-type"), /application\/json/);
  assert.equal(api.json.error, "not-found");
  const css = await call("GET", "/spot.css");
  assert.equal(css.status, 200);
  assert.match(css.text, /\.notfound/);
});

test("CLI: SIGTERM lets an in-flight request finish, logs one shutdown line and exits 0", { skip: process.platform === "win32" && "POSIX signals only" }, async () => {
  const { spawn } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  const entry = fileURLToPath(new URL("../../server/spot-server.mjs", import.meta.url));
  const child = spawn(process.execPath, [entry, "--port", "0"], { env: { ...process.env, SPOT_INSTRUCTOR_TOKEN: INSTRUCTOR, SPOT_STORE_FILE: "" }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  let err = "";
  child.stdout.on("data", chunk => { out += chunk; });
  child.stderr.on("data", chunk => { err += chunk; });
  const exited = new Promise(resolve => child.on("exit", (code, signal) => resolve({ code, signal })));
  try {
    const base = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no URL printed: ${out} ${err}`)), 10_000);
      child.stdout.on("data", () => {
        const match = /http:\/\/127\.0\.0\.1:(\d+)\//.exec(out);
        if (match) { clearTimeout(timer); resolve(`http://127.0.0.1:${match[1]}`); }
      });
      child.on("exit", () => { clearTimeout(timer); reject(new Error(`exited early: ${err}`)); });
    });
    assert.equal((await fetch(`${base}/api/spot/health`)).status, 200);
    // A slow upload is in flight when the signal arrives: it still gets its answer.
    const { request } = await import("node:http");
    const { port } = new URL(base);
    const inflight = new Promise((resolve, reject) => {
      const req = request({ host: "127.0.0.1", port, path: "/api/spot/sessions", method: "POST",
        headers: { "Content-Type": "application/json", "X-Spot-Instructor": INSTRUCTOR } }, res => {
        let text = "";
        res.on("data", chunk => { text += chunk; });
        res.on("end", () => resolve({ status: res.statusCode, text }));
      });
      req.on("error", reject);
      req.write('{"contentId":');
      setTimeout(() => { child.kill("SIGTERM"); setTimeout(() => req.end('"spot-daily-3"}'), 300); }, 100);
    });
    const answered = await inflight;
    assert.equal(answered.status, 201, answered.text);
    const result = await Promise.race([exited, new Promise(resolve => setTimeout(() => resolve({ code: "timeout" }), 10_000))]);
    assert.equal(result.code, 0, `exit ${JSON.stringify(result)} stderr: ${err}`);
    const lines = out.split("\n").filter(line => line.startsWith("{"));
    assert.equal(lines.length, 1, out);
    const shutdown = JSON.parse(lines[0]);
    assert.equal(shutdown.level, "info");
    assert.equal(shutdown.event, "shutdown");
    assert.equal(shutdown.signal, "SIGTERM");
    assert.ok(shutdown.ms < 9_000);
    assert.equal(err, "");
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  }
});

test("shutdown and fatal helpers: drop stuck connections after the deadline, flush the store, exit codes 0 and 1", async t => {
  const { installGracefulShutdown, installFatalHandlers } = await import("../../server/spot-server.mjs");
  const app = await start();
  let flushed = 0;
  app.server.spotFlush = () => { flushed += 1; };
  const { request } = await import("node:http");
  const { port } = new URL(app.base);
  // A client that never finishes its body: the deadline must cut it.
  const stuck = new Promise(resolve => {
    const req = request({ host: "127.0.0.1", port, path: "/api/spot/join", method: "POST", headers: { "Content-Type": "application/json" } }, res => { res.resume(); res.on("end", resolve); });
    req.on("error", () => resolve("dropped"));
    req.write("{");
  });
  await new Promise(resolve => setTimeout(resolve, 50));
  const lines = [];
  const stopped = new Promise(resolve => {
    const stop = installGracefulShutdown(app.server, { timeoutMs: 200, signals: [], log: (line, done) => { lines.push(line); done(); }, exit: resolve });
    stop("SIGTERM");
    stop("SIGTERM"); // second signal while stopping is ignored
  });
  const startedAt = Date.now();
  assert.equal(await stopped, 0);
  assert.ok(Date.now() - startedAt < 2_000);
  assert.equal(await stuck, "dropped");
  assert.equal(flushed, 1);
  assert.equal(lines.length, 1);
  assert.deepEqual(Object.keys(JSON.parse(lines[0])), ["level", "event", "signal", "ms"]);

  const before = { rejection: process.listenerCount("unhandledRejection"), exception: process.listenerCount("uncaughtException") };
  const errors = [];
  const codes = [];
  installFatalHandlers({ log: line => errors.push(line), exit: code => codes.push(code) });
  const added = { rejection: process.listeners("unhandledRejection").at(-1), exception: process.listeners("uncaughtException").at(-1) };
  t.after(() => { process.off("unhandledRejection", added.rejection); process.off("uncaughtException", added.exception); });
  assert.equal(process.listenerCount("unhandledRejection"), before.rejection + 1);
  added.exception(new TypeError("synthetic failure"));
  assert.deepEqual(codes, [1]);
  assert.deepEqual(JSON.parse(errors[0]), { level: "error", event: "uncaughtException", name: "TypeError", message: "synthetic failure" });
});
