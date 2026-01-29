/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const { PrismaClient } = require("@prisma/client");
const crypto = require("crypto");

const prisma = new PrismaClient();

function parseCsvLine(line) {
  // lines are like: "val1","val2","val3"
  if (!line) return null;
  // remove starting/ending quote and split on ","
  const trimmed = line.trim();
  if (!trimmed) return null;
  if (trimmed[0] !== '"') return trimmed.split(",");
  return trimmed.substring(1, trimmed.length - 1).split('","');
}

async function main() {
  console.log("Seeding database from CSV...");

  const csvPath = path.join(__dirname, "..", "assets", "handout", "service_usages.csv");
  const raw = fs.readFileSync(csvPath, "utf8");
  const lines = raw.split(/\r?\n/).filter(Boolean);
  if (lines.length <= 1) {
    console.log("No CSV data found");
    return;
  }

  // create demo users
  await prisma.user.upsert({
    where: { username: "demo1" },
    update: {},
    create: {
      username: "demo1",
      passwordHash: bcrypt.hashSync("skills2023d1", 10),
    },
  });

  await prisma.user.upsert({
    where: { username: "demo2" },
    update: {},
    create: {
      username: "demo2",
      passwordHash: bcrypt.hashSync("skills2023d2", 10),
    },
  });

  // header (not used directly) and CSV rows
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

    const user = await prisma.user.findUnique({ where: { username } });
    if (!user) {
      console.warn("Skipping row for unknown user:", username);
      continue;
    }

    // find or create workspace
    let workspace = await prisma.workspace.findFirst({
      where: { userId: user.id, title: workspace_title },
    });
    if (!workspace) {
      workspace = await prisma.workspace.create({
        data: { title: workspace_title, description: "", userId: user.id },
      });
    }

    // find or create api token
    let apiToken = await prisma.apiToken.findFirst({
      where: { workspaceId: workspace.id, name: api_token_name },
    });
    if (!apiToken) {
      // generate a token but only store hash (token is not shown by seed)
      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = bcrypt.hashSync(rawToken, 10);
      apiToken = await prisma.apiToken.create({
        data: { name: api_token_name, tokenHash, workspaceId: workspace.id },
      });
      // NOTE: in a real app we would display rawToken to the creator once.
    }

    // find or create service
    let service = await prisma.service.findUnique({ where: { name: service_name } });
    if (!service) {
      service = await prisma.service.create({
        data: { name: service_name, costPerMs: service_cost_per_ms },
      });
    }

    // create usage
    await prisma.usage.create({
      data: {
        apiTokenId: apiToken.id,
        serviceId: service.id,
        durationMs: parseInt(usage_duration_in_ms, 10) || 0,
        startedAt: new Date(usage_started_at.replace(" ", "T")),
      },
    });
  }

  console.log("Seeding complete. Demo users: demo1 / demo2 (passwords documented in README).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
