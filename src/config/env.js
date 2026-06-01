import dotenv from "dotenv";

dotenv.config();

export const env = {
  DISCORD_TOKEN: process.env.DISCORD_TOKEN,
  DISCORD_CLIENT_ID: process.env.DISCORD_CLIENT_ID,
  DISCORD_CLIENT_SECRET: process.env.DISCORD_CLIENT_SECRET,
  DISCORD_REDIRECT_URI: process.env.DISCORD_REDIRECT_URI || "http://localhost:3000/widget/connections",
  DISCORD_API_BASE_URL: process.env.DISCORD_API_BASE_URL || "https://discord.com/api/v10",
  WIDGET_BOT_AVATAR_URL: process.env.WIDGET_BOT_AVATAR_URL || "",
  PORT: process.env.PORT || 3000,
  NODE_ENV: process.env.NODE_ENV || "development",
  JSON_DB_PATH: process.env.JSON_DB_PATH || "./data/widget-store.json",
  WIDGET_CONFIG_PATH: process.env.WIDGET_CONFIG_PATH || "./config.json",
  PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL || "http://localhost:3000",
};
