// CULTURE SPOT SP · one start command for the AI Studio → Cloud Run publishing flow.
// Without SPOT_APPROVED=1 it only serves the static preview (no sessions, no data collection).
// With SPOT_APPROVED=1 it starts the approved classroom server: Google sign-in for the instructor,
// anonymous trainee sessions in server memory (single instance), join QR on teach and projector screens.
import { fileURLToPath } from "node:url";

const port = Number(process.env.PORT ?? 3000);
if (process.env.SPOT_APPROVED === "1") {
  const { installFatalHandlers, installGracefulShutdown, startApproved } = await import("./spot-server.mjs");
  installFatalHandlers();
  const server = await startApproved().catch(error => { console.error(`운영 모드를 시작하지 않았어요: ${error.message}`); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`CULTURE SPOT SP 수업 서버(운영 모드) 포트 ${port}`));
  // Cloud Run sends SIGTERM before it stops an instance: finish what is in flight (up to 8 s), flush the optional store, exit 0.
  installGracefulShutdown(server);
} else {
  // The static preview server installs its own shutdown and fatal handlers.
  process.argv[2] = fileURLToPath(new URL("../preview/", import.meta.url));
  await import("./spot-preview-server.mjs");
}
