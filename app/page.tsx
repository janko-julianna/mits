import Database from "better-sqlite3";
import Link from "next/link";
import { requireUser } from "../lib/auth";

function dbPath() {
  return process.env.DATABASE_URL
    ? process.env.DATABASE_URL.replace("file:", "")
    : "./prisma/dev.db";
}

export default async function HomePage() {
  const user = await requireUser();
  const db = new Database(dbPath(), { readonly: true });

  // Total workspaces
  const workspaceCount = db
    .prepare('SELECT COUNT(*) as count FROM "Workspace" WHERE userId = ?')
    .get(user.id) as { count: number };

  // Total API tokens
  const tokenCount = db
    .prepare(
      'SELECT COUNT(*) as count FROM "ApiToken" WHERE workspaceId IN (SELECT id FROM "Workspace" WHERE userId = ?)',
    )
    .get(user.id) as { count: number };

  // Active (non-revoked) tokens
  const activeTokenCount = db
    .prepare(
      'SELECT COUNT(*) as count FROM "ApiToken" WHERE revokedAt IS NULL AND workspaceId IN (SELECT id FROM "Workspace" WHERE userId = ?)',
    )
    .get(user.id) as { count: number };

  // Current month total cost across all workspaces
  const now = new Date();
  const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const totalCostRow = db
    .prepare(
      `SELECT SUM(u.durationMs * CAST(s.costPerMs AS REAL)) as totalCost 
       FROM "Usage" u 
       JOIN "Service" s ON s.id = u.serviceId 
       JOIN "Workspace" w ON w.id = u.workspaceId 
       WHERE w.userId = ? AND strftime('%Y-%m', u.startedAt) = ?`,
    )
    .get(user.id, ym) as { totalCost: number | null };
  const totalCost = totalCostRow?.totalCost ? Number(totalCostRow.totalCost) : 0;

  // Workspaces with quota exceeded
  const quotaExceededCount = db
    .prepare(
      `SELECT COUNT(*) as count FROM "Workspace" w
       JOIN "BillingQuota" bq ON bq.workspaceId = w.id
       WHERE w.userId = ? AND (
         SELECT SUM(u.durationMs * CAST(s.costPerMs AS REAL))
         FROM "Usage" u
         JOIN "Service" s ON s.id = u.serviceId
         WHERE u.workspaceId = w.id AND strftime('%Y-%m', u.startedAt) = ?
       ) >= bq.limitDollars`,
    )
    .get(user.id, ym) as { count: number };

  // Recent workspaces
  const recentWorkspaces = db
    .prepare(
      'SELECT id, title, description FROM "Workspace" WHERE userId = ? ORDER BY id DESC LIMIT 5',
    )
    .all(user.id) as Array<{ id: number; title: string; description: string | null }>;

  db.close();

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-blue-700 p-6 text-white shadow-md">
        <div className="mx-auto max-w-7xl">
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <p className="mt-1 text-blue-100">Welcome back, {user.username}</p>
        </div>
      </div>

      <div className="mx-auto max-w-7xl p-6">
        {/* Statistics Cards */}
        <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg bg-white p-6 shadow-md">
            <div className="mb-2 text-sm font-medium text-gray-600">Total Workspaces</div>
            <div className="text-3xl font-bold text-gray-900">{workspaceCount.count}</div>
          </div>

          <div className="rounded-lg bg-white p-6 shadow-md">
            <div className="mb-2 text-sm font-medium text-gray-600">Active API Tokens</div>
            <div className="text-3xl font-bold text-green-600">{activeTokenCount.count}</div>
            <div className="mt-1 text-xs text-gray-500">
              {tokenCount.count - activeTokenCount.count} revoked
            </div>
          </div>

          <div className="rounded-lg bg-white p-6 shadow-md">
            <div className="mb-2 text-sm font-medium text-gray-600">This Month's Cost</div>
            <div className="text-3xl font-bold text-gray-900">${totalCost.toFixed(2)}</div>
          </div>

          <div className="rounded-lg bg-white p-6 shadow-md">
            <div className="mb-2 text-sm font-medium text-gray-600">Quota Warnings</div>
            <div
              className={`text-3xl font-bold ${quotaExceededCount.count > 0 ? "text-red-600" : "text-gray-900"}`}
            >
              {quotaExceededCount.count}
            </div>
            {quotaExceededCount.count > 0 && (
              <div className="mt-1 text-xs text-red-500">workspaces over quota</div>
            )}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="mb-8 rounded-lg bg-white p-6 shadow-md">
          <h2 className="mb-4 text-xl font-semibold text-gray-900">Quick Actions</h2>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/workspaces"
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              View All Workspaces
            </Link>
            <a
              href="/workspaces#create"
              className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
            >
              Create New Workspace
            </a>
          </div>
        </div>

        {/* Recent Workspaces */}
        <div className="rounded-lg bg-white p-6 shadow-md">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold text-gray-900">Recent Workspaces</h2>
            <Link href="/workspaces" className="text-sm text-blue-600 hover:underline">
              View all →
            </Link>
          </div>

          {recentWorkspaces.length === 0 ? (
            <div className="py-8 text-center text-gray-500">
              <p className="mb-3">No workspaces yet</p>
              <Link
                href="/workspaces"
                className="inline-block rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Create Your First Workspace
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-gray-200">
              {recentWorkspaces.map((ws) => (
                <li key={ws.id} className="py-4 hover:bg-gray-50">
                  <Link href={`/workspaces/${ws.id}`}>
                    <div className="font-semibold text-gray-900 hover:text-blue-600">
                      {ws.title}
                    </div>
                    <div className="mt-1 text-sm text-gray-600">
                      {ws.description || "No description"}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
