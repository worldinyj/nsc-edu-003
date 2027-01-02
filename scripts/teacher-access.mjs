import { randomBytes } from "node:crypto";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";

const flowLifetime = 10 * 60;
const sessionLifetime = 4 * 60 * 60;
const key = () => randomBytes(32).toString("base64url");

function loginPage(response, status, message, available) {
  response.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
  });
  response.end(`<!doctype html>
<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>CULTURE SPOT 교사용 로그인</title><link rel="stylesheet" href="/style.css">
<main><header class="intro"><div><p class="kicker">CULTURE SPOT</p>
<h1>교사용 로그인</h1><p>${message}</p>
<div class="classroom-actions student-entry">
${available ? '<a class="primary route-link" href="/teacher/login">Google로 로그인</a>' : ""}
<a class="quiet route-link" href="/#student">학생용 시작 화면</a>
</div></div></header></main></html>`);
}

export function googleTeacherAccess(env = process.env) {
  const clientId = env.CULTURE_SPOT_GOOGLE_CLIENT_ID;
  const clientSecret = env.CULTURE_SPOT_GOOGLE_CLIENT_SECRET;
  const publicOrigin = env.CULTURE_SPOT_ORIGIN;
  const teacherEmail = env.CULTURE_SPOT_TEACHER_EMAIL?.trim().toLowerCase();
  if (!clientId && !clientSecret && !publicOrigin && !teacherEmail) return createTeacherAccess();
  if (!clientId || !clientSecret || !publicOrigin || !teacherEmail) {
    throw new Error("Incomplete Google sign-in configuration. Set CULTURE_SPOT_TEACHER_EMAIL along with the OAuth client and origin.");
  }
  const origin = new URL(publicOrigin);
  const loopback = origin.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  if (publicOrigin !== origin.origin || (origin.protocol !== "https:" && !loopback)) {
    throw new Error("CULTURE_SPOT_ORIGIN must be an HTTPS origin or an HTTP loopback origin.");
  }
  const redirect = new URL("/teacher/callback", origin).href;
  const client = new OAuth2Client({ clientId, clientSecret, redirectUri: redirect });
  return createTeacherAccess({
    origin,
    teacherEmail,
    expectedSubject: env.CULTURE_SPOT_GOOGLE_TEACHER_SUB,
    async authorize({ state, nonce }) {
      const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
      const target = new URL(client.generateAuthUrl({
        scope: ["openid", "email"],
        prompt: "select_account",
        state,
        code_challenge: codeChallenge,
        code_challenge_method: CodeChallengeMethod.S256,
      }));
      target.searchParams.set("nonce", nonce);
      return { target: target.href, verifier: codeVerifier };
    },
    async verify({ code, verifier }) {
      const { tokens } = await client.getToken({ code, codeVerifier: verifier });
      if (!tokens.id_token) return null;
      const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
      return ticket.getPayload();
    },
  });
}

