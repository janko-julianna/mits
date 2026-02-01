import Database from "better-sqlite3";
import { requireUser } from "../../../lib/auth";
import {
  CreateTokenForm,
  RemoveQuotaButton,
  RevokeButton,
  SetQuotaForm,
} from "./client-components";
import { EditWorkspaceForm } from "../../workspaces/client-components";

function dbPath() {
  return process.env.DATABASE_URL
    ? process.env.DATABASE_URL.replace("file:", "")
    : "./prisma/dev.db";
}

type TokenRow = {
  id: number;
  name: string;
  createdAt: string;
  revokedAt: string | null;
};

type QuotaRow = { id: number; limitDollars: number } | null;

type BillEntry = {
  tokenId: number;
  tokenName: string;
  serviceName: string;
  totalMs: number;
  cost: number;
};

export default async function WorkspacePage({ params }: { params: { id: string } }) {
  const user = await requireUser();
  const { id } = await params;
  const wid = parseInt(id, 10);
  const db = new Database(dbPath(), { readonly: true });

  const ws = db
    .prepare('SELECT id, title, description, userId FROM "Workspace" WHERE id = ?')
    .get(wid) as
    | { id: number; title: string; description: string | null; userId: number }
    | undefined;
  if (!ws || ws.userId !== user.id) {
    return <div className="p-6">Workspace not found or access denied</div>;
  }

  const tokens = db
    .prepare(
      'SELECT id, name, createdAt, revokedAt FROM "ApiToken" WHERE workspaceId = ? ORDER BY createdAt DESC',
    )
    .all(wid) as TokenRow[];
  const quota =
    (db
      .prepare('SELECT id, limitDollars FROM "BillingQuota" WHERE workspaceId = ?')
      .get(wid) as QuotaRow) || null;

  // Current month usage cost
  const now = new Date();
  const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const costRow = db
    .prepare(
      'SELECT SUM(u.durationMs * CAST(s.costPerMs AS REAL)) as totalCost FROM "Usage" u JOIN "Service" s ON s.id = u.serviceId WHERE u.workspaceId = ? AND strftime(\'%Y-%m\', u.startedAt) = ?',
    )
    .get(wid, ym);
  const currentCost = costRow?.totalCost ? Number(costRow.totalCost) : 0;

  // Check if quota exceeded
  const quotaExceeded = quota && currentCost >= Number(quota.limitDollars);

  // Bills grouped by month, per token and service
  const rows = db
    .prepare(
      `SELECT strftime('%Y-%m', u.startedAt) as ym, at.id as tokenId, at.name as tokenName, s.name as serviceName, SUM(u.durationMs) as totalMs, s.costPerMs as costPerMs
       FROM "Usage" u
       JOIN "ApiToken" at ON at.id = u.apiTokenId
       JOIN "Service" s ON s.id = u.serviceId
       WHERE u.workspaceId = ? AND strftime('%Y-%m', u.startedAt) < ?
       GROUP BY ym, tokenId, serviceName
       ORDER BY ym DESC`,
    )
    .all(wid, ym) as Array<{
    ym: string;
    tokenId: number;
    tokenName: string;
    serviceName: string;
    totalMs: number;
    costPerMs: number | null;
  }>;

  // aggregate into map
  const billsMap: Record<string, { entries: BillEntry[]; total: number }> = {};
  for (const r of rows) {
    const ymKey = r.ym;
    if (!billsMap[ymKey]) billsMap[ymKey] = { entries: [], total: 0 };
    const cost = Number(r.totalMs) * Number(r.costPerMs || 0);
    billsMap[ymKey].entries.push({
      tokenId: r.tokenId,
      tokenName: r.tokenName,
      serviceName: r.serviceName,
      totalMs: r.totalMs,
      cost,
    });
    billsMap[ymKey].total += cost;
  }

  db.close();

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="mb-2 text-3xl font-bold text-gray-900">Workspace: {ws.title}</h1>
          <div className="text-gray-700">{ws.description || "No description"}</div>
        </div>
        <EditWorkspaceForm
          workspaceId={wid}
          initialTitle={ws.title}
          initialDescription={ws.description}
        />
      </div>

      <section className="mb-6 rounded-lg bg-white p-6 shadow-md">
        <h2 className="mb-4 text-xl font-semibold text-gray-900">API Tokens</h2>
        <div className="mb-4">
          <CreateTokenForm workspaceId={wid} />
        </div>
        <ul>
          {tokens.map((t: TokenRow) => (
            <li key={t.id} className="mb-3 rounded-lg border border-gray-200 bg-gray-50 p-4">
              <div className="flex justify-between">
                <div>
                  <div className="font-semibold text-gray-900">{t.name}</div>
                  <div className="text-sm text-gray-700">
                    Created: {new Date(t.createdAt).toLocaleString()}
                  </div>
                  {t.revokedAt && (
                    <div className="text-sm font-medium text-red-700">
                      Revoked: {new Date(t.revokedAt).toLocaleString()}
                    </div>
                  )}
                </div>
                <div>{!t.revokedAt && <RevokeButton tokenId={t.id} workspaceId={wid} />}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mb-6 rounded-lg bg-white p-6 shadow-md">
        <h2 className="mb-4 text-xl font-semibold text-gray-900">Billing Quota</h2>
        {quotaExceeded && (
          <div className="mb-4 rounded-lg border border-red-600 bg-red-50 p-4 text-red-900">
            <strong className="font-bold">⚠️ Quota Exceeded!</strong> API usage is blocked until next billing cycle.
          </div>
        )}
        <div className="mb-2">
          {quota ? (
            <div className="space-y-2">
              <div className="text-gray-900">Limit: <span className="font-semibold">${Number(quota.limitDollars).toFixed(2)}</span></div>
              <div className={quotaExceeded ? "font-bold text-red-700" : "text-gray-900"}>
                Current month cost: <span className="font-semibold">${currentCost.toFixed(2)}</span>
              </div>
              <div className="text-gray-700">Remaining days: <span className="font-semibold">{daysRemainingInMonth()}</span></div>
              <RemoveQuotaButton workspaceId={wid} />
            </div>
          ) : (
            <div>
              <div className="mb-3 text-gray-900">No quota set. Current month cost: <span className="font-semibold">${currentCost.toFixed(2)}</span></div>
              <SetQuotaForm workspaceId={wid} />
            </div>
          )}
        </div>
      </section>

      <section className="rounded-lg bg-white p-6 shadow-md">
        <h2 className="mb-4 text-xl font-semibold text-gray-900">Bills</h2>
        {Object.keys(billsMap).length === 0 && <div className="text-gray-700">No usage/bills available yet.</div>}
        {Object.entries(billsMap).map(
          ([month, data]: [string, { entries: BillEntry[]; total: number }]) => (
            <div key={month} className="mb-6 rounded-lg border border-gray-200 bg-gray-50 p-4">
              <div className="mb-3 text-lg font-semibold text-gray-900">{month}</div>
              <table className="w-full table-auto">
                <thead>
                  <tr className="border-b border-gray-300">
                    <th className="pb-2 text-left font-semibold text-gray-900">Token</th>
                    <th className="pb-2 text-left font-semibold text-gray-900">Service</th>
                    <th className="pb-2 text-right font-semibold text-gray-900">Usage (ms)</th>
                    <th className="pb-2 text-right font-semibold text-gray-900">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {data.entries.map((e: BillEntry, idx: number) => (
                    <tr key={idx} className="border-b border-gray-200">
                      <td className="py-2 text-gray-900">{e.tokenName}</td>
                      <td className="py-2 text-gray-900">{e.serviceName}</td>
                      <td className="py-2 text-right text-gray-900">{e.totalMs}</td>
                      <td className="py-2 text-right text-gray-900">${Number(e.cost).toFixed(2)}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-gray-400 font-semibold">
                    <td colSpan={3} className="pt-2 text-right text-gray-900">
                      Total
                    </td>
                    <td className="pt-2 text-right text-gray-900">${Number(data.total).toFixed(2)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ),
        )}
      </section>
    </div>
  );
}

function daysRemainingInMonth() {
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const diff = end.getTime() - now.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}
