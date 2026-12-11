"use client";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
export default function SearchForm() {
  const [username,setUsername] = useState(""); const [pending,setPending] = useState(false); const router = useRouter();
  function submit(e: FormEvent) { e.preventDefault(); const value = username.trim().replace(/^@/, ""); if (!value) return; setPending(true); router.push(`/${encodeURIComponent(value)}`); }
  return <form onSubmit={submit} className="flex gap-2 flex-col sm:flex-row" aria-label="GitHub username lookup"><label className="sr-only" htmlFor="username">GitHub username</label><input id="username" value={username} onChange={e => setUsername(e.target.value)} placeholder="Enter your GitHub username" autoComplete="off" autoCapitalize="none" spellCheck={false} required pattern={"@?[A-Za-z0-9]([A-Za-z0-9\\-]{0,37}[A-Za-z0-9])?"} title="Enter a GitHub username, optionally starting with @" className="text-input flex-1 !py-3.5 !text-sm" /><button disabled={pending} className="button-primary !text-sm">{pending ? "Exploring..." : "Explore profile"}<span aria-hidden="true">&#8599;</span></button></form>;
}
