import Database from "better-sqlite3";
import { NextResponse } from "next/server";
import { requireUser } from "../../../../lib/auth";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const user = await requireUser();
  const { id } = await params;
  const wid = parseInt(id, 10);

  const body = await req.json();
  const { title, description } = body || {};

  if (!title || title.length > 100) {
    return NextResponse.json({ error: "Invalid title" }, { status: 400 });
  }

  const dbPath = process.env.DATABASE_URL
    ? process.env.DATABASE_URL.replace("file:", "")
    : "./prisma/dev.db";
  const db = new Database(dbPath);

  try {
    // Check ownership
    const ws = db.prepare('SELECT userId FROM "Workspace" WHERE id = ?').get(wid) as
      | { userId: number }
      | undefined;
    if (!ws || ws.userId !== user.id) {
      return NextResponse.json({ error: "Not found or access denied" }, { status: 404 });
    }

    // Update
    db.prepare('UPDATE "Workspace" SET title = ?, description = ? WHERE id = ?').run(
      title,
      description || null,
      wid,
    );

    const updated = db
      .prepare('SELECT id, title, description FROM "Workspace" WHERE id = ?')
      .get(wid);
    return NextResponse.json({ workspace: updated });
  } catch (err: unknown) {
    const e = err as { code?: string };
    if (e?.code === "SQLITE_CONSTRAINT") {
      return NextResponse.json(
        { error: "Workspace title must be unique per user" },
        { status: 400 },
      );
    }
    console.error("PATCH /api/workspaces/[id] error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  } finally {
    db.close();
  }
}
