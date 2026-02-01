"use client";
import { useState } from "react";

export function CreateWorkspaceForm() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const res = await fetch("/api/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, description }),
    });

    const body = await res.json();
    if (!res.ok) {
      setError(body?.error || "Failed to create workspace");
      setLoading(false);
      return;
    }

    // Success - reload page to show new workspace
    window.location.reload();
  }

  return (
    <form onSubmit={submit} className="mb-6 rounded-lg border border-gray-200 bg-white p-6 shadow-md">
      <h2 className="mb-4 text-xl font-semibold text-gray-900">Create New Workspace</h2>
      {error && <div className="mb-3 rounded-md bg-red-50 p-3 text-sm font-medium text-red-800">{error}</div>}
      <div className="mb-4">
        <label className="mb-1 block text-sm font-medium text-gray-900">
          Title (required, max 100 characters)
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={100}
            required
            className="mt-1 block w-full rounded-md border border-gray-300 p-2 text-gray-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            placeholder="My Workspace"
          />
        </label>
      </div>
      <div className="mb-4">
        <label className="mb-1 block text-sm font-medium text-gray-900">
          Description (optional)
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 p-2 text-gray-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            rows={3}
            placeholder="Description of workspace..."
          />
        </label>
      </div>
      <button
        type="submit"
        disabled={loading || !title}
        className="rounded bg-blue-600 px-4 py-2 text-white disabled:bg-gray-400"
      >
        {loading ? "Creating..." : "Create Workspace"}
      </button>
    </form>
  );
}

export function EditWorkspaceForm({
  workspaceId,
  initialTitle,
  initialDescription,
}: {
  workspaceId: number;
  initialTitle: string;
  initialDescription: string | null;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription || "");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const res = await fetch(`/api/workspaces/${workspaceId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, description }),
    });

    const body = await res.json();
    if (!res.ok) {
      setError(body?.error || "Failed to update workspace");
      setLoading(false);
      return;
    }

    window.location.reload();
  }

  if (!editing) {
    return (
      <button
        onClick={() => setEditing(true)}
        className="rounded-md bg-gray-700 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
      >
        Edit
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="mt-4 rounded-lg border border-gray-300 bg-gray-50 p-4">
      <h3 className="mb-3 text-lg font-semibold text-gray-900">Edit Workspace</h3>
      {error && <div className="mb-2 rounded-md bg-red-50 p-2 text-sm text-red-800">{error}</div>}
      <div className="mb-3">
        <label className="mb-1 block text-sm font-medium text-gray-900">
          Title
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={100}
            required
            className="mt-1 block w-full rounded-md border border-gray-300 p-2 text-gray-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
          />
        </label>
      </div>
      <div className="mb-3">
        <label className="mb-1 block text-sm font-medium text-gray-900">
          Description
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 p-2 text-gray-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            rows={3}
          />
        </label>
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={loading || !title}
          className="rounded bg-blue-600 px-4 py-2 text-white disabled:bg-gray-400"
        >
          {loading ? "Saving..." : "Save Changes"}
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="rounded bg-gray-400 px-4 py-2 text-white"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
