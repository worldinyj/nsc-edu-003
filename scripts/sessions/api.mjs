import { createHash, randomInt } from "node:crypto";
import { scenes } from "../../public/scenes.mjs";
import { createSessionStore } from "./store.mjs";

const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const codePattern = /^[2-9A-HJ-NP-Z]{8}$/;
const tokenPattern = /^[0-9a-f]{64}$/;
const durations = new Set([15, 30, 60, 120]);
const capacity = 60;
const oneDay = 86400000;
const digest = value => createHash("sha256").update(value).digest("hex");
const sceneFor = id => scenes.find(scene => scene.id === id);

class SessionError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const fail = (status, message) => { throw new SessionError(status, message); };
const publicRoom = room => ({ scene: room.scene, expiresAt: room.expiresAt });
const send = (response, status, body) => response.writeHead(status, {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
}).end(JSON.stringify(body));

async function readBody(request) {
  if (request.headers["content-type"]?.split(";")[0] !== "application/json") fail(415, "요청 형식이 올바르지 않습니다.");
  if (Number(request.headers["content-length"]) > 4096) { request.resume(); fail(413, "요청이 너무 큽니다."); }
  const buffers = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > 4096) { request.resume(); fail(413, "요청이 너무 큽니다."); }
    buffers.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(buffers).toString("utf8")); }
  catch { fail(400, "요청 형식이 올바르지 않습니다."); }
  if (!value || Array.isArray(value) || typeof value !== "object") fail(400, "요청 형식이 올바르지 않습니다.");
  return value;
}

function exactly(body, keys) {
  if (Object.keys(body).length !== keys.length || !keys.every(key => Object.hasOwn(body, key)))
    fail(400, "허용되지 않는 입력 항목입니다.");
}

function cleanSubmission(body, scene) {
  exactly(body, ["clues", "answers"]);
  const { clues, answers } = body;
  if (!Array.isArray(clues) || clues.length > scene.spots.length || new Set(clues).size !== clues.length ||
      !answers || typeof answers !== "object" || Array.isArray(answers))
    fail(400, "이 장면의 단서와 판단 선택만 제출할 수 있습니다.");
  const spots = new Map(scene.spots.map(spot => [spot.id, spot]));
  if (clues.some(id => !spots.has(id)) ||
      Object.entries(answers).some(([id, choice]) => !spots.has(id) || !Number.isInteger(choice) ||
        choice < 0 || choice >= spots.get(id).lesson.choices.length))
    fail(400, "이 장면의 단서와 판단 선택만 제출할 수 있습니다.");
  if (!clues.length && !Object.keys(answers).length) fail(400, "단서를 하나 이상 선택한 뒤 제출하세요.");
  return { clues, answers };
}

function aggregate(room, now) {
  const participants = Object.values(room.students);
  const submitted = participants.filter(Boolean);
  return {
    ...publicRoom(room),
    status: now >= room.expiresAt ? "closed" : "open",
    purgeAt: room.purgeAt,
    participants: participants.length,
    respondents: submitted.length,
    results: sceneFor(room.scene).spots.map(spot => ({
      id: spot.id,
      found: submitted.filter(result => result.clues.includes(spot.id)).length,
      choices: spot.lesson.choices.map((_, index) =>
        submitted.filter(result => result.answers[spot.id] === index).length),
      answered: submitted.filter(result => Object.hasOwn(result.answers, spot.id)).length,
    })),
  };
}

