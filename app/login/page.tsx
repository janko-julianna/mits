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
    <div className="flex min-h-screen items-center justify-center">
      <form onSubmit={submit} className="w-full max-w-md rounded bg-white p-6 shadow-md">
        <h1 className="mb-4 text-2xl">Sign in</h1>
        {error && <div className="mb-2 text-red-600">{error}</div>}
        <label className="mb-2 block">
          Username
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="mt-1 block w-full border p-2"
          />
        </label>
        <label className="mb-4 block">
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 block w-full border p-2"
          />
        </label>
        <button className="rounded bg-blue-600 px-4 py-2 text-white">Sign in</button>
      </form>
    </div>
  );
}
