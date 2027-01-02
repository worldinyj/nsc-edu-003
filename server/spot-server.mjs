// CULTURE SPOT · SP track loopback session server (track C). Node 22 built-ins only.
// Mock verification server: in-memory sessions, per-region counts, no device IDs, IPs, names or free text.
// CLI: node server/spot-server.mjs --port 8740   (binds 127.0.0.1 only)

import { createServer } from "node:http";
import { gzipSync } from "node:zlib";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { CHOICE_IDS, SCENES_PER_SET, publicScene, validateCatalog, validateContent } from "../public/spot/spot-engine.mjs";
import { aggregate, regionCountsFromSubmissions } from "../public/spot/spot-aggregate.mjs";

export const JOIN_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L
export const JOIN_CODE_LENGTH = 6;
export const MAX_BODY_BYTES = 4096;
export const PHASES = ["lobby", "explore", "reveal", "closed"];
export const REVEAL_FIELDS = ["interpretation", "attributeRefs", "explanation", "practiceAction", "reflectionPrompt", "roleScenario", "basis", "sourceRef", "pageRef"];

// scenes.json as served to browsers by this server: selection-time fields only, no interpretation or explanation.
export function publicContent(content) {
  return { schemaVersion: content.schemaVersion, contentVersion: content.contentVersion, frameworkRef: content.frameworkRef, notice: content.notice, publicOnly: true, scenes: content.scenes.map(publicScene) };
}

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DEFAULT_STATIC = { spot: resolve(ROOT, "public/spot"), guide: resolve(ROOT, "public/assets/guide"), content: resolve(ROOT, "content") };
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
};
const SECURITY_HEADERS = {
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

const digest = value => createHash("sha256").update(String(value)).digest();
const digestHex = value => digest(value).toString("hex");
const sameSecret = (a, b) => typeof a === "string" && typeof b === "string" && timingSafeEqual(digest(a), digest(b));
const newToken = () => randomBytes(16).toString("base64url"); // 128-bit

class HttpError extends Error {
  constructor(status, code, body = {}) { super(code); this.status = status; this.code = code; this.body = body; }
}

function isLoopback(address = "") {
  return address === "::1" || address.startsWith("127.") || address.startsWith("::ffff:127.");
}

export function createSpotServer({
  content, framework, demo = null, catalog = null, mode = "demo", approved = false, instructorToken,
  // Approved mode only: public origin (https), instructor sign-in check and its /teacher/* routes.
  origin = null, instructorAuth = null, teacherRoutes = null,
  now = Date.now, retentionMinutes = 120, joinRateLimit = { max: 60, windowMs: 60_000 },
  maxSessions = 50, maxParticipants = 300, minGroup = 5, minCell = 3, staticRoots = DEFAULT_STATIC,
  // Optional: a file that keeps live sessions across a restart (hashes and counts only, never tokens). null = memory only.
  storeFile = null,
  // Optional: a function that receives one line per request (JSON text). No tokens, addresses or body content.
  accessLog = null,
} = {}) {
  if (!["demo", "approved"].includes(mode)) throw new Error(`unknown mode ${mode}`);
  if (mode === "demo" && (typeof instructorToken !== "string" || instructorToken.length < 16)) throw new Error("instructorToken (16자 이상) 필요");
  let publicOrigin = null;
  if (mode === "approved") {
    // The classroom server signs instructors in; the local token is never accepted here.
    if (typeof instructorAuth !== "function") throw new Error("approved 모드에는 instructorAuth(강사 로그인 확인)가 필요합니다");
    const parsed = origin ? new URL(origin) : null;
    // https for the classroom; http only on this machine (local rehearsal), as the v0.11 sign-in also allows.
    const loopbackHttp = parsed?.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname);
    if (!parsed || (parsed.protocol !== "https:" && !loopbackHttp) || parsed.origin !== origin) throw new Error("approved 모드에는 https 공개 origin이 필요합니다(로컬 리허설은 http://127.0.0.1만)");
    publicOrigin = parsed.origin;
  }
  const contentErrors = validateContent(content, framework);
  if (contentErrors.length) throw new Error(`콘텐츠 검증 실패: ${contentErrors.join("; ")}`);
  const approvedErrors = validateContent(content, framework, { requireApproved: true });
  const contentApproved = approvedErrors.length === 0;
  const qrAllowed = approved === true && mode === "approved";

  // Class sets: every entry must name exactly three existing scenes of this content version. Without a catalog
  // (tests, local tools) the first three scenes of the pool form the one set.
  if (catalog) {
    const catalogErrors = validateCatalog(catalog, content);
    if (catalogErrors.length) throw new Error(`카탈로그 검증 실패: ${catalogErrors.join("; ")}`);
  }
  const allSceneIds = content.scenes.map(scene => scene.sceneId);
  const catalogEntries = catalog?.catalog ?? [{ contentId: "spot-daily-3", sceneIds: allSceneIds.slice(0, SCENES_PER_SET), contentVersion: content.contentVersion }];

  const sessions = new Map();     // sessionId -> session
  const tokens = new Map();       // sha256(token) hex -> { sessionId, role }
  const joinCodes = new Map();    // joinCode -> sessionId
  const joinAttempts = new Map(); // salted address hash -> { start, count } (dropped after the window)
  const addressSalt = randomBytes(16);
  const stats = { responsePosts: 0, acceptedResponses: 0 };
  const retentionMs = retentionMinutes * 60_000;

  // ---- optional restart store: token hashes, phases, per-participant-hash submissions; no raw tokens or addresses ----
  function snapshot() {
    return {
      version: 1, contentVersion: content.contentVersion,
      sessions: [...sessions.values()].map(s => ({
        id: s.id, joinCode: s.joinCode, contentId: s.contentId, sceneIds: s.sceneIds, regionIds: [...s.regionIds],
        phase: s.phase, sceneId: s.sceneId, createdAt: s.createdAt, expiresAt: s.expiresAt,
        instructorHash: s.instructorHash, projectorHash: s.projectorHash,
        participants: [...s.participants].map(([hash, map]) => [hash, [...map]]),
      })),
    };
  }
  let saveTimer = null;
  function saveNow() {
    if (!storeFile) return;
    clearTimeout(saveTimer); saveTimer = null;
    const tmp = `${storeFile}.tmp`;
    try { writeFileSync(tmp, JSON.stringify(snapshot()), { mode: 0o600 }); renameSync(tmp, storeFile); }
    catch (error) { console.error("spot-server store write failed:", error?.message); }
  }
  function persist() {
    if (!storeFile || saveTimer) return;
    saveTimer = setTimeout(saveNow, 200);
    saveTimer.unref?.();
  }
  function restore() {
    if (!storeFile || !existsSync(storeFile)) return 0;
    let data;
    try { data = JSON.parse(readFileSync(storeFile, "utf8")); } catch { console.error("spot-server store unreadable, starting empty"); return 0; }
    if (data?.version !== 1 || data.contentVersion !== content.contentVersion || !Array.isArray(data.sessions)) return 0;
    const t = now();
    const hex = value => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
    let restored = 0;
    for (const s of data.sessions) {
      const entry = catalogEntries.find(item => item.contentId === s?.contentId);
      if (!entry || !(s.expiresAt > t) || !PHASES.includes(s.phase) || !hex(s.instructorHash) || !hex(s.projectorHash)) continue;
      if (typeof s.id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(s.id) || typeof s.joinCode !== "string" || joinCodes.has(s.joinCode)) continue;
      const sceneIds = entry.sceneIds.filter(id => s.sceneIds?.includes(id));
      const regionIds = content.scenes.filter(scene => sceneIds.includes(scene.sceneId)).flatMap(scene => scene.regions.map(region => region.id));
      if (!sceneIds.includes(s.sceneId)) continue;
      const participants = new Map();
      for (const [hash, pairs] of Array.isArray(s.participants) ? s.participants : []) {
        if (!hex(hash) || !Array.isArray(pairs)) continue;
        participants.set(hash, new Map(pairs.filter(([r, c]) => regionIds.includes(r) && CHOICE_IDS.includes(c))));
      }
      const session = {
        id: s.id, joinCode: s.joinCode, contentId: entry.contentId, sceneIds, regionIds: new Set(regionIds),
        phase: s.phase, sceneId: s.sceneId, createdAt: s.createdAt, expiresAt: s.expiresAt,
        instructorHash: s.instructorHash, projectorHash: s.projectorHash, participants,
        counts: regionCountsFromSubmissions(participants, regionIds),
      };
      sessions.set(session.id, session);
      joinCodes.set(session.joinCode, session.id);
      tokens.set(session.instructorHash, { sessionId: session.id, role: "instructor" });
      tokens.set(session.projectorHash, { sessionId: session.id, role: "projector" });
      for (const hash of participants.keys()) tokens.set(hash, { sessionId: session.id, role: "participant" });
      restored += 1;
    }
    return restored;
  }

  function removeSession(session) {
    sessions.delete(session.id);
    joinCodes.delete(session.joinCode);
    tokens.delete(session.instructorHash);
    tokens.delete(session.projectorHash);
    for (const hash of session.participants.keys()) tokens.delete(hash);
    session.participants.clear();
    persist();
  }

  function sweep() {
    const t = now();
    for (const session of sessions.values()) if (t >= session.expiresAt) removeSession(session);
    for (const [key, entry] of joinAttempts) if (t - entry.start >= joinRateLimit.windowMs) joinAttempts.delete(key);
  }

  function newJoinCode() {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      let code = "";
      for (let i = 0; i < JOIN_CODE_LENGTH; i += 1) code += JOIN_ALPHABET[randomInt(JOIN_ALPHABET.length)];
      if (!joinCodes.has(code)) return code;
    }
    throw new HttpError(503, "join-code-exhausted");
  }

  // Only wrong codes count. A whole classroom often shares one Wi-Fi address, so successful joins are never limited;
  // repeated wrong codes from one address (guessing) are stopped for the rest of the window.
  function joinKey(request) {
    return createHash("sha256").update(addressSalt).update(request.socket.remoteAddress ?? "").digest("hex");
  }
  function joinWindow(key) {
    const t = now();
    let entry = joinAttempts.get(key);
    if (!entry || t - entry.start >= joinRateLimit.windowMs) { entry = { start: t, count: 0 }; joinAttempts.set(key, entry); }
    return entry;
  }
  function assertJoinAllowed(request) {
    const entry = joinAttempts.get(joinKey(request));
    if (entry && now() - entry.start < joinRateLimit.windowMs && entry.count >= joinRateLimit.max) {
      throw new HttpError(429, "too-many-join-attempts", { message: "잠시 후 다시 시도해 주세요." });
    }
  }
  function countFailedJoin(request) {
    joinWindow(joinKey(request)).count += 1;
  }

  function bearer(request) {
    const match = /^Bearer ([A-Za-z0-9_-]{16,64})$/.exec(request.headers.authorization ?? "");
    return match ? match[1] : null;
  }

  // Resolves the caller for a session route. 404 when the session is gone, 401 without a known token, 403 across sessions.
  function authorize(request, sessionId, roles) {
    const session = sessions.get(sessionId);
    if (!session) throw new HttpError(404, "session-not-found");
    const token = bearer(request);
    const entry = token ? tokens.get(digestHex(token)) : null;
    if (!entry) throw new HttpError(401, "unauthorized");
    if (entry.sessionId !== session.id) throw new HttpError(403, "other-session");
    if (!roles.includes(entry.role)) throw new HttpError(403, "role-not-allowed");
    return { session, role: entry.role, hash: digestHex(token) };
  }

  function stateFor(session, role, hash) {
    const state = { phase: session.phase, sceneId: session.sceneId };
    const open = session.phase === "lobby" || session.phase === "explore";
    if (role === "instructor") {
      state.participants = session.participants.size;
      // How many trainees have submitted each region of the current scene (counts only, never choices), to pace discussion.
      const scene = content.scenes.find(item => item.sceneId === session.sceneId);
      state.progress = Object.fromEntries((scene?.regions ?? []).map(region => [region.id, [...session.participants.values()].filter(map => map.has(region.id)).length]));
    }
    // The join code is shown to the whole room anyway; the projector repeats it while late arrivals can still join.
    if ((role === "instructor" || role === "projector") && open) state.joinCode = session.joinCode;
    if (role === "projector") state.participants = session.participants.size;
    if (role === "participant") state.submitted = Object.fromEntries(session.participants.get(hash) ?? []);
    return state;
  }

  function sessionAggregate(session, regionIds) {
    const responses = Object.fromEntries(regionIds.map(id => [id, { ...session.counts[id] }]));
    return aggregate({ participants: session.participants.size, responses }, { minGroup, minCell });
  }

  async function readJson(request) {
    const type = (request.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
    if (type !== "application/json") throw new HttpError(415, "json-required");
    const declared = Number(request.headers["content-length"] ?? 0);
    if (declared > MAX_BODY_BYTES) throw new HttpError(413, "body-too-large");
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) throw new HttpError(413, "body-too-large");
      chunks.push(chunk);
    }
    let body;
    try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw new HttpError(400, "invalid-json"); }
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "invalid-json");
    return body;
  }

  async function api(request, response, path) {
    const method = request.method;
    const send = (status, body) => {
      const headers = { ...SECURITY_HEADERS, "Cache-Control": "no-store" };
      if (body === undefined) { response.writeHead(status, headers).end(); return; }
      response.writeHead(status, { ...headers, "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify(body));
    };

    // Liveness for the host's health check. Says nothing about sessions, content or mode.
    if (path === "/api/spot/health") {
      if (method !== "GET" && method !== "HEAD") throw new HttpError(405, "method-not-allowed");
      return send(200, { ok: true });
    }
    if (path === "/api/spot/config") {
      if (method !== "GET") throw new HttpError(405, "method-not-allowed");
      return send(200, { mode, approved: approved === true, qrAllowed, instructorSignIn: mode === "approved", ...(publicOrigin ? { publicOrigin } : {}), contentVersion: content.contentVersion, reviewNotice: content.notice ?? "" });
    }

    if (path === "/api/spot/sessions") {
      if (method !== "POST") throw new HttpError(405, "method-not-allowed");
      if (mode === "approved") {
        if (!(await instructorAuth(request))) throw new HttpError(401, "instructor-sign-in-required", { message: "허용된 강사 계정으로 로그인해 주세요.", signIn: "/teacher/login" });
      } else if (!sameSecret(request.headers["x-spot-instructor"], instructorToken)) throw new HttpError(401, "instructor-required");
      const body = await readJson(request);
      const entry = catalogEntries.find(item => item.contentId === body.contentId);
      if (!entry) throw new HttpError(400, "unknown-content");
      if (mode === "approved" && !(approved === true && contentApproved && entry.reviewStatus !== "draft" && entry.reviewStatus !== "review")) {
        throw new HttpError(409, "content-not-approved", { message: "승인(approved)된 콘텐츠와 승인 환경에서만 운영 세션을 만들 수 있습니다." });
      }
      if (sessions.size >= maxSessions) throw new HttpError(503, "too-many-sessions");
      const instructorKey = newToken();
      const projectorKey = newToken();
      const createdAt = now();
      const sceneIds = [...entry.sceneIds];
      const regionIds = content.scenes.filter(scene => sceneIds.includes(scene.sceneId)).flatMap(scene => scene.regions.map(region => region.id));
      const session = {
        id: randomBytes(12).toString("base64url"),
        joinCode: newJoinCode(),
        contentId: entry.contentId,
        sceneIds,
        regionIds: new Set(regionIds),
        phase: "lobby",
        sceneId: sceneIds[0],
        createdAt,
        expiresAt: createdAt + retentionMs,
        instructorHash: digestHex(instructorKey),
        projectorHash: digestHex(projectorKey),
        participants: new Map(), // sha256(token) -> Map(regionId -> choiceId)
        counts: regionCountsFromSubmissions([], regionIds),
      };
      sessions.set(session.id, session);
      joinCodes.set(session.joinCode, session.id);
      tokens.set(session.instructorHash, { sessionId: session.id, role: "instructor" });
      tokens.set(session.projectorHash, { sessionId: session.id, role: "projector" });
      return send(201, { sessionId: session.id, joinCode: session.joinCode, instructorKey, projectorKey, expiresAt: new Date(session.expiresAt).toISOString() });
    }

    if (path === "/api/spot/join") {
      if (method !== "POST") throw new HttpError(405, "method-not-allowed");
      assertJoinAllowed(request);
      const body = await readJson(request);
      const code = typeof body.joinCode === "string" ? body.joinCode.trim().toUpperCase() : "";
      const session = sessions.get(joinCodes.get(code));
      if (!session) {
        countFailedJoin(request);
        throw new HttpError(404, "join-code-not-found", { message: "참가 코드를 다시 확인해 주세요." });
      }
      if (session.phase === "closed") throw new HttpError(409, "session-closed", { phase: "closed" });
      // Reconnect: an existing participant token of this session keeps its submitted map; nothing is re-sent.
      let token = bearer(request);
      let hash = token ? digestHex(token) : null;
      const known = hash ? tokens.get(hash) : null;
      if (!(known && known.sessionId === session.id && known.role === "participant")) {
        if (session.participants.size >= maxParticipants) throw new HttpError(409, "session-full");
        token = newToken();
        hash = digestHex(token);
        session.participants.set(hash, new Map());
        tokens.set(hash, { sessionId: session.id, role: "participant" });
      }
      return send(200, { sessionId: session.id, participantToken: token, contentId: session.contentId, phase: session.phase, submitted: Object.fromEntries(session.participants.get(hash)) });
    }

    const match = /^\/api\/spot\/sessions\/([A-Za-z0-9_-]{1,64})(?:\/(state|phase|responses|aggregate|reveal|close))?$/.exec(path);
    if (!match) throw new HttpError(404, "not-found");
    const [, sessionId, action] = match;

    if (!action) {
      if (method !== "DELETE") throw new HttpError(405, "method-not-allowed");
      const { session } = authorize(request, sessionId, ["instructor"]);
      removeSession(session);
      return send(204);
    }
    if (action === "state") {
      if (method !== "GET") throw new HttpError(405, "method-not-allowed");
      const { session, role, hash } = authorize(request, sessionId, ["instructor", "participant", "projector"]);
      return send(200, stateFor(session, role, hash));
    }
    if (action === "phase") {
      if (method !== "POST") throw new HttpError(405, "method-not-allowed");
      const { session, role, hash } = authorize(request, sessionId, ["instructor"]);
      const body = await readJson(request);
      if (session.phase === "closed") throw new HttpError(409, "session-closed", { phase: "closed" });
      if (!["lobby", "explore", "reveal"].includes(body.phase)) throw new HttpError(400, "invalid-phase");
      if (body.sceneId !== undefined && !session.sceneIds.includes(body.sceneId)) throw new HttpError(400, "unknown-scene");
      session.phase = body.phase;
      if (body.sceneId !== undefined) session.sceneId = body.sceneId;
      return send(200, stateFor(session, role, hash));
    }
    if (action === "responses") {
      if (method !== "POST") throw new HttpError(405, "method-not-allowed");
      stats.responsePosts += 1;
      const { session, hash } = authorize(request, sessionId, ["participant"]);
      const body = await readJson(request);
      if (typeof body.regionId !== "string" || !session.regionIds.has(body.regionId)) throw new HttpError(400, "unknown-region");
      if (!CHOICE_IDS.includes(body.choiceId)) throw new HttpError(400, "invalid-choice");
      const submitted = session.participants.get(hash);
      if (submitted.has(body.regionId)) throw new HttpError(409, "already-submitted", { regionId: body.regionId, choiceId: submitted.get(body.regionId) });
      if (session.phase !== "explore") throw new HttpError(409, "not-accepting", { phase: session.phase });
      submitted.set(body.regionId, body.choiceId);
      session.counts[body.regionId][body.choiceId] += 1;
      stats.acceptedResponses += 1;
      return send(201, { regionId: body.regionId, choiceId: body.choiceId });
    }
    if (action === "aggregate") {
      if (method !== "GET") throw new HttpError(405, "method-not-allowed");
      const { session, role } = authorize(request, sessionId, ["instructor", "projector"]);
      if (role === "projector") {
        if (session.phase !== "reveal") throw new HttpError(403, "projector-before-reveal");
        const scene = content.scenes.find(item => item.sceneId === session.sceneId);
        return send(200, sessionAggregate(session, scene.regions.map(region => region.id)));
      }
      const sceneFilter = new URL(request.url, "http://local").searchParams.get("sceneId");
      const scene = sceneFilter ? content.scenes.find(item => item.sceneId === sceneFilter && session.sceneIds.includes(item.sceneId)) : null;
      if (sceneFilter && !scene) throw new HttpError(400, "unknown-scene");
      return send(200, sessionAggregate(session, scene ? scene.regions.map(region => region.id) : [...session.regionIds]));
    }
    if (action === "reveal") {
      if (method !== "GET") throw new HttpError(405, "method-not-allowed");
      const { session, role } = authorize(request, sessionId, ["instructor", "participant"]);
      if (role === "participant" && session.phase !== "reveal") throw new HttpError(403, "reveal-before-phase");
      const sceneId = new URL(request.url, "http://local").searchParams.get("sceneId") ?? session.sceneId;
      if (role === "participant" && sceneId !== session.sceneId) throw new HttpError(403, "other-scene");
      const scene = content.scenes.find(item => item.sceneId === sceneId && session.sceneIds.includes(item.sceneId));
      if (!scene) throw new HttpError(400, "unknown-scene");
      stats.revealReads = (stats.revealReads ?? 0) + 1;
      return send(200, { sceneId: scene.sceneId, regions: scene.regions.map(region => ({ id: region.id, ...Object.fromEntries(REVEAL_FIELDS.map(key => [key, region[key]])) })) });
    }
    if (action === "close") {
      if (method !== "POST") throw new HttpError(405, "method-not-allowed");
      const { session, role, hash } = authorize(request, sessionId, ["instructor"]);
      session.phase = "closed";
      return send(200, stateFor(session, role, hash));
    }
    throw new HttpError(404, "not-found");
  }

  // ---- static files: public/spot at /, guide art at /assets/guide/, content JSON at /content/ ----
  function staticTarget(path) {
    let decoded;
    try { decoded = decodeURIComponent(path); } catch { return null; }
    if (decoded.includes("\0") || decoded.includes("\\")) return null;
    const parts = decoded.split("/").filter(Boolean);
    if (parts.some(part => part === ".." || part === "." || part.startsWith("."))) return null;
    let root = staticRoots.spot;
    let rest = parts;
    if (parts[0] === "content") {
      if (parts.length !== 2 || extname(parts[1]) !== ".json") return null;
      root = staticRoots.content; rest = parts.slice(1);
    } else if (parts[0] === "assets" && parts[1] === "guide") {
      root = staticRoots.guide; rest = parts.slice(2);
    }
    if (!rest.length) rest = ["index.html"];
    const file = resolve(root, ...rest);
    if (!file.startsWith(root + sep)) return null;
    if (!MIME[extname(file)]) return null;
    return file;
  }

  const gzipCache = new Map(); // etag -> gzipped bytes
  let notFoundCache = null;
  async function notFoundPage() {
    if (notFoundCache) return notFoundCache;
    try { notFoundCache = await readFile(resolve(staticRoots.spot, "404.html")); } catch { return null; }
    return notFoundCache;
  }
  async function serveStatic(request, response, path) {
    const headers = { ...SECURITY_HEADERS, "Cache-Control": "no-cache" };
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { ...headers, Allow: "GET, HEAD" }).end();
      return;
    }
    const file = staticTarget(path);
    let data = null;
    if (file) {
      try {
        if ((await stat(file)).isFile()) data = await readFile(file);
      } catch { data = null; }
    }
    if (!data) {
      // A person who opens a wrong address gets the friendly Korean page; a missing script, style, image or JSON stays plain text.
      const page = /^(?:\.html?)?$/i.test(extname(path.split("/").pop() ?? "")) ? await notFoundPage() : null;
      if (page) {
        response.writeHead(404, { ...headers, "Content-Type": "text/html; charset=utf-8", "Content-Length": page.length });
        response.end(request.method === "HEAD" ? undefined : page);
      } else {
        response.writeHead(404, { ...headers, "Content-Type": "text/plain; charset=utf-8" });
        response.end(request.method === "HEAD" ? undefined : "not found");
      }
      return;
    }
    if (file === resolve(staticRoots.spot, "index.html")) data = Buffer.from(withContentBase(data.toString("utf8")));
    if (file === resolve(staticRoots.content, "scenes.json")) data = Buffer.from(JSON.stringify(publicContent(content)));
    // Revalidate cheaply (a classroom of phones reloading costs one small 304 each) and compress text.
    const etag = `"${createHash("sha256").update(data).digest("base64url").slice(0, 27)}"`;
    const vary = { Vary: "Accept-Encoding", ETag: etag };
    const match = (request.headers["if-none-match"] ?? "").split(",").map(value => value.trim().replace(/^W\//, ""));
    if (match.includes(etag)) { response.writeHead(304, { ...headers, ...vary }).end(); return; }
    const type = MIME[extname(file)];
    let encoding = null;
    if (data.length > 1024 && /^(text\/|application\/(javascript|json)|image\/svg)/.test(type) && /\bgzip\b/.test(request.headers["accept-encoding"] ?? "")) {
      const cached = gzipCache.get(etag);
      const zipped = cached ?? gzipSync(data);
      if (!cached) { if (gzipCache.size > 64) gzipCache.clear(); gzipCache.set(etag, zipped); }
      if (zipped.length < data.length) { data = zipped; encoding = "gzip"; }
    }
    response.writeHead(200, { ...headers, ...vary, "Content-Type": type, "Content-Length": data.length, ...(encoding ? { "Content-Encoding": encoding } : {}) });
    response.end(request.method === "HEAD" ? undefined : data);
  }

  const server = createServer(async (request, response) => {
    // Short id to match a user's report with the host log. Sent back as X-Request-Id.
    const requestId = randomBytes(6).toString("base64url");
    const startedAt = performance.now();
    response.setHeader("X-Request-Id", requestId);
    if (accessLog) response.on("finish", () => {
      const route = (request.url ?? "/").split("?")[0].replace(/^\/api\/spot\/sessions\/[^/]+/, "/api/spot/sessions/:id");
      try { accessLog(JSON.stringify({ t: new Date(now()).toISOString(), rid: requestId, method: request.method, route: route.startsWith("/api/") ? route : "static", status: response.statusCode, ms: Math.round(performance.now() - startedAt) })); }
      catch { /* logging never breaks a request */ }
    });
    try {
      sweep();
      if (mode === "demo" && !isLoopback(request.socket.remoteAddress)) throw new HttpError(403, "loopback-only");
      const path = (request.url ?? "/").split("?")[0];
      if (mode === "approved" && !["GET", "HEAD", "OPTIONS"].includes(request.method) && request.headers.origin !== publicOrigin) {
        throw new HttpError(403, "cross-origin"); // sign-in uses a cookie, so writes must come from our own pages
      }
      if (mode === "approved" && path === "/teacher" && request.method === "GET") {
        response.writeHead(303, { ...SECURITY_HEADERS, Location: "/#teach", "Cache-Control": "no-store" }).end();
        return;
      }
      if (mode === "approved" && teacherRoutes && path.startsWith("/teacher/") && (await teacherRoutes(request, response, path))) return;
      if (path.startsWith("/api/")) {
        await api(request, response, path);
        if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) persist();
      }
      else await serveStatic(request, response, path);
    } catch (error) {
      // The client went away mid-request (closed tab, lost Wi-Fi, server shutdown deadline): nothing to answer or log.
      if (!(error instanceof HttpError) && (error?.code === "ECONNRESET" || error?.message === "aborted")) { response.destroy(); return; }
      const status = error instanceof HttpError ? error.status : 500;
      const body = error instanceof HttpError ? { error: error.code, ...error.body } : { error: "internal", requestId };
      if (status === 500) console.error(JSON.stringify({ level: "error", rid: requestId, message: String(error?.message ?? error).slice(0, 200) }));
      if (!response.headersSent) {
        response.writeHead(status, { ...SECURITY_HEADERS, "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8", Connection: "close" });
        response.end(JSON.stringify(body));
      } else response.destroy();
      if (status === 413) request.resume();
    }
  });

  // Slow or idle clients cannot hold connections open for minutes.
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  // Approved mode is served over https only, so browsers may remember that.
  if (mode === "approved" && publicOrigin?.startsWith("https:")) {
    server.prependListener("request", (request, response) => { if (!response.headersSent) response.setHeader("Strict-Transport-Security", "max-age=31536000"); });
  }
  const restoredSessions = restore();
  const timer = setInterval(sweep, 30_000);
  timer.unref();
  server.on("close", () => { clearInterval(timer); if (saveTimer) saveNow(); });
  server.spotFlush = saveNow;
  server.spotRestored = restoredSessions;
  // In-process hooks for tests: counts only, never tokens or choices.
  server.spotSweep = sweep;
  server.spotStats = () => ({ ...stats, sessions: sessions.size, joinWindows: joinAttempts.size });
  return server;
}

