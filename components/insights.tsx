import type { CodeStats, GitHubDashboard, PullRequestStats } from "@/lib/github";
import { Histogram } from "./charts";
import RowLimit from "./row-limit";

const number = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const signed = (n: number) => (n >= 0 ? "+" : "−") + number.format(Math.abs(n));

export function formatDuration(hours: number) {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)} h`;
  return `${(hours / 24).toFixed(hours < 240 ? 1 : 0)} days`;
}

export function CodeFigures({ code }: { code: CodeStats }) {
  const net = code.additions - code.deletions;
  return <dl className="code-figures">
    <div><dt>Lines added</dt><dd className="added">+{number.format(code.additions)}</dd></div>
    <div><dt>Lines removed</dt><dd className="removed">−{number.format(code.deletions)}</dd></div>
    <div><dt>Net change</dt><dd>{signed(net)}</dd></div>
    <div><dt>Commits</dt><dd>{number.format(code.commits)}</dd><p>{code.commits ? `${number.format(Math.round((code.additions + code.deletions) / code.commits))} lines per commit` : "None analyzed"}</p></div>
  </dl>;
}

// Ranked repositories by lines changed; each bar splits into added and removed.
export function RepoLines({ code }: { code: CodeStats }) {
  const rows = code.byRepo;
  if (!rows.length) return <p className="empty-state">No commits found in the analyzed repositories this year.</p>;
  const max = Math.max(...rows.map(r => r.additions + r.deletions), 1);
  return <RowLimit className="repo-lines" noun="repositories">{rows.map(r => {
    const total = r.additions + r.deletions;
    return <li key={r.name}>
      <div className="repo-lines-head">{r.url ? <a href={r.url} target="_blank" rel="noreferrer">{r.name}</a> : <span>{r.name}</span>}<span className="subtle">{number.format(r.commits)} {r.commits === 1 ? "commit" : "commits"}</span></div>
      <div className="repo-lines-track" title={`+${number.format(r.additions)} added, −${number.format(r.deletions)} removed`}>
        {r.additions > 0 && <span style={{ width: `${r.additions / max * 100}%`, background: "#b0eb54" }} />}
        {r.deletions > 0 && <span style={{ width: `${r.deletions / max * 100}%`, background: "#eb6263" }} />}
      </div>
      <p className="repo-lines-values"><span>+{compact.format(r.additions)}</span><span>−{compact.format(r.deletions)}</span><span className="subtle">{compact.format(total)} total</span></p>
    </li>;
  })}</RowLimit>;
}

export function CommitSizes({ code }: { code: CodeStats }) {
  const typical = code.sizes.reduce((a, b) => (b.count > a.count ? b : a), code.sizes[0]);
  return <>
    <Histogram buckets={code.sizes} color="#338ced" unit="Commits" />
    <div className="callouts">
      <p><span className="subtle">Most common size</span><strong>{typical.count ? `${typical.label} lines` : "-"}</strong></p>
      {code.largest && <p><span className="subtle">Largest commit</span><strong>+{number.format(code.largest.additions)} −{number.format(code.largest.deletions)}</strong><span className="subtle text-[11px]">{code.largest.repo}, {new Date(code.largest.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</span></p>}
    </div>
  </>;
}

const PR_COLORS = { merged: "#9887ef", open: "#00a888", closed: "#eb6263" };
export function PullRequestPanel({ pulls }: { pulls: PullRequestStats }) {
  if (!pulls.total) return <p className="empty-state">No public pull requests yet. Open one on any repository and it will show up here.</p>;
  const parts = (["merged", "open", "closed"] as const).map(k => ({ key: k, count: pulls[k], label: k[0].toUpperCase() + k.slice(1) })).filter(p => p.count > 0);
  const rate = pulls.merged + pulls.closed ? Math.round(pulls.merged / (pulls.merged + pulls.closed) * 100) : 0;
  return <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
    <div>
      <div className="segbar" role="img" aria-label={parts.map(p => `${p.label}: ${p.count}`).join(", ")}>
        {parts.map(p => <span key={p.key} style={{ flexGrow: p.count, background: PR_COLORS[p.key] }}>{p.count / pulls.total > 0.12 && <em>{number.format(p.count)}</em>}</span>)}
      </div>
      <ul className="chart-legend mt-3">{parts.map(p => <li key={p.key}><span className="swatch" style={{ background: PR_COLORS[p.key] }} />{p.label} <strong className="ml-1">{number.format(p.count)}</strong></li>)}</ul>
      <dl className="pr-figures">
        <div><dt>Merge rate</dt><dd>{rate}%</dd><p>of closed pull requests</p></div>
        <div><dt>Typical time to merge</dt><dd>{pulls.medianHoursToMerge === null ? "-" : formatDuration(pulls.medianHoursToMerge)}</dd><p>median</p></div>
        <div><dt>Lines merged</dt><dd><span className="added">+{compact.format(pulls.additions)}</span> <span className="removed">−{compact.format(pulls.deletions)}</span></dd><p>across {number.format(pulls.mergedAnalyzed)} merged PRs</p></div>
        <div><dt>Average PR size</dt><dd>{pulls.mergedAnalyzed ? number.format(Math.round((pulls.additions + pulls.deletions) / pulls.mergedAnalyzed)) : "-"}</dd><p>lines changed</p></div>
      </dl>
    </div>
    <div><p className="text-sm font-semibold">Merged PR size</p><p className="chart-note mt-1 mb-3">Lines changed per merged pull request.</p><Histogram buckets={pulls.sizes} color={PR_COLORS.merged} unit="Pull requests" /></div>
  </div>;
}

export function LanguageBar({ languages }: { languages: GitHubDashboard["languages"] }) {
  if (!languages.length) return <p className="empty-state">No language data for these public, non-fork repositories.</p>;
  const total = languages.reduce((n, l) => n + l.size, 0);
  const top = languages.slice(0, 6); const rest = languages.slice(6).reduce((n, l) => n + l.size, 0);
  const parts = [...top.map(l => ({ name: l.name, size: l.size, color: l.color || "#7d8799" })), ...(rest ? [{ name: "Other", size: rest, color: "#4a5263" }] : [])];
  return <>
    <div className="segbar thin" role="img" aria-label={parts.map(p => `${p.name} ${(p.size / total * 100).toFixed(1)}%`).join(", ")}>{parts.map(p => <span key={p.name} style={{ flexGrow: p.size, background: p.color }} title={`${p.name}: ${(p.size / total * 100).toFixed(1)}%`} />)}</div>
    <ul className="language-list">{parts.map(p => <li key={p.name}><span className="swatch" style={{ background: p.color }} /><span className="truncate">{p.name}</span><span className="language-meter"><span style={{ width: `${p.size / parts[0].size * 100}%` }} /></span><span className="tabular-nums">{(p.size / total * 100).toFixed(1)}%</span></li>)}</ul>
    <p className="chart-note mt-4">{languages.length} languages by bytes of code, colored as on GitHub.</p>
  </>;
}
