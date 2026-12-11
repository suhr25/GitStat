"use client";
import type { GitHubDashboard } from "@/lib/github";
export default function DashboardActions({ data }: { data: GitHubDashboard }) {
  function download() { const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })); const a = document.createElement("a"); a.href = url; a.download = `${data.login}-gitstat.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  return <button onClick={download} className="button-secondary">Export data <span aria-hidden="true">&#8595;</span></button>;
}