export function createSessionApi({ env = process.env, now = Date.now, store = createSessionStore(env), teacher } = {}) {
  const enabled = Boolean(store);
  async function checkTeacher(request) {
    if (!await teacher?.isTeacher(request)) fail(401, "강사용 Google 로그인이 필요합니다.");
    if (request.method !== "GET" && !teacher.sameOrigin(request)) fail(403, "같은 사이트에서 요청하세요.");
  }
  return async (request, response, path) => {
    const method = request.method;
    if (path === "/api/sessions/status" && method === "GET") return send(response, 200, { enabled });
    try {
      if (!enabled) fail(503, "온라인 수업 기능을 사용할 수 없습니다. 개별 탐색은 계속할 수 있습니다.");
      if (request.headers["sec-fetch-site"] === "cross-site") fail(403, "같은 사이트에서 요청하세요.");
      const token = request.headers.authorization?.match(/^Bearer ([!-~]{1,256})$/)?.[1] ?? "";
      if (path === "/api/sessions" && method === "GET") {
        await checkTeacher(request);
        const entries = await store.list(now());
        return send(response, 200, { rooms: entries.map(([code, room]) => ({ code, ...publicRoom(room) })) });
      }
      if (path === "/api/sessions" && method === "POST") {
        await checkTeacher(request);
        const body = await readBody(request);
        exactly(body, ["scene", "minutes"]);
        if (!sceneFor(body.scene) || !durations.has(body.minutes)) fail(400, "장면과 수업 시간을 확인하세요.");
        const expiresAt = now() + 60000 * body.minutes;
        const room = { scene: body.scene, expiresAt, purgeAt: expiresAt + oneDay, students: {} };
        for (let attempt = 0; attempt < 5; attempt++) {
          const code = Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join("");
          if (await store.create(code, room)) return send(response, 201, { code, ...publicRoom(room) });
        }
        fail(503, "수업 코드를 다시 발급해 주세요.");
      }

      const match = /^\/api\/sessions\/([^/]+)(?:\/(join|submit|close))?$/.exec(path);
      if (!match || !codePattern.test(match[1])) fail(404, "수업 코드를 확인하세요.");
      const [, code, action] = match;
      const manages = !action && ["GET", "DELETE"].includes(method) || action === "close" && method === "POST";
      const participates = ["join", "submit"].includes(action) && method === "POST";
      if (!manages && !participates) fail(405, "지원하지 않는 수업 요청입니다.");
      if (manages) await checkTeacher(request);
      if (participates && !tokenPattern.test(token)) fail(403, "이 수업의 접근 권한이 없습니다.");
      const key = participates ? digest(token) : undefined;
      const body = action === "submit" ? await readBody(request) : undefined;
      const value = await store.update(code, room => {
        const time = now();
        if (!room) fail(404, "수업을 찾을 수 없거나 삭제됐습니다.");
        if (time >= room.purgeAt) fail(410, "수업 기록의 보관 기간이 끝났습니다.");
        if (manages) {
          if (method === "DELETE") return { remove: true, value: { deleted: true } };
          if (action === "close") {
            room.expiresAt = Math.min(time, room.expiresAt);
            room.purgeAt = room.expiresAt + oneDay;
            return { room, value: aggregate(room, time) };
          }
          return { value: aggregate(room, time) };
        }

        if (time >= room.expiresAt) fail(410, "이 수업의 참여 시간이 끝났습니다.");
        const joined = Object.hasOwn(room.students, key);
        if (action === "join") {
          if (joined) return { value: { ...publicRoom(room), submitted: room.students[key] !== null } };
          if (Object.keys(room.students).length >= capacity) fail(409, "이 수업의 참여 인원이 가득 찼습니다.");
          room.students[key] = null;
          return { room, value: { ...publicRoom(room), submitted: false } };
        }
        if (!joined) fail(403, "먼저 이 수업에 참여하세요.");
        room.students[key] = cleanSubmission(body, sceneFor(room.scene));
        return { room, value: { submitted: true } };
      });
      return send(response, 200, value);
    } catch (error) {
      if (!(error instanceof SessionError)) console.error("Session storage request failed", error.code ?? error.name);
      return send(response, error instanceof SessionError ? error.status : 503, { error: error instanceof SessionError ? error.message : "온라인 수업 요청을 처리할 수 없습니다." });
    }
  };
}
