import { test } from "node:test";
import assert from "node:assert/strict";
import { createTeacherAccess } from "../scripts/teacher-access.mjs";
import { createTeacherStore } from "../scripts/sessions/store.mjs";
import { createCultureServer } from "../scripts/serve.mjs";

test("teacher permission requires a verified Google identity and survives a server change", async t => {
  const origin = new URL("https://culture-spot.ai.studio");
  const env = { CULTURE_SESSION_MODE: "memory" };
  const store = createTeacherStore(env);
  let nonce;
  const options = {
    origin, store,
    async authorize(flow) {
      nonce = flow.nonce;
      return { target: `https://accounts.google.com/?state=${flow.state}`, verifier: "test-verifier" };
    },
    async verify({ code, verifier }) {
      assert.equal(verifier, "test-verifier");
      return {
        sub: "test-google-sub",
        email: code === "different" ? "other@example.test" : "pasionyj@gmail.com",
        email_verified: code !== "unverified",
        nonce: code === "wrong-nonce" ? "wrong" : nonce,
      };
    },
  };
  const servers = await Promise.all([1, 2].map(async () => {
    const server = createCultureServer({ env, teacher: createTeacherAccess(options) });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    return `http://127.0.0.1:${server.address().port}`;
  }));
  const request = (path, opts = {}, server = 0) => fetch(servers[server] + path, { redirect: "manual", ...opts });
  const cookie = response => response.headers.getSetCookie().at(-1).split(";")[0];

  async function login(code) {
    const start = await request("/teacher/login");
    assert.equal(start.status, 303);
    const state = new URL(start.headers.get("location")).searchParams.get("state");
    const callback = `/teacher/callback?state=${state}&code=${code}`;
    const headers = { Cookie: cookie(start) };
    const response = await request(callback, { headers }, 1);
    assert.equal((await request(callback, { headers })).status, 401);
    return response;
  }
  for (const code of ["different", "unverified", "wrong-nonce"]) assert.equal((await login(code)).status, 403);
  const authorized = await login("authorized");
  assert.equal(authorized.status, 303);
  assert.match(authorized.headers.getSetCookie().at(-1), /__Host-cs-teacher-session=.*HttpOnly; SameSite=Lax; Max-Age=14400; Secure/);
  const headers = { Cookie: cookie(authorized), Origin: origin.origin };
  assert.deepEqual(await (await request("/teacher/status", { headers })).json(), { configured: true, signedIn: true });
  assert.equal((await request("/api/sessions", { headers })).status, 200);
  assert.equal((await request("/api/sessions", { headers: { Authorization: "Bearer old-host-key" } })).status, 401);
  assert.equal((await request("/teacher/logout", { method: "POST", headers: { ...headers, Origin: "https://cross-site.invalid" } })).status, 403);
  assert.equal((await request("/teacher/logout", { method: "POST", headers })).status, 303);
  assert.equal((await request("/api/sessions", { headers }, 1)).status, 401);
});