// Serves index.html with data-content-base="/content/" so the UI reads content from this server.
export function withContentBase(html) {
  if (/data-content-base="[^"]*"/.test(html)) return html.replace(/data-content-base="[^"]*"/, 'data-content-base="/content/"');
  return html.replace(/<html\b/i, '<html data-content-base="/content/"');
}

export function loadContentFiles(dir = DEFAULT_STATIC.content) {
  const read = name => JSON.parse(readFileSync(resolve(dir, name), "utf8"));
  return { content: read("scenes.json"), framework: read("framework.json"), catalog: read("catalog.json"), demo: read("demo.json") };
}

// ---- process lifecycle for the CLI entries (never installed by createSpotServer, which tests import) ----

// SIGTERM/SIGINT: stop accepting, let in-flight requests finish (up to timeoutMs, then drop what is left),
// flush the optional file store, write one JSON line and exit 0. A second signal while stopping is ignored.
export function installGracefulShutdown(server, {
  timeoutMs = 8_000, signals = ["SIGTERM", "SIGINT"],
  log = (line, done) => process.stdout.write(`${line}\n`, done), exit = code => process.exit(code),
} = {}) {
  let stopping = false;
  const stop = signal => {
    if (stopping) return;
    stopping = true;
    const startedAt = Date.now();
    // Keep-alive sockets that finish their request while we wait are closed as soon as they go idle.
    const idle = setInterval(() => server.closeIdleConnections?.(), 100);
    const force = setTimeout(() => server.closeAllConnections?.(), timeoutMs);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearInterval(idle);
      clearTimeout(force);
      try { server.spotFlush?.(); } catch { /* the store logs its own write errors */ }
      const line = JSON.stringify({ level: "info", event: "shutdown", signal, ms: Math.round(Date.now() - startedAt) });
      try { log(line, () => exit(0)); } catch { exit(0); }
    };
    server.close(finish);
    server.closeIdleConnections?.();
  };
  for (const signal of signals) process.on(signal, () => stop(signal));
  return stop;
}

