import fs from "fs/promises";
import { env } from "./env.js";

export async function getWidgetConfig() {
  try {
    const data = await fs.readFile(env.WIDGET_CONFIG_PATH, "utf-8");
    const parsed = JSON.parse(data);
    let profile, rawFields, layout;

    if (parsed.widget) {
      profile = {
        displayName: parsed.widget.displayName || "User",
        username: parsed.widget.username || "",
        userAvatarUrl: parsed.widget.userAvatarUrl || "",
      };
      rawFields = parsed.widget.fields || [];
      layout = parsed.widget.layout || {};
    } else if (parsed.profile) {
      profile = parsed.profile;
      rawFields = parsed.fields || [];
      layout = parsed.layout || {};
    } else {
      throw new Error("Config must have either a 'widget' or 'profile' root object.");
    }

    if (!profile.displayName || typeof profile.displayName !== "string") {
      throw new Error("'displayName' is required and must be a string.");
    }
    const fieldCount = layout.fieldCount === 4 ? 4 : 6;
    const fields = Array.isArray(rawFields) ? rawFields : [];
    const sanitizedFields = [];

    for (let i = 0; i < fieldCount; i++) {
      const field = fields[i] || {};
      sanitizedFields.push({
        label: String(field.label || "").trim().substring(0, 50),
        value: String(field.value || "").trim().substring(0, 50),
        iconUrl: field.iconUrl || null,
      });
    }

    return {
      userAvatarUrl: profile.userAvatarUrl || null,
      displayName: profile.displayName,
      username: profile.username || "",
      miniText: parsed.widget?.miniText || parsed.miniText || "",
      previewText: parsed.widget?.previewText || parsed.previewText || "",
      activityText: parsed.widget?.activityText || parsed.activityText || "",
      fieldCount,
      fields: sanitizedFields,
    };
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(`Config file not found at ${env.WIDGET_CONFIG_PATH}. Please copy config.example.json to config.json.`);
    }
    throw error;
  }
}
