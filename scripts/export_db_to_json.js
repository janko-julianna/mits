/* eslint-disable @typescript-eslint/no-require-imports */
const path = require("path");
const fs = require("fs");
const Database = require("better-sqlite3");

const dbPath = path.join(__dirname, "..", "prisma", "dev.db");
const outDir = path.join(__dirname, "..", "assets", "handout");

function writeJson(name, data) {
  const outPath = path.join(outDir, name);
  fs.writeFileSync(outPath, JSON.stringify(data, null, 2), "utf8");
  console.log("Wrote", outPath, "rows:", data.length);
}

function main() {
  if (!fs.existsSync(dbPath)) {
    console.error("DB not found at", dbPath);
    process.exit(1);
  }

  const db = new Database(dbPath, { readonly: true });

  const users = db.prepare('SELECT id, username, passwordHash, createdAt FROM "User"').all();
  const workspaces = db.prepare("SELECT id, title, description, userId FROM Workspace").all();
  const apiTokens = db
    .prepare("SELECT id, name, tokenHash, createdAt, revokedAt, workspaceId FROM ApiToken")
    .all();
  const services = db.prepare("SELECT id, name, costPerMs FROM Service").all();
  const usages = db
    .prepare("SELECT id, apiTokenId, serviceId, workspaceId, durationMs, startedAt FROM Usage")
    .all();

  writeJson("export_users.json", users);
  writeJson("export_workspaces.json", workspaces);
  writeJson("export_apiTokens.json", apiTokens);
  writeJson("export_services.json", services);
  writeJson("export_usages.json", usages);

  db.close();
}

main();
