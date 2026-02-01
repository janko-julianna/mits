"use client";
import React, { useState } from "react";

export function CreateTokenForm({ workspaceId }: { workspaceId: number }) {
  const [name, setName] = useState("");
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch(`/api/workspaces/${workspaceId}/tokens`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const body = await res.json();
    if (!res.ok) {
      setError(body?.error || "Failed");
      return;
    }
    setCreatedToken(body.token);
    setName("");
  }

  return (
    <div>
      <form className="mb-3 flex gap-2" onSubmit={submit}>
        <input
          className="flex-1 rounded-md border border-gray-300 p-2 text-gray-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
          placeholder="Token name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="rounded-md bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700">Create</button>
      </form>
      {error && <div className="mb-2 rounded-md bg-red-50 p-2 text-sm text-red-800">{error}</div>}
      {createdToken && (
        <div className="rounded-lg border border-green-300 bg-green-50 p-3">
          <div className="mb-1 text-sm font-medium text-green-900">New token (copy now, shown only once):</div>
          <code className="block break-all rounded bg-white p-2 text-sm text-gray-900">{createdToken}</code>
        </div>
      )}
    </div>
  );
}

export function RevokeButton({ workspaceId, tokenId }: { workspaceId: number; tokenId: number }) {
  const [loading, setLoading] = useState(false);
  const [ok, setOk] = useState(false);
  async function doRevoke() {
    if (!confirm("Revoke this token?")) return;
    setLoading(true);
    const res = await fetch(`/api/workspaces/${workspaceId}/tokens/${tokenId}`, {
      method: "DELETE",
    });
    if (res.ok) setOk(true);
    setLoading(false);
  }
  if (ok) return <div className="font-medium text-red-700">Revoked</div>;
  return (
    <button
      className="rounded-md bg-red-600 px-4 py-2 font-medium text-white hover:bg-red-700 disabled:bg-gray-400"
      disabled={loading}
      onClick={doRevoke}
    >
      Revoke
    </button>
  );
}

export function SetQuotaForm({ workspaceId }: { workspaceId: number }) {
  const [limit, setLimit] = useState(0);
  const [error, setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch(`/api/workspaces/${workspaceId}/quota`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ limitDollars: Number(limit) }),
    });
    const body = await res.json();
    if (!res.ok) setError(body?.error || "Failed");
    else window.location.reload();
  }
  return (
    <form className="flex gap-2" onSubmit={submit}>
      <input
        className="w-32 rounded-md border border-gray-300 p-2 text-gray-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
        type="number"
        step="0.01"
        min="0"
        placeholder="0.00"
        value={limit}
        onChange={(e) => setLimit(Number(e.target.value))}
      />
      <button className="rounded-md bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700">Set quota</button>
      {error && <div className="ml-2 flex items-center text-sm text-red-700">{error}</div>}
    </form>
  );
}

export function RemoveQuotaButton({ workspaceId }: { workspaceId: number }) {
  async function remove() {
    if (!confirm("Remove quota?")) return;
    await fetch(`/api/workspaces/${workspaceId}/quota`, { method: "DELETE" });
    window.location.reload();
  }
  return (
    <button className="mt-3 rounded-md bg-red-600 px-4 py-2 font-medium text-white hover:bg-red-700" onClick={remove}>
      Remove quota
    </button>
  );
}