// Last resort for the CLI entries: one JSON error line (no request data, no stack) and exit 1,
// so the host restarts a clean process instead of keeping one in an unknown state.
export function installFatalHandlers({ log = line => process.stderr.write(`${line}\n`), exit = code => process.exit(code) } = {}) {
  const fatal = event => error => {
    try { log(JSON.stringify({ level: "error", event, name: String(error?.name ?? "Error").slice(0, 40), message: String(error?.message ?? error).slice(0, 200) })); }
    finally { exit(1); }
  };
  process.on("unhandledRejection", fatal("unhandledRejection"));
  process.on("uncaughtException", fatal("uncaughtException"));
}

function parsePort(argv) {
  const at = argv.indexOf("--port");
  const port = at >= 0 ? Number(argv[at + 1]) : 8740;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("--port 값 오류");
  return port;
}

// Approved classroom start (only after approval): node server/spot-server.mjs --mode approved
// Needs SPOT_APPROVED=1, approved content, CULTURE_SPOT_ORIGIN (https) and the v0.11 Google sign-in settings.
export async function startApproved(env = process.env, files = loadContentFiles()) {
  if (env.SPOT_APPROVED !== "1") throw new Error("SPOT_APPROVED=1 이 없어 운영 모드를 시작하지 않습니다");
  const { googleTeacherAccess } = await import("../scripts/teacher-access.mjs");
  const access = googleTeacherAccess(env);
  if (typeof access.isTeacher !== "function" || !env.CULTURE_SPOT_ORIGIN) throw new Error("Google 강사 로그인 설정이 필요합니다");
  return createSpotServer({
    ...files, mode: "approved", approved: true, origin: env.CULTURE_SPOT_ORIGIN, storeFile: env.SPOT_STORE_FILE || null,
    accessLog: env.SPOT_ACCESS_LOG === "1" ? line => console.log(line) : null,
    instructorAuth: request => access.isTeacher(request), teacherRoutes: (request, response, path) => access.handle(request, response, path),
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href && process.argv.includes("--mode") && process.argv[process.argv.indexOf("--mode") + 1] === "approved") {
  installFatalHandlers();
  const server = await startApproved().catch(error => { console.error(error.message); process.exit(1); });
  const port = Number(process.env.PORT ?? 8080);
  server.listen(port, "0.0.0.0", () => console.log(`CULTURE SPOT SP 운영 모드: 포트 ${port}, origin ${process.env.CULTURE_SPOT_ORIGIN}`));
  installGracefulShutdown(server);
} else if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const files = loadContentFiles();
  const errors = [...validateContent(files.content, files.framework), ...validateCatalog(files.catalog, files.content)];
  if (errors.length) {
    console.error("콘텐츠 검증 실패, 서버를 시작하지 않습니다:\n- " + errors.join("\n- "));
    process.exit(1);
  }
  installFatalHandlers();
  const fromEnv = process.env.SPOT_INSTRUCTOR_TOKEN;
  const instructorToken = fromEnv && fromEnv.length >= 16 ? fromEnv : newToken();
  const server = createSpotServer({ ...files, mode: "demo", approved: false, instructorToken, storeFile: process.env.SPOT_STORE_FILE || null });
  server.listen(parsePort(process.argv), "127.0.0.1", () => {
    const { port } = server.address();
    console.log(`CULTURE SPOT SP 모의 서버: http://127.0.0.1:${port}/ (루프백 전용, 합성·모의 검증용, 운영 아님)`);
    if (!fromEnv) console.log(`강사 생성 토큰(X-Spot-Instructor, 이번 실행 한정): ${instructorToken}`);
    else console.log("강사 생성 토큰: SPOT_INSTRUCTOR_TOKEN 환경변수 값 사용");
  });
  installGracefulShutdown(server);
}
