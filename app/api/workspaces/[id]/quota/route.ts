import Database from "better-sqlite3";
import { NextResponse } from "next/server";
import { requireUser } from "../../../../../lib/auth";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const workspaceId = parseInt(id, 10);
  if (!workspaceId) return NextResponse.json({ error: "Invalid workspace" }, { status: 400 });

  const dbPath = process.env.DATABASE_URL
    ? process.env.DATABASE_URL.replace("file:", "")
    : "./prisma/dev.db";
  const db = new Database(dbPath, { readonly: true });
  try {
    const ws = db.prepare('SELECT id, userId FROM "Workspace" WHERE id = ?').get(workspaceId);
    if (!ws || ws.userId !== user.id)
      return NextResponse.json({ error: "Not found" }, { status: 404 });

    const row = db
      .prepare('SELECT id, limitDollars FROM "BillingQuota" WHERE workspaceId = ?')
      .get(workspaceId);
    return NextResponse.json({ quota: row || null });
  } catch (err) {
    console.error("GET /api/workspaces/[id]/quota error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  } finally {
    db.close();
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const workspaceId = parseInt(id, 10);
  const body = await req.json();
  const { limitDollars } = body || {};
  if (!workspaceId || typeof limitDollars !== "number" || limitDollars < 0)
    return NextResponse.json({ error: "Invalid" }, { status: 400 });

  const dbPath = process.env.DATABASE_URL
    ? process.env.DATABASE_URL.replace("file:", "")
    : "./prisma/dev.db";
  const db = new Database(dbPath);
  try {
    const ws = db.prepare('SELECT id, userId FROM "Workspace" WHERE id = ?').get(workspaceId);
    if (!ws || ws.userId !== user.id)
      return NextResponse.json({ error: "Not found" }, { status: 404 });

    // upsert
    const exists = db
      .prepare('SELECT id FROM "BillingQuota" WHERE workspaceId = ?')
      .get(workspaceId);
    if (exists) {
      db.prepare('UPDATE "BillingQuota" SET limitDollars = ? WHERE workspaceId = ?').run(
        limitDollars,
        workspaceId,
      );
    } else {
      db.prepare('INSERT INTO "BillingQuota" (workspaceId, limitDollars) VALUES (?, ?)').run(
        workspaceId,
        limitDollars,
      );
    }
    const row = db
      .prepare('SELECT id, limitDollars FROM "BillingQuota" WHERE workspaceId = ?')
      .get(workspaceId);
    return NextResponse.json({ quota: row });
  } catch (err) {
    console.error("POST /api/workspaces/[id]/quota error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  } finally {
    db.close();
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const workspaceId = parseInt(id, 10);
  if (!workspaceId) return NextResponse.json({ error: "Invalid" }, { status: 400 });

  const dbPath = process.env.DATABASE_URL
    ? process.env.DATABASE_URL.replace("file:", "")
    : "./prisma/dev.db";
  const db = new Database(dbPath);
  try {
    const ws = db.prepare('SELECT id, userId FROM "Workspace" WHERE id = ?').get(workspaceId);
    if (!ws || ws.userId !== user.id)
      return NextResponse.json({ error: "Not found" }, { status: 404 });

    db.prepare('DELETE FROM "BillingQuota" WHERE workspaceId = ?').run(workspaceId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/workspaces/[id]/quota error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  } finally {
    db.close();
  }
}
