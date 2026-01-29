import bcrypt from "bcryptjs";
import Database from "better-sqlite3";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const workspaceId = parseInt(id, 10);
  if (!workspaceId) return NextResponse.json({ error: "Invalid workspace" }, { status: 400 });

  const body = await req.json();
  const { name } = body || {};
  if (!name || name.length > 100)
    return NextResponse.json({ error: "Invalid token name" }, { status: 400 });

  const dbPath = process.env.DATABASE_URL
    ? process.env.DATABASE_URL.replace("file:", "")
    : "./prisma/dev.db";
  const db = new Database(dbPath);

  try {
    const ws = db.prepare('SELECT id, userId FROM "Workspace" WHERE id = ?').get(workspaceId);
    if (!ws || ws.userId !== user.id)
      return NextResponse.json({ error: "Not found" }, { status: 404 });

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = bcrypt.hashSync(rawToken, 10);
    const info = db
      .prepare('INSERT INTO "ApiToken" (name, tokenHash, workspaceId) VALUES (?, ?, ?)')
      .run(name, tokenHash, workspaceId);
    const created = db
      .prepare('SELECT id, name, createdAt, revokedAt FROM "ApiToken" WHERE id = ?')
      .get(info.lastInsertRowid);

    return NextResponse.json({ token: rawToken, apiToken: created });
  } catch (err) {
    console.error("POST /api/workspaces/[id]/tokens error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  } finally {
    db.close();
  }
}
