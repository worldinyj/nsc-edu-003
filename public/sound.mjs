const soundPaths = {
  music: "./assets/sound/study-room-loop.mp3",
  clue: "./assets/sound/clue.mp3",
  complete: "./assets/sound/scene-complete.mp3",
  review: "./assets/sound/example-reveal.mp3",
};

export function connectGameSound({ musicButton, effectsButton, status, isStudentScreen, isMusicScreen, quietActivities }) {
  const players = new Map();
  let musicEnabled = false;
  let effectsEnabled = false;
  let pendingMusic;
  let lastEffect;
  let printing = false;
  let leaving = false;

  function canPlay() {
    return isStudentScreen() && !document.hidden && !leaving && !printing && !document.querySelector("dialog[open]");
  }

  function canPlayMusic() {
    return canPlay() && isMusicScreen() && !quietActivities.some(activity => activity.open);
  }

  function playerFor(name) {
    if (players.has(name)) return players.get(name);
    const player = document.createElement("audio");
    player.preload = "none";
    player.loop = name === "music";
    player.hidden = true;
    player.dataset.gameSound = name;
    player.src = soundPaths[name];
    document.body.append(player);
    players.set(name, player);
    return player;
  }

  function stopEffect() {
    lastEffect?.pause();
  }

  function notice() {
    if ((musicEnabled || effectsEnabled) && !isStudentScreen()) {
      status.textContent = "학생 화면에서 소리가 재생됩니다.";
    } else {
      status.textContent = "";
    }
  }

  function sync() {
    const allowed = canPlay();
    if (!effectsEnabled || !allowed) stopEffect();
    if (!musicEnabled || !canPlayMusic()) {
      pendingMusic = undefined;
      players.get("music")?.pause();
      return;
    }
    const player = playerFor("music");
    if (!player.paused || pendingMusic) return;
    const attempt = player.play();
    pendingMusic = attempt;
    attempt.catch(error => {
      if (pendingMusic !== attempt || error.name === "AbortError" || !musicEnabled || !canPlayMusic()) return;
      musicEnabled = false;
      musicButton.setAttribute("aria-pressed", "false");
      status.textContent = "배경음을 재생할 수 없습니다. 연결 상태를 확인해 주세요.";
    }).finally(() => {
      if (pendingMusic === attempt) pendingMusic = undefined;
    });
  }

  function playEffect(name) {
    if (!effectsEnabled || !canPlay()) return;
    stopEffect();
    const player = playerFor(name);
    lastEffect = player;
    player.currentTime = 0;
    player.play().catch(error => {
      if (error.name !== "AbortError" && lastEffect === player && effectsEnabled && canPlay()) {
        status.textContent = "효과음을 재생할 수 없습니다. 연결 상태를 확인해 주세요.";
      }
    });
  }

  musicButton.addEventListener("click", () => {
    musicEnabled = !musicEnabled;
    musicButton.setAttribute("aria-pressed", String(musicEnabled));
    notice();
    sync();
  });
  effectsButton.addEventListener("click", () => {
    effectsEnabled = !effectsEnabled;
    effectsButton.setAttribute("aria-pressed", String(effectsEnabled));
    notice();
    sync();
  });
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", () => { leaving = true; sync(); });
  window.addEventListener("pageshow", () => { leaving = false; sync(); });
  window.addEventListener("beforeprint", () => { printing = true; sync(); });
  window.addEventListener("afterprint", () => { printing = false; sync(); });
  const openChange = new MutationObserver(sync);
  for (const element of [...document.querySelectorAll("dialog"), ...quietActivities]) {
    openChange.observe(element, { attributeFilter: ["open"] });
  }

  return { playEffect, syncRoute: () => { notice(); sync(); } };
}
