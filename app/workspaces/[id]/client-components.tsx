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
      <form className="mb-2 flex gap-2" onSubmit={submit}>
        <input
          className="border p-2"
          placeholder="Token name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="rounded bg-blue-600 px-3 py-1 text-white">Create</button>
      </form>
      {error && <div className="text-red-600">{error}</div>}
      {createdToken && (
        <div className="rounded border bg-gray-50 p-2">
          New token (copy now, shown only once): <code className="break-all">{createdToken}</code>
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
  if (ok) return <div className="text-red-600">Revoked</div>;
  return (
    <button
      className="rounded bg-red-600 px-3 py-1 text-white"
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
        className="border p-2"
        type="number"
        value={limit}
        onChange={(e) => setLimit(Number(e.target.value))}
      />
      <button className="rounded bg-blue-600 px-3 py-1 text-white">Set quota</button>
      {error && <div className="ml-2 text-red-600">{error}</div>}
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
    <button className="mt-2 rounded bg-red-600 px-3 py-1 text-white" onClick={remove}>
      Remove quota
    </button>
  );
}
