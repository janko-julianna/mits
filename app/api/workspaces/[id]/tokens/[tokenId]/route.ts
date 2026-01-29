import Database from "better-sqlite3";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string; tokenId: string }> },
) {
  const user = await requireUser();
  const { id, tokenId: tokenIdStr } = await params;
  const workspaceId = parseInt(id, 10);
  const tokenId = parseInt(tokenIdStr, 10);
  if (!workspaceId || !tokenId) return NextResponse.json({ error: "Invalid" }, { status: 400 });

  const dbPath = process.env.DATABASE_URL
    ? process.env.DATABASE_URL.replace("file:", "")
    : "./prisma/dev.db";
  const db = new Database(dbPath);

  try {
    const ws = db.prepare('SELECT id, userId FROM "Workspace" WHERE id = ?').get(workspaceId);
    if (!ws || ws.userId !== user.id)
      return NextResponse.json({ error: "Not found" }, { status: 404 });

    const token = db
      .prepare('SELECT id, revokedAt FROM "ApiToken" WHERE id = ? AND workspaceId = ?')
      .get(tokenId, workspaceId);
    if (!token) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (token.revokedAt) return NextResponse.json({ ok: true });

    db.prepare('UPDATE "ApiToken" SET revokedAt = ? WHERE id = ?').run(
      new Date().toISOString(),
      tokenId,
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/workspaces/[id]/tokens/[tokenId] error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  } finally {
    db.close();
  }
}
