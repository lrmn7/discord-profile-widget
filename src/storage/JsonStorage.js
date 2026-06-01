import fs from "fs";
import path from "path";
import { env } from "../config/env.js";

const DB_PATH = path.resolve(process.cwd(), env.JSON_DB_PATH);

function ensureDirectory() {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readDb() {
  if (!fs.existsSync(DB_PATH)) {
    return { users: {} };
  }

  try {
    const raw = fs.readFileSync(DB_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    if (parsed && !parsed.users && typeof parsed === "object") {
      const migrated = { users: {} };
      for (const key of Object.keys(parsed)) {
        if (parsed[key]?.userId || parsed[key]?.lastRefreshAt) {
          migrated.users[key] = { userId: key, ...parsed[key] };
        }
      }
      return migrated;
    }

    return parsed;
  } catch (error) {
    console.error("[Store] Error reading database file, resetting:", error);
    return { users: {} };
  }
}

function writeDb(data) {
  try {
    ensureDirectory();
    const tmp = DB_PATH + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf-8");
    fs.renameSync(tmp, DB_PATH);
  } catch (error) {
    console.error("[Store] Error writing database file:", error);
  }
}

export async function initJsonStore() {
  ensureDirectory();
  if (!fs.existsSync(DB_PATH)) {
    writeDb({ users: {} });
  }
  console.log(`[Storage] JSON store initialized at ${DB_PATH}`);
}

export async function getUserAccount(userId) {
  const db = readDb();
  return db.users[userId] || null;
}

export async function updateUserAccount(userId, updateData) {
  try {
    const db = readDb();
    const existing = db.users[userId];
    const now = new Date().toISOString();

    if (existing) {
      db.users[userId] = {
        ...existing,
        ...updateData,
        updatedAt: now,
      };
    } else {
      db.users[userId] = {
        userId,
        ...updateData,
        createdAt: now,
        updatedAt: now,
      };
    }

    writeDb(db);
    return true;
  } catch (error) {
    console.error(`[Store] Error updating account for user ${userId}:`, error);
    return false;
  }
}

export async function deleteUserAccount(userId) {
  try {
    const db = readDb();
    if (!db.users[userId]) return false;
    delete db.users[userId];
    writeDb(db);
    return true;
  } catch (error) {
    console.error(`[Store] Error deleting account for user ${userId}:`, error);
    return false;
  }
}

export async function getAllAccounts() {
  const db = readDb();
  return Object.values(db.users).filter(
    (account) => account.discordOAuth != null
  );
}
