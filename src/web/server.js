import { createServer } from "http";
import { env } from "../config/env.js";
import {
  exchangeCodeForToken,
} from "../services/DiscordProfileWidgetService.js";
import {
  updateUserAccount,
} from "../storage/JsonStorage.js";

const PORT = env.PORT || 3000;

export async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host}`);
      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            status: "ok",
            service: "Custom Profile Widget",
            timestamp: new Date().toISOString(),
          })
        );
        return;
      }
      if (req.method === "GET" && url.pathname === "/widget/connections") {
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");

        if (!state) {
          res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
          res.end(
            "Link Failed\nMissing State Parameter\n\nCould not determine your Discord account context."
          );
          return;
        }

        if (!code) {
          res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
          res.end(
            "Link Failed\nAuthorization Code Missing\n\nNo OAuth code was returned by Discord."
          );
          return;
        }

        const userId = String(state);

        try {
          const tokenInfo = await exchangeCodeForToken(code);
          const externalAccountId = `EXT-${userId.slice(-8)}`;
          const success = await updateUserAccount(userId, {
            discordOAuth: tokenInfo,
            externalAccountId,
          });

          if (!success) {
            throw new Error("Failed to save credentials to storage.");
          }

          res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
          res.end(
            "✅ Successfully Authenticated\n\nYour account has been linked!\n\nYou can safely close this window and run /widget refresh in Discord to update your profile card."
          );
        } catch (error) {
          console.error("[OAuth] Authentication error:", error);
          res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
          res.end(
            `Link Failed\nAuthentication Failed\n\n${error?.message || String(error)}`
          );
        }
        return;
      }

      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not Found");
    } catch (err) {
      console.error("[HTTP] Server error:", err);
      res.writeHead(500, { "Content-Type": "text/plain" });
      res.end("Internal Server Error");
    }
  });

  server.listen(PORT, () => {
    console.log(`[Server] HTTP server started on http://localhost:${PORT}`);
  });
}
