// UI ↔ server integration over loopback HTTP with happy-dom (synthetic participants only).
// Run: npm install --no-save --no-package-lock happy-dom && npm run test:integration
const repo = process.argv[2] ?? new URL("../..", import.meta.url).pathname.replace(/\/$/, "");
const { createSpotServer, loadContentFiles } = await import(`${repo}/server/spot-server.mjs`);
const happy = await import(`${repo}/node_modules/happy-dom/lib/index.js`);
const { mount } = await import(`${repo}/public/spot/spot-ui.mjs`);
const files = loadContentFiles();
const token = "local-instructor-token-0001";
const server = createSpotServer({ ...files, instructorToken: token });
await new Promise(r => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;
const flush = async (n = 20) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 5)); };
async function page(hash, sessionStore = {}) {
  const html = await (await fetch(base)).text();
  const win = new happy.Window({ url: base + hash, settings: { disableJavaScriptFileLoading: true, disableCSSFileLoading: true } });
  win.document.write(html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<link rel="stylesheet"[^>]*>/gi, ""));
  for (const [k, v] of Object.entries(sessionStore)) win.sessionStorage.setItem(k, v);
  const f = (u, i) => fetch(new URL(String(u), base), i);
  const app = await mount({ win, doc: win.document, fetch: f, storage: win.localStorage, sessionStorage: win.sessionStorage });
  return { win, doc: win.document, app, $: s => win.document.querySelector(s), close: async () => { app.destroy(); await win.happyDOM.close(); } };
}
const check = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) process.exitCode = 1; };
const assets = await Promise.all(["assets/office.webp", "assets/guide/dori-poses.webp", "spot.css", "spot-ui.mjs", "spot-aggregate.mjs", "content/scenes.json"].map(async p => [p, (await fetch(base + p)).status]));
for (const [p, s] of assets) check(s === 200, `static ${p} -> ${s}`);
const html = await (await fetch(base)).text();
check(html.includes('data-content-base="/content/"'), "server rewrites content base");

const teach = await page("#teach");
check(teach.$("#teach-qr")?.dataset.qr === "placeholder", "teach QR placeholder (demo mode)");
teach.$("#teach-token").value = token; teach.$("#teach-create").click(); await flush();
const code = teach.$("#teach-code")?.textContent;
check(/^[A-Z2-9]{6}$/.test(code ?? ""), `join code ${code}`);
const projKey = teach.$("#teach-projector-key").textContent;
const trainees = [];
for (let i = 0; i < 6; i++) {
  const t = await page("#join");
  t.$("#join-code").value = code.toLowerCase(); t.$("#join-code").dispatchEvent(new t.win.Event("input"));
  t.$("#view-join form").dispatchEvent(new t.win.Event("submit", { cancelable: true })); await flush();
  trainees.push(t);
}
check(trainees.every(t => t.$("#join-phase")?.textContent.includes("로비")), "trainees in lobby");
teach.$('[data-phase="explore"]').click(); await flush();
check(/참가 6명/.test(teach.$("#teach-count").textContent), `teach count: ${teach.$("#teach-count").textContent}`);
for (const t of trainees) { t.app.rerender(); }
await flush(60);
let i = 0;
for (const t of trainees) {
  for (const rid of ["office-r1", "office-r2", "office-r3", "office-r4"]) {
    t.$(`#view-join .region-item[data-region="${rid}"]`)?.click();
    t.$(`#join-panel .choice[data-choice="${i % 3 === 0 && rid !== "office-r3" ? "opportunity" : "practice"}"]`)?.click();
    t.$("#join-confirm")?.click(); await flush(6);
  }
  i++;
}
check(trainees.every(t => /4 \/ 4 제출함/.test(t.doc.body.textContent)), "each trainee submitted 4");
// duplicate attempt via API directly -> 409
const saved = JSON.parse(trainees[0].win.sessionStorage.getItem("nsc-edu-003.spot.participant.v1"));
const dup = await fetch(`${base}api/spot/sessions/${saved.sessionId}/responses`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${saved.participantToken}` }, body: JSON.stringify({ regionId: "office-r1", choiceId: "practice" }) });
check(dup.status === 409, `duplicate -> ${dup.status}`);
// reload a trainee: restores, no POST
const stats0 = server.spotStats().responsePosts;
const re = await page("#join", { "nsc-edu-003.spot.participant.v1": JSON.stringify(saved) }); await flush(40);
check(/4 \/ 4 제출함/.test(re.doc.body.textContent) && server.spotStats().responsePosts === stats0, "reload restores, zero re-sends");
await re.close();
teach.$('[data-phase="reveal"]').click(); await flush(40);
check(!!teach.doc.querySelector("#teach-heatmap"), "teach heatmap preview");
const proj = await page(`#projector=${projKey}`); await flush(40);
const spots = proj.doc.querySelectorAll("#projector-heatmap .heat-spot");
check(spots.length === 4, `projector spots ${spots.length}`);
console.log("projector list:", [...proj.doc.querySelectorAll("#projector-heatmap .heat-list li")].map(li => li.textContent).join(" | "));
for (const t of trainees) t.app.rerender(); await flush(40);
trainees[0].$('#view-join .region-item[data-region="office-r1"]').click();
check(!!trainees[0].$('#join-panel [data-reveal="office-r1"]'), "trainee sees reveal after 결과 공개");
teach.$('[data-phase="closed"]').click(); await flush(20);
check(teach.$("#teach-phase").textContent === "종료", "closed");
teach.$("#teach-delete").click(); teach.$("#teach-delete-yes").click(); await flush(20);
check(server.spotStats().sessions === 0, "session deleted");
for (const p of [teach, proj, ...trainees]) await p.close();
server.close();