export function createTeacherAccess({ origin, authorize, verify, teacherEmail, expectedSubject } = {}) {
  const secure = origin?.protocol === "https:";
  const flowName = `${secure ? "__Host-" : ""}cs-teacher-flow`;
  const sessionName = `${secure ? "__Host-" : ""}cs-teacher-session`;
  const flows = new Map();
  const sessions = new Map();

  function cookie(name, value, seconds) {
    return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure ? "; Secure" : ""}`;
  }

  function readCookie(request, name) {
    const prefix = name + "=";
    return request.headers.cookie?.split(";").map(entry => entry.trim())
      .find(entry => entry.startsWith(prefix))?.slice(prefix.length);
  }

  function store(records, id, value, lifetime) {
    const now = Date.now();
    for (const [recordId, data] of records) {
      if (data.expires <= now) records.delete(recordId);
    }
    if (records.size >= 2048) records.delete(records.keys().next().value);
    records.set(id, { ...value, expires: now + 1000 * lifetime });
  }

  function get(records, id) {
    const data = records.get(id);
    if (data && data.expires > Date.now()) return data;
    records.delete(id);
  }

  function redirect(response, url, cookies = []) {
    response.writeHead(303, {
      Location: url, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
      ...(cookies.length ? { "Set-Cookie": cookies } : {}),
    }).end();
  }

  function requireTeacher(request, response) {
    if (get(sessions, readCookie(request, sessionName))) return true;
    loginPage(response, authorize ? 401 : 503, authorize
      ? "허용된 Google 계정으로 로그인하면 교사용 기능을 이용할 수 있습니다."
      : "이 서버의 Google 로그인이 아직 설정되지 않았습니다.", Boolean(authorize));
    return false;
  }

  async function handle(request, response, path) {
    if (!["/teacher/login", "/teacher/callback", "/teacher/logout"].includes(path)) return false;
    const method = path === "/teacher/logout" ? "POST" : "GET";
    if (request.method !== method) {
      response.writeHead(405, { Allow: method, "Cache-Control": "no-store" }).end();
      return true;
    }
    if (!authorize) {
      requireTeacher(request, response);
      return true;
    }
    if (path === "/teacher/logout") {
      if (request.headers.origin !== origin.origin) {
        response.writeHead(403, { "Cache-Control": "no-store" }).end();
        return true;
      }
      sessions.delete(readCookie(request, sessionName));
      flows.delete(readCookie(request, flowName));
      const cookies = [cookie(sessionName, "", 0), cookie(flowName, "", 0)];
      if (request.headers.accept === "application/json") {
        response.writeHead(204, { "Cache-Control": "no-store", "Set-Cookie": cookies }).end();
      } else {
        redirect(response, "/", cookies);
      }
      return true;
    }

    try {
      if (path === "/teacher/login") {
        const id = key();
        const state = key();
        const nonce = key();
        const { target, verifier } = await authorize({ state, nonce });
        flows.delete(readCookie(request, flowName));
        store(flows, id, { state, nonce, verifier }, flowLifetime);
        redirect(response, target, [cookie(flowName, id, flowLifetime)]);
        return true;
      }

      const params = new URL(request.url, origin).searchParams;
      const id = readCookie(request, flowName);
      const flow = get(flows, id);
      flows.delete(id);
      response.setHeader("Set-Cookie", cookie(flowName, "", 0));
      if (!flow || params.get("state") !== flow.state || !params.get("code") || params.has("error")) {
        loginPage(response, 401, "로그인 요청이 만료되었거나 취소되었습니다. 다시 시도해 주세요.", true);
        return true;
      }
      const identity = await verify({ code: params.get("code"), verifier: flow.verifier });
      if (!identity?.sub || identity.nonce !== flow.nonce || identity.email_verified !== true
        || !teacherEmail || identity.email?.toLowerCase() !== teacherEmail
        || (expectedSubject && identity.sub !== expectedSubject)) {
        sessions.delete(readCookie(request, sessionName));
        response.setHeader("Set-Cookie", [cookie(flowName, "", 0), cookie(sessionName, "", 0)]);
        loginPage(response, 403, "이 Google 계정에는 교사용 권한이 없습니다.", true);
        return true;
      }
      sessions.delete(readCookie(request, sessionName));
      const session = key();
      store(sessions, session, { subject: identity.sub }, sessionLifetime);
      redirect(response, "/teacher#teach", [cookie(flowName, "", 0), cookie(sessionName, session, sessionLifetime)]);
    } catch {
      loginPage(response, 401, "Google 로그인 확인에 실패했습니다. 잠시 후 다시 시도해 주세요.", true);
    }
    return true;
  }

  // Non-writing check for API routes (CULTURE SPOT SP classroom server).
  const isTeacher = request => Boolean(get(sessions, readCookie(request, sessionName)));
  return { requireTeacher, handle, isTeacher };
}
