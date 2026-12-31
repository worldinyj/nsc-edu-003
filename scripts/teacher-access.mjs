import { createHash, randomBytes } from "node:crypto";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";

import { createTeacherStore } from "./sessions/store.mjs";

const instructorEmail = "pasionyj@gmail.com";
const flowLifetime = 10 * 60;
const sessionLifetime = 4 * 60 * 60;
const key = () => randomBytes(32).toString("base64url");
const digest = (kind, token) => createHash("sha256").update(`${kind}:${token}`).digest("hex");
const validKey = token => typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);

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
  if (!clientId && !clientSecret && !publicOrigin) return createTeacherAccess();
  if (!clientId || !clientSecret || !publicOrigin) throw new Error("Incomplete Google sign-in configuration.");
  const origin = new URL(publicOrigin);
  const loopback = origin.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  if (publicOrigin !== origin.origin || (origin.protocol !== "https:" && !loopback)) {
    throw new Error("CULTURE_SPOT_ORIGIN must be an HTTPS origin or an HTTP loopback origin.");
  }
  const redirect = new URL("/teacher/callback", origin).href;
  const store = createTeacherStore(env);
  if (!store) throw new Error("Google instructor login requires persistent storage.");
  const client = new OAuth2Client({ clientId, clientSecret, redirectUri: redirect });
  return createTeacherAccess({
    origin, store,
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

export function createTeacherAccess({ origin, authorize, verify, expectedSubject, store } = {}) {
  const secure = origin?.protocol === "https:";
  const flowName = `${secure ? "__Host-" : ""}cs-teacher-flow`;
  const sessionName = `${secure ? "__Host-" : ""}cs-teacher-session`;
  const configured = Boolean(authorize && verify && store);

  function cookie(name, value, seconds) {
    return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure ? "; Secure" : ""}`;
  }

  function readCookie(request, name) {
    const prefix = name + "=";
    return request.headers.cookie?.split(";").map(entry => entry.trim())
      .find(entry => entry.startsWith(prefix))?.slice(prefix.length);
  }

  async function save(kind, token, value, lifetime) {
    await store.put(digest(kind, token), { ...value, expires: Date.now() + 1000 * lifetime });
  }

  async function take(kind, token, consume = false) {
    if (!configured || !validKey(token)) return;
    const id = digest(kind, token);
    const data = consume ? await store.consume(id) : await store.get(id);
    return data?.expires > Date.now() ? data : undefined;
  }

  async function revoke(kind, token) {
    if (validKey(token)) await store.remove(digest(kind, token));
  }

  function redirect(response, url, cookies = []) {
    response.writeHead(303, {
      Location: url, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
      ...(cookies.length ? { "Set-Cookie": cookies } : {}),
    }).end();
  }

  async function isTeacher(request) {
    return Boolean(await take("session", readCookie(request, sessionName)));
  }

  function sameOrigin(request) {
    return Boolean(origin && request.headers.origin === origin.origin);
  }

  async function handle(request, response, path) {
    if (!["/teacher/status", "/teacher/login", "/teacher/callback", "/teacher/logout"].includes(path)) return false;
    const method = path === "/teacher/logout" ? "POST" : "GET";
    if (request.method !== method) {
      response.writeHead(405, { Allow: method, "Cache-Control": "no-store" }).end();
      return true;
    }
    if (path === "/teacher/status") {
      try {
        const signedIn = await isTeacher(request);
        response.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" })
          .end(JSON.stringify({ configured, signedIn }));
      } catch {
        response.writeHead(503, { "Cache-Control": "no-store" }).end();
      }
      return true;
    }
    if (!configured) {
      loginPage(response, 503, "이 서버의 Google 로그인이 아직 설정되지 않았습니다.", false);
      return true;
    }
    try {
      if (path === "/teacher/logout") {
        if (!sameOrigin(request)) {
          response.writeHead(403, { "Cache-Control": "no-store" }).end();
          return true;
        }
        await revoke("session", readCookie(request, sessionName));
        await revoke("flow", readCookie(request, flowName));
        redirect(response, "/#teach", [cookie(sessionName, "", 0), cookie(flowName, "", 0)]);
        return true;
      }

      if (path === "/teacher/login") {
        const id = key();
        const state = key();
        const nonce = key();
        const { target, verifier } = await authorize({ state, nonce });
        await revoke("flow", readCookie(request, flowName));
        await save("flow", id, { state, nonce, verifier }, flowLifetime);
        redirect(response, target, [cookie(flowName, id, flowLifetime)]);
        return true;
      }

      const params = new URL(request.url, origin).searchParams;
      const id = readCookie(request, flowName);
      const flow = await take("flow", id, true);
      response.setHeader("Set-Cookie", cookie(flowName, "", 0));
      if (!flow || params.get("state") !== flow.state || !params.get("code") || params.has("error")) {
        loginPage(response, 401, "로그인 요청이 만료되었거나 취소되었습니다. 다시 시도해 주세요.", true);
        return true;
      }
      const identity = await verify({ code: params.get("code"), verifier: flow.verifier });
      if (!identity?.sub || identity.nonce !== flow.nonce || identity.email_verified !== true
        || identity.email?.toLowerCase() !== instructorEmail
        || (expectedSubject && identity.sub !== expectedSubject)) {
        await revoke("session", readCookie(request, sessionName));
        response.setHeader("Set-Cookie", [cookie(flowName, "", 0), cookie(sessionName, "", 0)]);
        loginPage(response, 403, "이 Google 계정에는 교사용 권한이 없습니다.", true);
        return true;
      }
      await revoke("session", readCookie(request, sessionName));
      const session = key();
      await save("session", session, { subject: identity.sub }, sessionLifetime);
      redirect(response, "/#teach", [cookie(flowName, "", 0), cookie(sessionName, session, sessionLifetime)]);
    } catch {
      loginPage(response, 401, "Google 로그인 확인에 실패했습니다. 잠시 후 다시 시도해 주세요.", true);
    }
    return true;
  }

  return { isTeacher, sameOrigin, handle };
}
