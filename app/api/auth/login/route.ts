import bcrypt from "bcryptjs";
import Database from "better-sqlite3";
import jwt from "jsonwebtoken";
import { NextResponse } from "next/server";

const dbPath = process.env.DATABASE_URL
  ? process.env.DATABASE_URL.replace("file:", "")
  : "./prisma/dev.db";
const db = new Database(dbPath);
const JWT_SECRET = process.env.JWT_SECRET || "dev_secret_change_me";

export async function POST(req: Request) {
  const body = await req.json();
  const { username, password } = body || {};
  if (!username || !password) return NextResponse.json({ error: "Missing" }, { status: 400 });

  const row = db.prepare('SELECT id, passwordHash FROM "User" WHERE username = ?').get(username);
  if (!row) return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });

  const ok = bcrypt.compareSync(password, row.passwordHash);
  if (!ok) return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });

  const token = jwt.sign({ userId: row.id }, JWT_SECRET, { expiresIn: "7d" });

  const res = NextResponse.json({ ok: true });
  res.cookies.set({ name: "token", value: token, httpOnly: true, path: "/", sameSite: "strict" });
  return res;
}
