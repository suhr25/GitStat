import type { PullRequest } from "@/lib/github";
const number = new Intl.NumberFormat("en-US");
export function groupByOrganization(impact: PullRequest[]) {
  return Object.entries(Object.groupBy(impact, pr => pr.organization)).map(([organization, prs]) => {
    const items = (prs || []).toSorted((a,b) => b.mergedAt.localeCompare(a.mergedAt));
    const additions = items.reduce((sum,pr) => sum + pr.additions, 0); const deletions = items.reduce((sum,pr) => sum + pr.deletions, 0);
    const repos = Object.entries(Object.groupBy(items, pr => pr.repository)).map(([name,rows]) => ({ name, prs: rows?.length || 0 })).sort((a,b) => b.prs - a.prs);
    return { organization, ownerType: items[0]?.ownerType || "User", pullRequests: items, prs: items.length, additions, deletions, changed: additions + deletions, repos, latest: items[0]?.mergedAt, first: items.at(-1)?.mergedAt };
  }).sort((a,b) => b.prs - a.prs || b.changed - a.changed);
}
export type OrgSummary = ReturnType<typeof groupByOrganization>[number];
function OrgRow({ org }: { org: OrgSummary }) {
  return <li><details className="org-row"><summary><span className="font-semibold">{org.organization}<span className="badge neutral ml-3">{org.ownerType === "Organization" ? "ORG" : "USER"}</span></span><span className="subtle text-xs">{org.prs} merged PRs <span className="ml-3 text-lime-300">+</span></span></summary><div className="p-4 border-t border-slate-700/50"><dl className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs"><div><dt className="subtle">Repositories</dt><dd className="mt-1 font-semibold">{org.repos.length}</dd></div><div><dt className="subtle">Lines added</dt><dd className="mt-1 text-lime-300">+{number.format(org.additions)}</dd></div><div><dt className="subtle">Lines removed</dt><dd className="mt-1 text-rose-300">-{number.format(org.deletions)}</dd></div><div><dt className="subtle">Average PR size</dt><dd className="mt-1">{number.format(Math.round(org.changed/org.prs))} lines</dd></div></dl><ul className="mt-5 max-h-80 overflow-y-auto">{org.pullRequests.map(pr => <li key={pr.url} className="py-3 border-t border-slate-700/40"><a href={pr.url} target="_blank" rel="noreferrer" className="text-sm hover:text-lime-300 break-words">{pr.title} ?</a><p className="subtle text-[11px] mt-2">{pr.repository} · {new Date(pr.mergedAt).toISOString().slice(0,10)} · <span className="text-lime-300">+{number.format(pr.additions)}</span> <span className="text-rose-300">-{number.format(pr.deletions)}</span></p></li>)}</ul></div></details></li>;
}
export default function OrgBreakdown({ orgs, total }: { orgs: OrgSummary[]; total: number }) {
  if (!orgs.length) return null;
  const analyzed = orgs.reduce((sum,org) => sum + org.prs,0);
  return <><p className="text-xs subtle mt-5">{number.format(analyzed)} analyzed PRs across {orgs.length} account owners. Open a row to explore.{total > analyzed ? ` ${number.format(total - analyzed)} additional PRs are outside this analysis.` : ""}</p><ul className="space-y-2 mt-4">{orgs.slice(0,5).map(org => <OrgRow org={org} key={org.organization} />)}</ul>{orgs.length > 5 && <details className="mt-4"><summary className="subtle text-xs cursor-pointer">Explore all {orgs.length} account owners</summary><ul className="space-y-2 mt-4">{orgs.slice(5).map(org => <OrgRow org={org} key={org.organization} />)}</ul></details>}</>;
}
