import Database from "better-sqlite3";
import jwt from "jsonwebtoken";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const dbPath = process.env.DATABASE_URL
  ? process.env.DATABASE_URL.replace("file:", "")
  : "./prisma/dev.db";
const db = new Database(dbPath, { readonly: true });

const JWT_SECRET = process.env.JWT_SECRET || "dev_secret_change_me";
const COOKIE_NAME = "token";

export function signToken(payload: object) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "7d" });
}

type JwtPayload = { userId?: number; [key: string]: unknown };

export function verifyToken(token: string) {
  try {
    return jwt.verify(token, JWT_SECRET) as JwtPayload;
  } catch {
    // verify can throw for invalid token
    return null;
  }
}

export async function getCurrentUserServer() {
  let cookie: string | undefined;
  try {
    const c = await cookies();
    // Type-guard: cookies() should provide a get(name) function in Next runtime.
    const cWithGet = c as unknown as { get?: unknown };
    const hasGet = c && typeof cWithGet.get === "function";
    if (hasGet) {
      const getter = cWithGet.get as (name: string) => { value?: string } | undefined;
      cookie = getter(COOKIE_NAME)?.value;
    } else {
      // Unknown cookies shape — treat as unauthenticated
      return null;
    }
    if (!cookie) return null;
  } catch (err) {
    console.error("getCurrentUserServer error:", err);
    return null;
  }
  const payload = verifyToken(cookie);
  if (!payload || !payload.userId) return null;
  const row = db
    .prepare('SELECT id, username, createdAt FROM "User" WHERE id = ?')
    .get(payload.userId);
  return row || null;
}

export async function requireUser() {
  const user = await getCurrentUserServer();
  if (!user) redirect("/login");
  return user;
}
