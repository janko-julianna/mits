import Database from "better-sqlite3";
import { requireUser } from "../../../lib/auth";
import {
  CreateTokenForm,
  RemoveQuotaButton,
  RevokeButton,
  SetQuotaForm,
} from "./client-components";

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
  const wid = parseInt(params.id, 10);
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

  // Bills grouped by month, per token and service
  const rows = db
    .prepare(
      `SELECT strftime('%Y-%m', u.startedAt) as ym, at.id as tokenId, at.name as tokenName, s.name as serviceName, SUM(u.durationMs) as totalMs, s.costPerMs as costPerMs
       FROM "Usage" u
       JOIN "ApiToken" at ON at.id = u.apiTokenId
       JOIN "Service" s ON s.id = u.serviceId
       WHERE u.workspaceId = ?
       GROUP BY ym, tokenId, serviceName
       ORDER BY ym DESC`,
    )
    .all(wid) as Array<{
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
    <div className="p-6">
      <h1 className="mb-4 text-2xl">Workspace: {ws.title}</h1>
      <div className="mb-6">{ws.description}</div>

      <section className="mb-6">
        <h2 className="mb-2 text-xl">API Tokens</h2>
        <div className="mb-3">
          <CreateTokenForm workspaceId={wid} />
        </div>
        <ul>
          {tokens.map((t: TokenRow) => (
            <li key={t.id} className="mb-2 rounded border bg-white p-3">
              <div className="flex justify-between">
                <div>
                  <div className="font-semibold">{t.name}</div>
                  <div className="text-sm text-gray-600">
                    Created: {new Date(t.createdAt).toLocaleString()}
                  </div>
                  {t.revokedAt && (
                    <div className="text-sm text-red-600">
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

      <section className="mb-6">
        <h2 className="mb-2 text-xl">Billing Quota</h2>
        <div className="mb-2">
          {quota ? (
            <div>
              <div>Limit: ${Number(quota.limitDollars).toFixed(2)}</div>
              <div>Current month cost: ${currentCost.toFixed(2)}</div>
              <div>Remaining days: {daysRemainingInMonth()}</div>
              <RemoveQuotaButton workspaceId={wid} />
            </div>
          ) : (
            <div>
              <div>No quota set. Current month cost: ${currentCost.toFixed(2)}</div>
              <SetQuotaForm workspaceId={wid} />
            </div>
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-xl">Bills</h2>
        {Object.keys(billsMap).length === 0 && <div>No usage/bills available yet.</div>}
        {Object.entries(billsMap).map(
          ([month, data]: [string, { entries: BillEntry[]; total: number }]) => (
            <div key={month} className="mb-4 rounded border bg-white p-3">
              <div className="mb-2 font-semibold">{month}</div>
              <table className="w-full table-auto">
                <thead>
                  <tr>
                    <th className="text-left">Token</th>
                    <th className="text-left">Service</th>
                    <th className="text-right">Usage (ms)</th>
                    <th className="text-right">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {data.entries.map((e: BillEntry, idx: number) => (
                    <tr key={idx}>
                      <td>{e.tokenName}</td>
                      <td>{e.serviceName}</td>
                      <td className="text-right">{e.totalMs}</td>
                      <td className="text-right">${Number(e.cost).toFixed(2)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td colSpan={3} className="text-right">
                      Total
                    </td>
                    <td className="text-right">${Number(data.total).toFixed(2)}</td>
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
