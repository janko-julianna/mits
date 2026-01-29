/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const path = require("path");
const { MongoClient, ObjectId } = require("mongodb");

const csvPath = path.join(__dirname, "..", "assets", "handout", "service_usages.csv");

function parseCsvLine(line) {
  if (!line) return null;
  const trimmed = line.trim();
  if (!trimmed) return null;
  if (trimmed[0] !== '"') return trimmed.split(",");
  return trimmed.substring(1, trimmed.length - 1).split('\",\"');
}

function normalizeHeader(h) {
  const s = (h || "").toLowerCase();
  if (s.includes("username")) return "username";
  if (s.includes("workspace")) return "workspace_title";
  if (s.includes("api_token")) return "api_token_name";
  if (s.includes("duration")) return "usage_duration_in_ms";
  if (s.includes("started")) return "usage_started_at";
  if (s.includes("service_cost")) return "service_cost_per_ms";
  if (s.includes("service")) return "service_name";
  return h;
}

function toTyped(headers, cols) {
  const obj = {};
  for (let i = 0; i < headers.length; i++) {
    const key = headers[i];
    let val = cols[i] === undefined ? null : cols[i];
    if (val === "") val = null;
    if (key === "usage_duration_in_ms") obj[key] = val ? parseInt(val, 10) : 0;
    else if (key === "service_cost_per_ms") obj[key] = val ? parseFloat(val) : 0;
    else if (key === "usage_started_at") {
      if (val) {
        const iso = new Date(val.replace(" ", "T"));
        if (!isNaN(iso.getTime())) obj[key] = iso.toISOString();
        else obj[key] = val;
      } else obj[key] = null;
    } else obj[key] = val;
  }
  return obj;
}

async function main() {
  const uri = process.env.MONGO_URI || "mongodb://localhost:27017";
  const dbName = process.env.MONGO_DB || "mydb";
  const drop = process.env.DROP === "true";

  const raw = fs.readFileSync(csvPath, "utf8");
  const lines = raw.split(/\r?\n/).filter(Boolean);
  if (lines.length <= 1) {
    console.error("No CSV data found");
    process.exit(1);
  }

  const headerCols = parseCsvLine(lines[0]);
  const headers = headerCols.map(normalizeHeader);

  const usersMap = new Map();
  const servicesMap = new Map();
  const workspacesMap = new Map();
  const tokensMap = new Map();
  const usages = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (!cols || cols.length === 0) continue;
    const row = toTyped(headers, cols);

    const username = row.username || "unknown";
    if (!usersMap.has(username))
      usersMap.set(username, { _id: new ObjectId(), name: username, password_hash: null });
    const user = usersMap.get(username);

    const sname = row.service_name || "unknown";
    if (!servicesMap.has(sname))
      servicesMap.set(sname, {
        _id: new ObjectId(),
        name: sname,
        cost_per_ms: row.service_cost_per_ms || 0,
      });
    const service = servicesMap.get(sname);

    const wtitle = row.workspace_title || "default";
    const wkey = `${user._id.toHexString()}|${wtitle}`;
    if (!workspacesMap.has(wkey))
      workspacesMap.set(wkey, {
        _id: new ObjectId(),
        title: wtitle,
        description: "",
        limit: null,
        user_id: user._id,
      });
    const workspace = workspacesMap.get(wkey);

    const tname = row.api_token_name || "token";
    const tkey = `${workspace._id.toHexString()}|${tname}`;
    if (!tokensMap.has(tkey))
      tokensMap.set(tkey, {
        _id: new ObjectId(),
        name: tname,
        token: null,
        workspace_id: workspace._id,
        creation_date: new Date(),
        revocation_date: null,
      });
    const token = tokensMap.get(tkey);

    usages.push({
      _id: new ObjectId(),
      api_token_id: token._id,
      usage_duration_ms: row.usage_duration_in_ms || 0,
      usage_started: row.usage_started_at ? new Date(row.usage_started_at) : null,
      service_id: service._id,
    });
  }

  const client = new MongoClient(uri, { useNewUrlParser: true, useUnifiedTopology: true });
  await client.connect();
  const db = client.db(dbName);

  try {
    if (drop) {
      console.log("Dropping existing collections (if present)...");
      const names = ["users", "services", "workspaces", "api_tokens", "service_usages"];
      for (const n of names) {
        try {
          await db.collection(n).drop();
        } catch {
          /* ignore */
        }
      }
    }

    console.log("Inserting users:", usersMap.size);
    if (usersMap.size) await db.collection("users").insertMany(Array.from(usersMap.values()));
    console.log("Inserting services:", servicesMap.size);
    if (servicesMap.size)
      await db.collection("services").insertMany(Array.from(servicesMap.values()));
    console.log("Inserting workspaces:", workspacesMap.size);
    if (workspacesMap.size)
      await db.collection("workspaces").insertMany(Array.from(workspacesMap.values()));
    console.log("Inserting api_tokens:", tokensMap.size);
    if (tokensMap.size)
      await db.collection("api_tokens").insertMany(Array.from(tokensMap.values()));
    console.log("Inserting service_usages:", usages.length);
    if (usages.length) await db.collection("service_usages").insertMany(usages);

    console.log("Import complete.");
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error("Import failed:", err);
  process.exit(1);
});
