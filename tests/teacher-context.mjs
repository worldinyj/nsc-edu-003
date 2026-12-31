import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createTeacherAccess } from "../scripts/teacher-access.mjs";
import { createCultureServer } from "../scripts/serve.mjs";

export async function teacherTestSite({ enablePilot = false } = {}) {
  if (process.env.CULTURE_SPOT_TEST_URL) {
    const base = new URL(process.env.CULTURE_SPOT_TEST_URL);
    return {
      base,
      async signIn(context) {
        const path = process.env.CULTURE_SPOT_TEST_TEACHER_STATE;
        if (path) {
          const state = JSON.parse(await readFile(path, "utf8"));
          await context.addCookies(state.cookies);
        }
      },
      async close() {},
    };
  }

  const base = new URL("http://127.0.0.1");
  const teacherEmail = "instructor@example.test";
  const access = createTeacherAccess({
    origin: base,
    teacherEmail,
    async authorize({ state, nonce }) {
      const callback = new URL("/teacher/callback", base);
      callback.search = new URLSearchParams({ state, code: "test-teacher" }).toString();
      return { target: callback.href, verifier: nonce };
    },
    async verify({ code, verifier }) {
      assert.equal(code, "test-teacher");
      return { sub: "test-teacher", email: teacherEmail, email_verified: true, nonce: verifier };
    },
  });
  const server = await createCultureServer({ access, enablePilot });
  server.listen(0, base.hostname);
  await once(server, "listening");
  base.port = server.address().port;
  return {
    base,
    async signIn(context) {
      const result = await context.request.get(new URL("/teacher/login", base).href);
      assert.equal(result.status(), 200);
      assert.equal(new URL(result.url()).pathname, "/teacher");
    },
    async close() {
      await new Promise(resolve => server.close(resolve));
    },
  };
}
