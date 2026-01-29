/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");

const dbPath = path.join(__dirname, "..", "prisma", "dev.db");
const csvPath = path.join(__dirname, "..", "assets", "handout", "service_usages.csv");

function parseCsvLine(line) {
  if (!line) return null;
  const trimmed = line.trim();
  if (!trimmed) return null;
  return trimmed.substring(1, trimmed.length - 1).split('","');
}

function ensureTables(db) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS "User" (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      passwordHash TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS Workspace (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      userId INTEGER NOT NULL,
      UNIQUE(userId, title),
      FOREIGN KEY(userId) REFERENCES "User"(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS ApiToken (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      tokenHash TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      revokedAt TEXT,
      workspaceId INTEGER NOT NULL,
      FOREIGN KEY(workspaceId) REFERENCES Workspace(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS Service (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      costPerMs REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS Usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      apiTokenId INTEGER NOT NULL,
      serviceId INTEGER NOT NULL,
      workspaceId INTEGER NOT NULL,
      durationMs INTEGER NOT NULL,
      startedAt TEXT NOT NULL,
      FOREIGN KEY(apiTokenId) REFERENCES ApiToken(id) ON DELETE CASCADE,
      FOREIGN KEY(serviceId) REFERENCES Service(id) ON DELETE CASCADE,
      FOREIGN KEY(workspaceId) REFERENCES Workspace(id) ON DELETE CASCADE
    );
  `);
}

function upsertUser(db, username, password) {
  const row = db.prepare('SELECT id FROM "User" WHERE username = ?').get(username);
  if (row) return row.id;
  const hash = bcrypt.hashSync(password, 10);
  const createdAt = new Date().toISOString();
  const info = db
    .prepare('INSERT INTO "User" (username, passwordHash, createdAt) VALUES (?, ?, ?)')
    .run(username, hash, createdAt);
  return info.lastInsertRowid;
}

function getOrCreateWorkspace(db, userId, title) {
  let row = db
    .prepare("SELECT id FROM Workspace WHERE userId = ? AND title = ?")
    .get(userId, title);
  if (row) return row.id;
  const info = db
    .prepare("INSERT INTO Workspace (title, description, userId) VALUES (?, ?, ?)")
    .run(title, "", userId);
  return info.lastInsertRowid;
}

function getOrCreateApiToken(db, workspaceId, name) {
  let row = db
    .prepare("SELECT id FROM ApiToken WHERE workspaceId = ? AND name = ?")
    .get(workspaceId, name);
  if (row) return row.id;
  const rawToken = require("crypto").randomBytes(32).toString("hex");
  const tokenHash = bcrypt.hashSync(rawToken, 10);
  const createdAt = new Date().toISOString();
  const info = db
    .prepare("INSERT INTO ApiToken (name, tokenHash, createdAt, workspaceId) VALUES (?, ?, ?, ?)")
    .run(name, tokenHash, createdAt, workspaceId);
  // Note: rawToken is not printed to mimic single-time reveal behavior
  return info.lastInsertRowid;
}

function getOrCreateService(db, name, costPerMs) {
  let row = db.prepare("SELECT id FROM Service WHERE name = ?").get(name);
  if (row) return row.id;
  const info = db
    .prepare("INSERT INTO Service (name, costPerMs) VALUES (?, ?)")
    .run(name, parseFloat(costPerMs));
  return info.lastInsertRowid;
}

function insertUsage(db, apiTokenId, serviceId, workspaceId, durationMs, startedAt) {
  db.prepare(
    "INSERT INTO Usage (apiTokenId, serviceId, workspaceId, durationMs, startedAt) VALUES (?, ?, ?, ?, ?)",
  ).run(apiTokenId, serviceId, workspaceId, durationMs, startedAt);
}

function seed() {
  if (!fs.existsSync(csvPath)) {
    console.error("CSV not found at", csvPath);
    process.exit(1);
  }

  const db = new Database(dbPath);
  ensureTables(db);

  // create demo users
  upsertUser(db, "demo1", "skills2023d1");
  upsertUser(db, "demo2", "skills2023d2");

  const raw = fs.readFileSync(csvPath, "utf8");
  const lines = raw.split(/\r?\n/).filter(Boolean);
  const rows = lines.slice(1);

  for (const line of rows) {
    const cols = parseCsvLine(line);
    if (!cols || cols.length < 7) continue;
    const [
      username,
      workspace_title,
      api_token_name,
      usage_duration_in_ms,
      usage_started_at,
      service_name,
      service_cost_per_ms,
    ] = cols;

    const userRow = db.prepare('SELECT id FROM "User" WHERE username = ?').get(username);
    if (!userRow) {
      console.warn("Skipping row for unknown user", username);
      continue;
    }
    const userId = userRow.id;
    const workspaceId = getOrCreateWorkspace(db, userId, workspace_title);
    const apiTokenId = getOrCreateApiToken(db, workspaceId, api_token_name);
    const serviceId = getOrCreateService(db, service_name, service_cost_per_ms);

    const startedAtIso = new Date(usage_started_at.replace(" ", "T")).toISOString();
    insertUsage(
      db,
      apiTokenId,
      serviceId,
      workspaceId,
      parseInt(usage_duration_in_ms, 10) || 0,
      startedAtIso,
    );
  }

  db.close();
  console.log("SQLite seed complete at", dbPath);
}

seed();
