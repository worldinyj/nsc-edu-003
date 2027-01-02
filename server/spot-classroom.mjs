// CULTURE SPOT SP · one start command for the AI Studio → Cloud Run publishing flow.
// Without SPOT_APPROVED=1 it only serves the static preview (no sessions, no data collection).
// With SPOT_APPROVED=1 it starts the approved classroom server: Google sign-in for the instructor,
// anonymous trainee sessions in server memory (single instance), join QR on teach and projector screens.
import { fileURLToPath } from "node:url";

const port = Number(process.env.PORT ?? 3000);
if (process.env.SPOT_APPROVED === "1") {
  const { startApproved } = await import("./spot-server.mjs");
  const server = await startApproved().catch(error => { console.error(`운영 모드를 시작하지 않았어요: ${error.message}`); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`CULTURE SPOT SP 수업 서버(운영 모드) 포트 ${port}`));
  const stop = () => { server.close(() => process.exit(0)); server.closeAllConnections(); };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
} else {
  process.argv[2] = fileURLToPath(new URL("../preview/", import.meta.url));
  await import("./spot-preview-server.mjs");
}
