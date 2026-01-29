/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const csvPath = path.join(__dirname, "..", "assets", "handout", "service_usages.csv");
const outDir = path.join(__dirname, "..", "assets", "handout");

function parseCsvLine(line) {
  if (!line) return null;
  const trimmed = line.trim();
  if (!trimmed) return null;
  if (trimmed[0] !== '"') return trimmed.split(",");
  return trimmed.substring(1, trimmed.length - 1).split('","');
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

function newObjectId() {
  // 12 bytes hex
  return crypto.randomBytes(12).toString("hex");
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

try {
  const raw = fs.readFileSync(csvPath, "utf8");
  const lines = raw.split(/\r?\n/).filter(Boolean);
  if (lines.length <= 1) {
    console.error("No CSV data found");
    process.exit(1);
  }

  const headerCols = parseCsvLine(lines[0]);
  const headers = headerCols.map(normalizeHeader);

  const usersMap = new Map(); // username -> {_id, name, password_hash}
  const servicesMap = new Map(); // service_name -> {_id, name, cost_per_ms}
  const workspacesMap = new Map(); // userId|title -> {_id, title, description, limit, user_id}
  const tokensMap = new Map(); // workspaceId|tokenName -> {_id, name, token, workspace_id, creation_date, revocation_date}

  const usages = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (!cols || cols.length === 0) continue;
    const row = toTyped(headers, cols);

    // users
    const username = row.username || "unknown";
    let user = usersMap.get(username);
    if (!user) {
      user = { _id: newObjectId(), name: username, password_hash: null };
      usersMap.set(username, user);
    }

    // service
    const sname = row.service_name || "unknown";
    let service = servicesMap.get(sname);
    if (!service) {
      service = { _id: newObjectId(), name: sname, cost_per_ms: row.service_cost_per_ms || 0 };
      servicesMap.set(sname, service);
    }

    // workspace
    const wtitle = row.workspace_title || "default";
    const wkey = `${user._id}|${wtitle}`;
    let workspace = workspacesMap.get(wkey);
    if (!workspace) {
      workspace = {
        _id: newObjectId(),
        title: wtitle,
        description: "",
        limit: null,
        user_id: user._id,
      };
      workspacesMap.set(wkey, workspace);
    }

    // api token
    const tname = row.api_token_name || "token";
    const tkey = `${workspace._id}|${tname}`;
    let token = tokensMap.get(tkey);
    if (!token) {
      token = {
        _id: newObjectId(),
        name: tname,
        token: crypto.randomBytes(16).toString("hex"),
        workspace_id: workspace._id,
        creation_date: new Date().toISOString(),
        revocation_date: null,
      };
      tokensMap.set(tkey, token);
    }

    // usage
    const usage = {
      _id: newObjectId(),
      api_token_id: token._id,
      usage_duration_ms: row.usage_duration_in_ms || 0,
      usage_started: row.usage_started_at || null,
      service_id: service._id,
    };
    usages.push(usage);
  }

  // write NDJSON files
  const usersPath = path.join(outDir, "users.ndjson");
  const servicesPath = path.join(outDir, "services.ndjson");
  const workspacesPath = path.join(outDir, "workspaces.ndjson");
  const tokensPath = path.join(outDir, "api_tokens.ndjson");
  const usagesPath = path.join(outDir, "service_usages.ndjson");

  fs.writeFileSync(usersPath, Array.from(usersMap.values()).map(JSON.stringify).join("\n"));
  fs.writeFileSync(servicesPath, Array.from(servicesMap.values()).map(JSON.stringify).join("\n"));
  fs.writeFileSync(
    workspacesPath,
    Array.from(workspacesMap.values()).map(JSON.stringify).join("\n"),
  );
  fs.writeFileSync(tokensPath, Array.from(tokensMap.values()).map(JSON.stringify).join("\n"));
  fs.writeFileSync(usagesPath, usages.map(JSON.stringify).join("\n"));

  console.log("Wrote:");
  console.log(" -", usersPath, usersMap.size);
  console.log(" -", servicesPath, servicesMap.size);
  console.log(" -", workspacesPath, workspacesMap.size);
  console.log(" -", tokensPath, tokensMap.size);
  console.log(" -", usagesPath, usages.length);
} catch (err) {
  console.error("Error:", err);
  process.exit(1);
}
