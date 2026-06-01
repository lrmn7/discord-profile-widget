import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { env } from "../config/env.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * @param {string} code The authorization code from Discord
 * @returns {Promise<{accessToken: string, refreshToken: string, expiresAt: number, scope: string}>}
 */
export async function exchangeCodeForToken(code) {
  const params = new URLSearchParams();
  params.set("client_id", env.DISCORD_CLIENT_ID);
  params.set("client_secret", env.DISCORD_CLIENT_SECRET);
  params.set("grant_type", "authorization_code");
  params.set("code", code);
  params.set("redirect_uri", env.DISCORD_REDIRECT_URI);

  const response = await fetch(`${env.DISCORD_API_BASE_URL}/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Discord OAuth token exchange failed (status ${response.status}): ${text}`);
  }

  const data = await response.json();

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000,
    scope: data.scope,
  };
}

/**
 * @param {string} refreshToken The refresh token
 * @returns {Promise<{accessToken: string, refreshToken: string, expiresAt: number, scope: string}>}
 */
export async function refreshOAuthToken(refreshToken) {
  const params = new URLSearchParams();
  params.set("client_id", env.DISCORD_CLIENT_ID);
  params.set("client_secret", env.DISCORD_CLIENT_SECRET);
  params.set("grant_type", "refresh_token");
  params.set("refresh_token", refreshToken);

  const response = await fetch(`${env.DISCORD_API_BASE_URL}/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Discord OAuth token refresh failed (status ${response.status}): ${text}`);
  }

  const data = await response.json();

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000,
    scope: data.scope,
  };
}

/**
 * @param {string} userId The Discord user ID
 * @param {string} externalUserId The external account identifier (e.g. "EXT-12345678")
 * @param {object} payload The widget payload structure
 * @returns {Promise<boolean>} True if successful
 */
export async function patchApplicationIdentityProfile(userId, externalUserId, payload) {
  const url = `${env.DISCORD_API_BASE_URL}/applications/${env.DISCORD_CLIENT_ID}/users/${userId}/identities/${externalUserId}/profile`;

  const headers = {
    "Content-Type": "application/json",
  };

  if (env.DISCORD_TOKEN) {
    headers["Authorization"] = `Bot ${env.DISCORD_TOKEN}`;
  } else {
    throw new Error("Missing Bot Token (DISCORD_TOKEN) in configuration.");
  }

  const response = await fetch(url, {
    method: "PATCH",
    headers,
    body: JSON.stringify(payload),
  });

  if (response.ok) {
    return true;
  }

  const text = await response.text();
  console.error(`Failed to PATCH application profile (status ${response.status}):`, text);
  throw new Error(`Failed to update application profile (status ${response.status}): ${text}`);
}

export async function ensureWidgetConfigExists() {
  const url = `${env.DISCORD_API_BASE_URL}/applications/${env.DISCORD_CLIENT_ID}/widget-configs`;
  const headers = {
    "Authorization": `Bot ${env.DISCORD_TOKEN}`,
    "Content-Type": "application/json",
  };

  try {
    const getRes = await fetch(url, { headers });
    if (getRes.ok) {
      const data = await getRes.json();
      if (Array.isArray(data) && data.length > 0) {
        console.log("[Init] Widget configuration already exists for this application.");
        return;
      }
    }
    console.log("[Init] No widget configuration found. Publishing default layout...");
    
    const surfacesPath = path.join(__dirname, "..", "config", "default-surfaces.json");
    const surfacesData = await fs.readFile(surfacesPath, "utf-8");
    const surfaces = JSON.parse(surfacesData);

    const postRes = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        display_name: "Profile Widget",
        surfaces: surfaces
      }),
    });

    if (postRes.ok) {
      const postData = await postRes.json();
      const configId = postData.config_id;
      const pubRes = await fetch(url + '/' + configId + '/publish', {
        method: 'POST',
        headers
      });
      if (pubRes.ok) {
        console.log("[Init] Successfully published widget configuration to Discord!");
      } else {
        console.error("[Init] Failed to publish draft configuration:", await pubRes.text());
      }
    } else {
      const text = await postRes.text();
      if (text.includes("40119") || text.includes("already exists")) {
        console.log("[Init] Widget configuration already exists for this application.");
      } else {
        console.error("[Init] Failed to create draft widget configuration:", text);
      }
    }
  } catch (err) {
    console.error("[Init] Error ensuring widget configuration:", err);
  }
}
