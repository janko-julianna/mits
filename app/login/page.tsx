"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (res.ok) {
      router.push("/workspaces");
    } else {
      const body = await res.json();
      setError(body?.error || "Login failed");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100">
      <form onSubmit={submit} className="w-full max-w-md rounded-lg bg-white p-8 shadow-lg">
        <h1 className="mb-6 text-3xl font-bold text-gray-900">Sign in</h1>
        {error && <div className="mb-4 rounded-md bg-red-50 p-3 text-sm font-medium text-red-800">{error}</div>}
        <label className="mb-4 block">
          <span className="mb-1 block text-sm font-medium text-gray-900">Username</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 p-3 text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
          />
        </label>
        <label className="mb-6 block">
          <span className="mb-1 block text-sm font-medium text-gray-900">Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 p-3 text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
          />
        </label>
        <button className="w-full rounded-md bg-blue-600 px-4 py-3 font-medium text-white hover:bg-blue-700">Sign in</button>
      </form>
    </div>
  );
}
