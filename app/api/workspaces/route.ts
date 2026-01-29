import Database from "better-sqlite3";
import { NextResponse } from "next/server";
import { requireUser } from "../../../lib/auth";

export async function POST(req: Request) {
  const user = await requireUser();
  const body = await req.json();
  const { title, description } = body || {};
  if (!title || title.length > 100)
    return NextResponse.json({ error: "Invalid title" }, { status: 400 });

  const dbPath = process.env.DATABASE_URL
    ? process.env.DATABASE_URL.replace("file:", "")
    : "./prisma/dev.db";
  const db = new Database(dbPath);

  try {
    const stmt = db.prepare(
      'INSERT INTO "Workspace" (title, description, userId) VALUES (?, ?, ?)',
    );
    const info = stmt.run(title, description || null, user.id);
    const created = db
      .prepare('SELECT id, title, description FROM "Workspace" WHERE id = ?')
      .get(info.lastInsertRowid);
    return NextResponse.json({ workspace: created });
  } catch (err: unknown) {
    // Handle unique constraint from SQLite
    const e = err as { code?: string; message?: string };
    if (e?.code === "SQLITE_CONSTRAINT") {
      return NextResponse.json(
        { error: "Workspace title must be unique per user" },
        { status: 400 },
      );
    }
    console.error("POST /api/workspaces error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  } finally {
    db.close();
  }
}
