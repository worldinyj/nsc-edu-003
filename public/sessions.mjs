const roomCodePattern = /^[2-9A-HJ-NP-Z]{8}$/;
export const isSessionJoinRoute = hash => hash === "#join" || (hash.startsWith("#join-") && roomCodePattern.test(hash.slice(6)));

export function mountSessions({ scenes, getScene, getSubmission, setScope }) {
  const get = id => document.getElementById(id);
  const date = value => new Date(value).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" });
  const prefix = "culture-spot-sessions.";
  const sceneFor = id => scenes.find(item => item.id === id);
  const read = (storage, key, fallback) => {
    try { return JSON.parse(window[storage].getItem(prefix + key)) ?? fallback; }
    catch { return fallback; }
  };
  function save(storage, key, value) {
    try {
      if (value === null) window[storage].removeItem(prefix + key);
      else window[storage].setItem(prefix + key, JSON.stringify(value));
      return true;
    } catch { return false; }
  }

  const joinStatus = get("session-join-status");
  const submitStatus = get("session-submit-status");
  const teacherStatus = get("session-teacher-status");
  const submit = get("session-submit");
  const resume = get("session-resume");
  const hostForm = get("session-host-form");
  const list = get("session-room-list");
  const roomPanel = get("session-room");
  const joinForm = get("session-join-form");
  const teacherControls = get("session-teacher-controls");
  const login = get("session-google-login");
  let registry = new Map();
  let signedIn = false;
  save("localStorage", "host", null);
  let student = read("sessionStorage", "active", null);
  let shownCode = "";
  let studentMessage = "";
  let roomRequest = 0;
  const pendingChanges = new Set();

  function element(tag, label, className) {
    const item = document.createElement(tag);
    if (label) item.textContent = label;
    if (className) item.className = className;
    return item;
  }

  async function request(path, method = "GET", token, body) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body) headers["Content-Type"] = "application/json";
    let response;
    try {
      response = await fetch(`./api/sessions${path}`, {
        method, headers, body: body && JSON.stringify(body), cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
    } catch { throw new Error("연결을 확인한 뒤 다시 시도하세요."); }
    const value = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(value.error ?? "수업 요청을 처리할 수 없습니다."), { status: response.status });
    return value;
  }

  function rememberStudent() {
    return save("sessionStorage", "active", student);
  }

  function renderStudent(id) {
    const panel = get("session-student");
    panel.hidden = !student;
    if (!student) return;
    const correctScene = student.scene === id;
    get("session-student-title").textContent = `익명 수업 · ${student.code}`;
    get("session-student-details").textContent = `${sceneFor(student.scene)?.title} · ${date(student.expiresAt)}까지 참여할 수 있습니다.`;
    resume.href = `#play-${student.scene}`;
    resume.hidden = correctScene;
    submit.hidden = !correctScene;
    submitStatus.textContent = studentMessage || (student.submitted
      ? "제출 완료. 참여 시간 안에 다시 제출하면 응답이 갱신됩니다."
      : "수업에서 찾은 단서와 판단 선택을 제출하면 강사에게 집계로 표시됩니다.");
  }

  const codeInput = get("session-code");
  codeInput.addEventListener("input", () => { codeInput.value = codeInput.value.toUpperCase(); });
  joinForm.addEventListener("submit", async event => {
    event.preventDefault();
    const code = codeInput.value.trim().toUpperCase();
    if (!roomCodePattern.test(code)) return;
    const button = joinForm.querySelector("button");
    button.disabled = true;
    joinStatus.textContent = "수업에 연결하고 있습니다.";
    try {
      const saved = read("localStorage", "student", {});
      for (const [key, item] of Object.entries(saved)) {
        if (item.expiresAt <= Date.now()) delete saved[key];
      }
      const token = saved[code]?.token ?? (student?.code === code ? student.token : Array.from(
        crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, "0"),
      ).join(""));
      saved[code] = { token, expiresAt: Date.now() + 7200000 };
      save("localStorage", "student", saved);
      const joined = await request(`/${code}/join`, "POST", token);
      student = { code, token, ...joined };
      saved[code].expiresAt = joined.expiresAt;
      save("localStorage", "student", saved);
      rememberStudent();
      studentMessage = "";
      location.hash = `#play-${student.scene}`;
    } catch (error) {
      joinStatus.textContent = error.message;
    } finally { button.disabled = false; }
  });

  submit.addEventListener("click", async () => {
    if (student?.scene !== getScene()) return;
    const target = student;
    submit.disabled = true;
    submitStatus.textContent = "응답을 제출하고 있습니다.";
    try {
      await request(`/${target.code}/submit`, "POST", target.token, getSubmission(target.scene));
      if (student !== target) return;
      student.submitted = true;
      rememberStudent();
      studentMessage = "";
    } catch (error) {
      if (student !== target) return;
      studentMessage = error.message;
    } finally {
      submit.disabled = false;
      renderStudent(getScene());
    }
  });

  get("session-leave").addEventListener("click", () => {
    student = null;
    studentMessage = "";
    rememberStudent();
    setScope("");
    renderStudent(getScene());
    location.hash = "#student";
  });

  get("session-host-scene").append(...scenes.map(item => new Option(item.title, item.id)));
  const controls = (label, callback) => {
    const button = element("button", label, "quiet");
    button.type = "button";
    button.addEventListener("click", callback);
    return button;
  };

  function showList(selected = list.value) {
    const codes = [...registry.keys()];
    list.replaceChildren(new Option("수업 선택", ""), ...codes.map(code =>
      new Option(`${code} · ${sceneFor(registry.get(code).scene)?.title ?? ""}`, code)));
    list.value = codes.includes(selected) ? selected : "";
    list.disabled = codes.length === 0;
  }

  function displayRoom(code, data) {
    roomPanel.hidden = false;
    const title = element("h3", `수업 코드 ${code}`);
    const counts = element("p", `참여 ${data.participants}명 · 제출 ${data.respondents}명`, "session-counts");
    const status = element("p", `${data.status === "open" ? "참여 가능" : "참여 종료"} · 만료 ${date(data.expiresAt)} · 집계 조회 기한 ${date(data.purgeAt)}`);
    const actions = element("div", "", "session-actions");
    if (data.status === "open") {
      const share = new URL(location.href);
      share.search = "";
      share.hash = `join-${code}`;
      const input = element("input");
      input.readOnly = true;
      input.value = share.href;
      input.setAttribute("aria-label", "학생 참여 링크");
      input.addEventListener("focus", () => input.select());
      actions.append(input, controls("학생 링크 복사", async () => {
        try {
          await navigator.clipboard.writeText(share.href);
          teacherStatus.textContent = "학생 참여 링크를 복사했습니다.";
        } catch {
          input.focus();
          teacherStatus.textContent = "선택된 학생 참여 링크를 복사하세요.";
        }
      }));
    }
    actions.append(controls("집계 새로고침", () => void manageRoom(code)));
    if (data.status === "open") actions.append(controls("참여 종료", () => void manageRoom(code, "close")));
    actions.append(controls("수업 기록 삭제", () => {
      if (window.confirm(`${code} 수업의 참여 및 응답 기록을 모두 삭제할까요?`)) void manageRoom(code, "delete");
    }));
    const results = element("div", "", "session-results");
    const selectedScene = sceneFor(data.scene);
    for (const result of data.results) {
      const spot = selectedScene.spots.find(item => item.id === result.id);
      const item = element("details");
      item.append(element("summary", `${spot.title ?? spot.label} · 단서 발견 ${result.found}/${data.respondents} · 판단 응답 ${result.answered}명`));
      const choices = element("ul");
      result.choices.forEach((count, index) => {
        const choice = spot.lesson.choices[index];
        choices.append(element("li", `${choice[0]} — ${count}명`));
      });
      item.append(choices);
      results.append(item);
    }
    roomPanel.replaceChildren(title, counts, status, actions, results);
  }

  async function manageRoom(code, action) {
    if (pendingChanges.has(code)) return;
    const call = ++roomRequest;
    if (!code || !registry.has(code)) {
      roomPanel.hidden = true;
      return;
    }
    if (action) pendingChanges.add(code);
    teacherStatus.textContent = "수업 정보를 불러오고 있습니다.";
    try {
      const method = action === "delete" ? "DELETE" : action === "close" ? "POST" : "GET";
      const data = await request(`/${code}${action === "close" ? "/close" : ""}`, method);
      if (action === "delete") {
        registry.delete(code);
        showList();
      }
      if (call !== roomRequest) return;
      if (action === "delete") {
        roomPanel.hidden = true;
        teacherStatus.textContent = "수업 기록을 삭제했습니다.";
        return;
      }
      displayRoom(code, data);
      teacherStatus.textContent = action === "close" ? "수업 참여를 종료했습니다." : "집계를 갱신했습니다.";
    } catch (error) {
      if (call !== roomRequest) return;
      roomPanel.hidden = true;
      if (error.status === 401) {
        setTeacher(false);
      } else if ([404, 410].includes(error.status)) {
        registry.delete(code);
        showList();
      }
      teacherStatus.textContent = error.message;
    } finally { if (action) pendingChanges.delete(code); }
  }

  list.addEventListener("change", () => {
    roomPanel.hidden = true;
    void manageRoom(list.value);
  });
  function setTeacher(allowed, configured = true) {
    signedIn = allowed;
    teacherControls.hidden = !allowed;
    login.hidden = allowed || !configured;
    if (!allowed) {
      registry.clear();
      roomPanel.hidden = true;
      showList();
    }
  }

  async function loadTeacher() {
    try {
      const response = await fetch("./teacher/status", { cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error("강사 로그인 상태를 확인할 수 없습니다.");
      const { configured, signedIn: allowed } = await response.json();
      setTeacher(allowed, configured);
      if (!allowed) {
        teacherStatus.textContent = configured ? "허용된 Google 계정으로 로그인하세요." : "강사 로그인을 사용할 수 없습니다.";
        return;
      }
      const { rooms } = await request("");
      registry = new Map(rooms.map(room => [room.code, room]));
      showList();
      teacherStatus.textContent = "강사로 로그인했습니다.";
    } catch (error) {
      setTeacher(false, error.status === 401);
      teacherStatus.textContent = error.message;
    }
  }

  hostForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!signedIn) return;
    const button = hostForm.querySelector("button");
    button.disabled = true;
    teacherStatus.textContent = "수업 코드를 발급하고 있습니다.";
    try {
      const room = await request("", "POST", undefined, {
        scene: get("session-host-scene").value,
        minutes: Number(get("session-host-duration").value),
      });
      registry = new Map([[room.code, room], ...registry]);
      showList(room.code);
      await manageRoom(room.code);
    } catch (error) {
      if (error.status === 401) setTeacher(false);
      teacherStatus.textContent = error.message;
    } finally { button.disabled = false; }
  });

  window.addEventListener("pageshow", event => {
    if (event.persisted && location.hash === "#teach") void loadTeacher();
  });

  return {
    renderStudent,
    route(hash) {
      const game = !hash || hash === "#main" || hash.startsWith("#play-");
      setScope(game ? student?.code ?? "" : "");
      renderStudent(getScene());
      if (isSessionJoinRoute(hash) && hash !== shownCode) {
        shownCode = hash;
        codeInput.value = hash === "#join" ? "" : hash.slice(6);
        joinStatus.textContent = "";
      } else if (!isSessionJoinRoute(hash)) shownCode = "";
      if (hash === "#teach") void loadTeacher();
    },
  };
}
