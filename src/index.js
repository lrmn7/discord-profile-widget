import { initJsonStore } from "./storage/JsonStorage.js";
import { startServer } from "./web/server.js";
import { startBot } from "./discord/client.js";

async function main() {
  console.log("─────────────────────────────────────────");
  console.log("  Listune Profile Widget - Custom");
  console.log("─────────────────────────────────────────");

  try {
    await initJsonStore();
  } catch (err) {
    console.error("[Init] Failed to initialize storage:", err);
    console.warn("[Init] Continuing anyway — some features may not work.");
  }

  try {
    const { ensureWidgetConfigExists } = await import("./services/DiscordProfileWidgetService.js");
    await ensureWidgetConfigExists();
  } catch (err) {
    console.error("[Init] Failed to ensure widget configuration:", err);
  }

  try {
    await startServer();
  } catch (err) {
    console.error("[Init] Failed to start HTTP server:", err);
  }

  try {
    await startBot();
  } catch (err) {
    console.error("[Init] Failed to start Discord bot:", err);
  }

  console.log("─────────────────────────────────────────");
  console.log("  All services started.");
  console.log("─────────────────────────────────────────");
}

main().catch((err) => {
  console.error("[Fatal] Unrecoverable startup error:", err);
  process.exit(1);
});
