/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const path = require("path");

const csvPath = path.join(__dirname, "..", "assets", "handout", "service_usages.csv");
const outPath = path.join(__dirname, "..", "assets", "handout", "service_usages.ndjson");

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

function toTypedObject(headers, cols) {
  const obj = {};
  for (let i = 0; i < headers.length; i++) {
    const key = headers[i];
    let val = cols[i] === undefined ? null : cols[i];
    if (val === "") val = null;
    if (key === "usage_duration_in_ms") obj[key] = val ? parseInt(val, 10) : 0;
    else if (key === "service_cost_per_ms") obj[key] = val ? parseFloat(val) : 0;
    else if (key === "usage_started_at") {
      if (val) {
        // try to convert to ISO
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
    console.error("No CSV data found at", csvPath);
    process.exit(1);
  }

  const headerCols = parseCsvLine(lines[0]);
  const headers = headerCols.map(normalizeHeader);

  const out = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (!cols || cols.length === 0) continue;
    const obj = toTypedObject(headers, cols);
    out.push(JSON.stringify(obj));
  }

  fs.writeFileSync(outPath, out.join("\n"));
  console.log("Wrote", out.length, "documents to", outPath);
} catch (err) {
  console.error("Error converting CSV to NDJSON:", err);
  process.exit(1);
}
