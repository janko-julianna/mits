import Database from "better-sqlite3";
import Link from "next/link";
import { requireUser } from "../../lib/auth";
import { CreateWorkspaceForm } from "./client-components";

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
    <div className="min-h-screen bg-gray-50 p-6">
      <h1 className="mb-6 text-3xl font-bold text-gray-900">Workspaces for {user.username}</h1>

      <CreateWorkspaceForm />

      <div className="mt-6">
        <h2 className="mb-4 text-xl font-semibold text-gray-900">Your Workspaces</h2>
        {rows.length === 0 && (
          <div className="text-gray-700">No workspaces yet. Create one above!</div>
        )}
        <ul>
          {rows.map((w) => (
            <li key={w.id} className="mb-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm hover:shadow-md">
              <Link href={`/workspaces/${w.id}`}>
                <div className="text-lg font-semibold text-blue-700 hover:text-blue-800 hover:underline">
                  {w.title}
                </div>
                <div className="mt-1 text-sm text-gray-700">{w.description || "No description"}</div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
