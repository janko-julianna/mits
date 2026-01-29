import Database from "better-sqlite3";
import { requireUser } from "../../lib/auth";

type Workspace = { id: number; title: string; description: string | null };

export default async function WorkspacesPage() {
  const user = await requireUser();
  const dbPath = process.env.DATABASE_URL
    ? process.env.DATABASE_URL.replace("file:", "")
    : "./prisma/dev.db";
  const db = new Database(dbPath, { readonly: true });
  const rows = db
    .prepare("SELECT id, title, description FROM Workspace WHERE userId = ?")
    .all(user.id) as Workspace[];

  return (
    <div className="p-6">
      <h1 className="mb-4 text-2xl">Workspaces for {user.username}</h1>
      <ul>
        {rows.map((w) => (
          <li key={w.id} className="mb-3 rounded border bg-white p-3">
            <div className="text-lg font-semibold">{w.title}</div>
            <div className="text-sm text-gray-600">{w.description}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
