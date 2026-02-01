import Database from "better-sqlite3";

const dbPath = process.env.DATABASE_URL
  ? process.env.DATABASE_URL.replace("file:", "")
  : "./prisma/dev.db";

/**
 * Checks if the workspace has exceeded its billing quota for the current month.
 * Returns true if quota is exceeded, false otherwise.
 */
export function isQuotaExceeded(workspaceId: number): boolean {
  const db = new Database(dbPath, { readonly: true });

  try {
    // Get quota
    const quota = db
      .prepare('SELECT limitDollars FROM "BillingQuota" WHERE workspaceId = ?')
      .get(workspaceId) as { limitDollars: number } | undefined;

    // If no quota set, never exceeded
    if (!quota) return false;

    // Get current month usage
    const now = new Date();
    const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

    const costRow = db
      .prepare(
        'SELECT SUM(u.durationMs * CAST(s.costPerMs AS REAL)) as totalCost FROM "Usage" u JOIN "Service" s ON s.id = u.serviceId WHERE u.workspaceId = ? AND strftime(\'%Y-%m\', u.startedAt) = ?',
      )
      .get(workspaceId, ym) as { totalCost: number | null } | undefined;

    const currentCost = costRow?.totalCost ? Number(costRow.totalCost) : 0;
    const limit = Number(quota.limitDollars);

    return currentCost >= limit;
  } finally {
    db.close();
  }
}
