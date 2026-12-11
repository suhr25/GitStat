import "server-only";
import { cache } from "react";

const API = "https://api.github.com/graphql";
const HOUR = 3600;
const DAY_MS = 86400000;

type GqlError = { message: string; type?: string };
type GqlResponse<T> = { data?: T; errors?: GqlError[] };

export class GitHubError extends Error {
  constructor(public kind: "not-found" | "rate-limit" | "network" | "api" | "timeout", message: string, public resetAt?: string) { super(message); }
}

// With partial: true, a response that carries both data and errors returns the data;
// fields that failed come back as null and the caller decides what that means.
async function github<T>(query: string, variables: Record<string, unknown>, options: { partial?: boolean } = {}): Promise<T> {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) throw new GitHubError("api", "GitHub is not configured. Add GITHUB_TOKEN to the server environment.");
  let response: Response;
  try {
    response = await fetch(API, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(20000), next: { revalidate: HOUR } });
  } catch { throw new GitHubError("network", "GitHub could not be reached. Please try again shortly."); }
  if (response.status === 401) throw new GitHubError("api", "GitHub authentication failed. Check the server GITHUB_TOKEN.");
  if (response.status === 429 || (response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0")) {
    const reset = response.headers.get("x-ratelimit-reset");
    throw new GitHubError("rate-limit", "GitHub API rate limit reached.", reset ? new Date(Number(reset) * 1000).toISOString() : undefined);
  }
  if (!response.ok) throw new GitHubError("api", "GitHub is temporarily unavailable (HTTP " + response.status + ").");
  let json: GqlResponse<T>;
  try { json = await response.json() as GqlResponse<T>; } catch { throw new GitHubError("api", "GitHub returned an unreadable response."); }
  const error = json.errors?.[0];
  if (error) {
    if (/could not resolve to a User|not found/i.test(error.message) && !options.partial) throw new GitHubError("not-found", "This GitHub user does not exist.");
    if (/rate limit/i.test(error.message)) { const reset = response.headers.get("x-ratelimit-reset"); throw new GitHubError("rate-limit", "GitHub API rate limit reached.", reset ? new Date(Number(reset) * 1000).toISOString() : undefined); }
    if (!(options.partial && json.data)) throw new GitHubError("api", error.message);
  }
  if (!json.data) throw new GitHubError("api", "GitHub returned no data.");
  return json.data;
}

export type CalendarDay = { date: string; count: number; level: number };
export type Repo = { name: string; description: string | null; url: string; stars: number; forks: number; language: string | null; languageColor: string | null; updatedAt: string };
export type PullRequest = { title: string; url: string; repository: string; organization: string; ownerType: "Organization" | "User"; mergedAt: string; additions: number; deletions: number };
export type Bucket = { label: string; count: number };
export type CodeStats = {
  additions: number; deletions: number; commits: number; mergeCommits: number; activeWeeks: number;
  reposAnalyzed: number; partial: boolean;
  weekly: { week: string; additions: number; deletions: number; commits: number }[];
  byRepo: { name: string; url: string; additions: number; deletions: number; commits: number }[];
  punchcard: number[][];
  sizes: Bucket[];
  largest: { repo: string; additions: number; deletions: number; date: string } | null;
};
export type PullRequestStats = { total: number; merged: number; open: number; closed: number; analyzed: number; mergedAnalyzed: number; additions: number; deletions: number; medianHoursToMerge: number | null; sizes: Bucket[] };
export type YearStats = { year: number; total: number; commits: number; prs: number; issues: number; reviews: number; restricted: number };
export type GitHubDashboard = {
  warnings: string[]; source: "graphql" | "public";
  // True when a time budget ran out before every section loaded.
  incomplete?: boolean;
  login: string; name: string | null; bio: string | null; location: string | null; avatarUrl: string; url: string; followers: number; following: number; publicRepos: number; createdAt: string;
  calendar: CalendarDay[]; totalContributions: number; languages: { name: string; size: number; color: string | null }[]; repos: Repo[]; impact: PullRequest[]; impactTotal: number; monthly: { month: string; commits: number; prs: number; issues: number; reviews: number }[];
  lastYear: { commits: number; prs: number; issues: number; reviews: number; restricted: number; reposWithCommits: number } | null;
  issues: { opened: number; closed: number } | null;
  yearly: YearStats[]; code: CodeStats | null; pulls: PullRequestStats | null;
};

const DASHBOARD_QUERY = `query Dashboard($login: String!, $from: DateTime!, $to: DateTime!) {
 user(login: $login) {
  id login name bio location avatarUrl url createdAt followers { totalCount } following { totalCount }
  pullRequests { totalCount } mergedPullRequests: pullRequests(states: MERGED) { totalCount } openPullRequests: pullRequests(states: OPEN) { totalCount }
  issues { totalCount } closedIssues: issues(states: CLOSED) { totalCount }
  repositories(privacy: PUBLIC, ownerAffiliations: OWNER) { totalCount }
  contributionsCollection(from: $from, to: $to) { totalCommitContributions totalPullRequestContributions totalIssueContributions totalPullRequestReviewContributions restrictedContributionsCount totalRepositoriesWithContributedCommits contributionCalendar { totalContributions weeks { contributionDays { date contributionCount contributionLevel } } } }
 }
}`;
// Repositories and their language sizes are the slowest part of the profile, so they load
// in their own query alongside it.
const REPOS_QUERY = `query Repos($login: String!) { user(login: $login) { repositories(privacy: PUBLIC, ownerAffiliations: OWNER, first: 100, orderBy: {field: STARGAZERS, direction: DESC}) { nodes { name description url stargazerCount forkCount updatedAt pushedAt isFork primaryLanguage { name color } languages(first: 20, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name color } } } } } } }`;
type MainRepo = { name: string; description: string | null; url: string; stargazerCount: number; forkCount: number; updatedAt: string; pushedAt?: string | null; isFork: boolean; primaryLanguage: { name: string; color?: string | null } | null; languages: { edges: Array<{ size: number; node: { name: string; color?: string | null } }> } };
type MainUser = {
  id?: string; login: string; name: string | null; bio: string | null; location: string | null; avatarUrl: string; url: string; createdAt: string; followers: { totalCount: number }; following: { totalCount: number };
  pullRequests?: { totalCount: number }; mergedPullRequests?: { totalCount: number }; openPullRequests?: { totalCount: number }; issues?: { totalCount: number }; closedIssues?: { totalCount: number };
  repositories: { totalCount: number };
  contributionsCollection: { totalCommitContributions?: number; totalPullRequestContributions?: number; totalIssueContributions?: number; totalPullRequestReviewContributions?: number; restrictedContributionsCount?: number; totalRepositoriesWithContributedCommits?: number; contributionCalendar: { totalContributions: number; weeks: Array<{ contributionDays: Array<{ date: string; contributionCount: number; contributionLevel: string | number }> }> } };
};

// Kept apart from the main query: it is slow for prolific accounts, and a timeout here
// must not take the whole profile down.
// It also returns the user id and recently pushed repositories, so commit history can
// start without waiting for the main query.
const TARGETS_QUERY = `query Targets($login: String!, $from: DateTime!, $to: DateTime!) { user(login: $login) { id login contributionsCollection(from: $from, to: $to) { commitContributionsByRepository(maxRepositories: 30) { repository { name url owner { login } } } } repositories(first: 30, privacy: PUBLIC, ownerAffiliations: OWNER, isFork: false, orderBy: {field: PUSHED_AT, direction: DESC}) { nodes { name url pushedAt } } } }`;
type TargetsData = { user: { id: string; login: string; contributionsCollection: { commitContributionsByRepository: Array<{ repository: { name: string; url: string; owner: { login: string } } }> }; repositories: { nodes: Array<{ name: string; url: string; pushedAt: string | null }> } } | null };

// Query times are rounded down to the hour. Identical queries then share Next's fetch
// cache for the hour, so the card reuses data the dashboard already loaded.
const HOUR_MS = 3600000;
function timeWindow() {
  const now = new Date(Math.floor(Date.now() / HOUR_MS) * HOUR_MS);
  const fromDate = new Date(now); fromDate.setUTCFullYear(fromDate.getUTCFullYear() - 1);
  return { now, fromDate, from: fromDate.toISOString(), to: now.toISOString() };
}

const IMPACT_QUERY = `query Impact($query: String!, $after: String) { search(query: $query, type: ISSUE, first: 100, after: $after) { issueCount pageInfo { hasNextPage endCursor } nodes { ... on PullRequest { title url mergedAt additions deletions repository { nameWithOwner owner { __typename login } } } } } }`;
type ImpactNode = { title: string; url: string; mergedAt: string; additions: number; deletions: number; repository: { nameWithOwner: string; owner: { __typename: "Organization" | "User"; login: string } } | null } | null;

// GitHub search stops at 1,000 results, so this reads at most ten pages of 100.
async function mergedPullRequests(login: string) {
  const nodes: ImpactNode[] = []; let after: string | null = null; let total = 0; const started = Date.now();
  for (let page = 0; page < 10; page++) {
    const data: { search: { issueCount: number; pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: ImpactNode[] } } = await github(IMPACT_QUERY, { query: `is:pr author:${login} is:merged -user:${login} sort:created-desc`, after });
    total = data.search.issueCount; nodes.push(...data.search.nodes);
    if (!data.search.pageInfo.hasNextPage || !data.search.pageInfo.endCursor || Date.now() - started > 20000) break;
    after = data.search.pageInfo.endCursor;
  }
  return { nodes, total };
}

function monthRange(index: number, now = timeWindow().now) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + index, 1));
  const end = index === 11 ? now : new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1) - 1);
  return { start: start.toISOString(), end: end.toISOString(), label: start.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }) };
}

async function monthlyActivity(login: string, now: Date) {
  const ranges = Array.from({ length: 12 }, (_, i) => monthRange(i, now));
  const definitions = ranges.map((_, i) => `m${i}: contributionsCollection(from: $f${i}, to: $t${i}) { totalCommitContributions totalPullRequestContributions totalIssueContributions totalPullRequestReviewContributions }`).join("\n");
  const vars = ranges.reduce<Record<string, unknown>>((all, range, i) => ({ ...all, [`f${i}`]: range.start, [`t${i}`]: range.end }), { login });
  const variableDefs = ["$login: String!", ...ranges.flatMap((_, i) => [`$f${i}: DateTime!`, `$t${i}: DateTime!`])].join(", ");
  const data = await github<{ user: Record<string, { totalCommitContributions: number; totalPullRequestContributions: number; totalIssueContributions: number; totalPullRequestReviewContributions: number }> }>(`query Activity(${variableDefs}) { user(login: $login) { ${definitions} } }`, vars);
  return ranges.map((range, i) => ({ month: range.label, commits: data.user[`m${i}`].totalCommitContributions, prs: data.user[`m${i}`].totalPullRequestContributions, issues: data.user[`m${i}`].totalIssueContributions, reviews: data.user[`m${i}`].totalPullRequestReviewContributions }));
}

// Contribution totals for every calendar year since the account was created. GitHub's
// gateway times out on many years in one query, so years go in parallel groups of three.
async function yearlyActivity(login: string, createdAt: string, now: Date): Promise<YearStats[]> {
  const first = Math.max(2008, new Date(createdAt).getUTCFullYear()); const years: number[] = [];
  for (let y = first; y <= now.getUTCFullYear(); y++) years.push(y);
  const fields = "totalCommitContributions totalPullRequestContributions totalIssueContributions totalPullRequestReviewContributions restrictedContributionsCount contributionCalendar { totalContributions }";
  type Year = { totalCommitContributions: number; totalPullRequestContributions: number; totalIssueContributions: number; totalPullRequestReviewContributions: number; restrictedContributionsCount: number; contributionCalendar: { totalContributions: number } };
  const groups: number[][] = []; for (let i = 0; i < years.length; i += 3) groups.push(years.slice(i, i + 3));
  const results = await Promise.all(groups.map(async group => {
    const definitions = group.map(y => `y${y}: contributionsCollection(from: $f${y}, to: $t${y}) { ${fields} }`).join("\n");
    const vars = group.reduce<Record<string, unknown>>((all, y) => ({ ...all, [`f${y}`]: new Date(Date.UTC(y, 0, 1)).toISOString(), [`t${y}`]: (y === now.getUTCFullYear() ? now : new Date(Date.UTC(y + 1, 0, 1) - 1000)).toISOString() }), { login });
    const variableDefs = ["$login: String!", ...group.flatMap(y => [`$f${y}: DateTime!`, `$t${y}: DateTime!`])].join(", ");
    const data = await github<{ user: Record<string, Year> }>(`query Years(${variableDefs}) { user(login: $login) { ${definitions} } }`, vars);
    return group.map(y => { const d = data.user[`y${y}`]; return { year: y, total: d.contributionCalendar.totalContributions, commits: d.totalCommitContributions, prs: d.totalPullRequestContributions, issues: d.totalIssueContributions, reviews: d.totalPullRequestReviewContributions, restricted: d.restrictedContributionsCount }; });
  }));
  return results.flat();
}
// Looks up the account's creation year first, so yearly totals can load alongside the main query.
async function lifetimeActivity(login: string, now: Date) {
  const data = await github<{ user: { createdAt: string } | null }>(`query Created($login: String!) { user(login: $login) { createdAt } }`, { login });
  if (!data.user) throw new GitHubError("not-found", "This GitHub user does not exist.");
  return yearlyActivity(login, data.user.createdAt, now);
}

const SIZE_EDGES = [10, 50, 200, 500, 1000];
const SIZE_LABELS = ["1–10", "11–50", "51–200", "201–500", "501–1k", "1k+"];
function sizeBuckets(sizes: number[]): Bucket[] {
  const counts = SIZE_LABELS.map(label => ({ label, count: 0 }));
  for (const size of sizes) { const i = SIZE_EDGES.findIndex(edge => size <= edge); counts[i === -1 ? counts.length - 1 : i].count++; }
  return counts;
}

const PULLS_QUERY = `query Pulls($login: String!, $after: String) { user(login: $login) { pullRequests(first: 100, after: $after, orderBy: {field: CREATED_AT, direction: DESC}) { pageInfo { hasNextPage endCursor } nodes { state createdAt mergedAt additions deletions } } } }`;
type PullNode = { state: "OPEN" | "CLOSED" | "MERGED"; createdAt: string; mergedAt: string | null; additions: number; deletions: number } | null;

// Every pull request the user opened, in any public repository, newest first. Reads up to 500.
async function pullRequestHistory(login: string) {
  const nodes: PullNode[] = []; let after: string | null = null; const started = Date.now();
  for (let page = 0; page < 5; page++) {
    const data: { user: { pullRequests: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: PullNode[] } } | null } = await github(PULLS_QUERY, { login, after });
    if (!data.user) break;
    nodes.push(...data.user.pullRequests.nodes);
    if (!data.user.pullRequests.pageInfo.hasNextPage || !data.user.pullRequests.pageInfo.endCursor || Date.now() - started > 15000) break;
    after = data.user.pullRequests.pageInfo.endCursor;
  }
  return nodes.flatMap(n => n ? [n] : []);
}

function summarizePulls(nodes: NonNullable<PullNode>[], counts: { total: number; merged: number; open: number }): PullRequestStats {
  const merged = nodes.filter(n => n.state === "MERGED" && n.mergedAt);
  const hours = merged.map(n => (Date.parse(n.mergedAt!) - Date.parse(n.createdAt)) / 3600000).sort((a, b) => a - b);
  const median = hours.length ? (hours.length % 2 ? hours[(hours.length - 1) / 2] : (hours[hours.length / 2 - 1] + hours[hours.length / 2]) / 2) : null;
  return {
    total: counts.total, merged: counts.merged, open: counts.open, closed: Math.max(0, counts.total - counts.merged - counts.open),
    analyzed: nodes.length, mergedAnalyzed: merged.length,
    additions: merged.reduce((n, pr) => n + pr.additions, 0), deletions: merged.reduce((n, pr) => n + pr.deletions, 0),
    medianHoursToMerge: median, sizes: sizeBuckets(merged.map(pr => pr.additions + pr.deletions)),
  };
}

export type CommitRecord = { repo: string; date: string; additions: number; deletions: number; parents: number };

// Turns raw default-branch commits into the code-volume summary. Merge commits are
// counted but their diffs are skipped, because they repeat changes already counted.
function summarizeCommits(commits: CommitRecord[], repos: { label: string; url: string }[], since: Date, now: Date, partial: boolean): CodeStats {
  const start = new Date(Date.UTC(since.getUTCFullYear(), since.getUTCMonth(), since.getUTCDate() - since.getUTCDay()));
  const weekCount = Math.floor((now.getTime() - start.getTime()) / (7 * DAY_MS)) + 1;
  const weekly = Array.from({ length: weekCount }, (_, i) => ({ week: new Date(start.getTime() + i * 7 * DAY_MS).toISOString().slice(0, 10), additions: 0, deletions: 0, commits: 0 }));
  const punchcard = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  const byRepo = new Map<string, { additions: number; deletions: number; commits: number }>();
  const sizes: number[] = []; let largest: CodeStats["largest"] = null; let additions = 0, deletions = 0, counted = 0, merges = 0;
  for (const c of commits) {
    const t = new Date(c.date); if (Number.isNaN(t.getTime())) continue;
    if (c.parents > 1) { merges++; continue; }
    counted++; additions += c.additions; deletions += c.deletions; sizes.push(c.additions + c.deletions);
    const w = weekly[Math.floor((t.getTime() - start.getTime()) / (7 * DAY_MS))];
    if (w) { w.additions += c.additions; w.deletions += c.deletions; w.commits++; }
    punchcard[t.getUTCDay()][t.getUTCHours()]++;
    const r = byRepo.get(c.repo) ?? { additions: 0, deletions: 0, commits: 0 }; r.additions += c.additions; r.deletions += c.deletions; r.commits++; byRepo.set(c.repo, r);
    if (!largest || c.additions + c.deletions > largest.additions + largest.deletions) largest = { repo: c.repo, additions: c.additions, deletions: c.deletions, date: c.date };
  }
  const urls = new Map(repos.map(r => [r.label, r.url]));
  return {
    additions, deletions, commits: counted, mergeCommits: merges, activeWeeks: weekly.filter(w => w.commits > 0).length,
    reposAnalyzed: repos.length, partial, weekly, punchcard, sizes: sizeBuckets(sizes), largest,
    byRepo: [...byRepo].map(([name, r]) => ({ name, url: urls.get(name) ?? "", ...r })).sort((a, b) => (b.additions + b.deletions) - (a.additions + a.deletions)),
  };
}

type HistoryPage = { totalCount: number; pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: Array<{ committedDate: string; additions: number; deletions: number; parents: { totalCount: number } } | null> };
type HistoryRepo = { defaultBranchRef: { target: { history?: HistoryPage } | null } | null } | null;
const HISTORY_FIELDS = "totalCount pageInfo { hasNextPage endCursor } nodes { committedDate additions deletions parents { totalCount } }";

// Reads the user's own commits on the default branch of their recently pushed repositories.
type HistoryTarget = { owner: string; name: string; url: string; label: string };
async function commitHistory(id: string, repos: HistoryTarget[], since: Date) {
  const started = Date.now(); const commits: CommitRecord[] = []; let partial = false; let succeeded = 0;
  const pending: { repo: HistoryTarget; cursor: string }[] = [];
  const take = (repo: HistoryTarget, page: HistoryPage | undefined) => {
    if (!page) return;
    for (const n of page.nodes) if (n) commits.push({ repo: repo.label, date: n.committedDate, additions: n.additions, deletions: n.deletions, parents: n.parents.totalCount });
    if (page.pageInfo.hasNextPage && page.pageInfo.endCursor) pending.push({ repo, cursor: page.pageInfo.endCursor });
  };
  const batches: HistoryTarget[][] = [];
  for (let i = 0; i < repos.length; i += 6) batches.push(repos.slice(i, i + 6));
  await Promise.all(batches.map(async batch => {
    const defs = ["$id: ID!", "$since: GitTimestamp!", ...batch.flatMap((_, i) => [`$o${i}: String!`, `$n${i}: String!`])].join(", ");
    const body = batch.map((_, i) => `r${i}: repository(owner: $o${i}, name: $n${i}) { defaultBranchRef { target { ... on Commit { history(first: 100, since: $since, author: {id: $id}) { ${HISTORY_FIELDS} } } } } }`).join("\n");
    const vars = batch.reduce<Record<string, unknown>>((all, repo, i) => ({ ...all, [`o${i}`]: repo.owner, [`n${i}`]: repo.name }), { id, since: since.toISOString() });
    try {
      const data = await github<Record<string, HistoryRepo>>(`query Commits(${defs}) { ${body} }`, vars, { partial: true });
      batch.forEach((repo, i) => { const r = data[`r${i}`]; if (r === null) partial = true; take(repo, r?.defaultBranchRef?.target?.history); });
      succeeded++;
    } catch { partial = true; }
  }));
  // Zeros would look like real inactivity, so a total failure is an error, not an empty result.
  if (batches.length && !succeeded) throw new GitHubError("api", "Commit history could not be loaded.");
  // Follow-up pages for busy repositories, up to 500 commits each, within a time budget.
  for (let round = 0; round < 4 && pending.length; round++) {
    if (Date.now() - started > 25000) { partial = true; break; }
    const current = pending.splice(0);
    await Promise.all(current.map(async ({ repo, cursor }) => {
      try {
        const data = await github<{ repository: HistoryRepo }>(`query More($owner: String!, $name: String!, $id: ID!, $since: GitTimestamp!, $after: String!) { repository(owner: $owner, name: $name) { defaultBranchRef { target { ... on Commit { history(first: 100, since: $since, author: {id: $id}, after: $after) { ${HISTORY_FIELDS} } } } } } }`, { owner: repo.owner, name: repo.name, id, since: since.toISOString(), after: cursor });
        take(repo, data.repository?.defaultBranchRef?.target?.history);
      } catch { partial = true; }
    }));
  }
  if (pending.length) partial = true;
  return { commits, partial };
}

// Secondary sections fail on their own: the profile still renders with a warning.
const settle = <T,>(promise: Promise<T>, fallback: T) => promise.then(value => ({ value, failed: false }), () => ({ value: fallback, failed: true }));
const skipped = <T,>(value: T) => Promise.resolve({ value, failed: false });

// Lines of code for up to 30 repositories: the ones GitHub credits with the most commits
// this year (any owner), then recently pushed repositories the user owns.
async function codeVolume(login: string, w: ReturnType<typeof timeWindow>) {
  const data = await github<TargetsData>(TARGETS_QUERY, { login, from: w.from, to: w.to });
  const user = data.user; if (!user) throw new GitHubError("not-found", "This GitHub user does not exist.");
  const targets = new Map<string, HistoryTarget>();
  for (const c of user.contributionsCollection.commitContributionsByRepository) { const owner = c.repository.owner.login; targets.set(`${owner}/${c.repository.name}`.toLowerCase(), { owner, name: c.repository.name, url: c.repository.url, label: owner.toLowerCase() === user.login.toLowerCase() ? c.repository.name : `${owner}/${c.repository.name}` }); }
  for (const r of user.repositories.nodes) { const key = `${user.login}/${r.name}`.toLowerCase(); if (r.pushedAt && Date.parse(r.pushedAt) >= w.fromDate.getTime() && !targets.has(key)) targets.set(key, { owner: user.login, name: r.name, url: r.url, label: r.name }); }
  const active = [...targets.values()].slice(0, 30);
  const history = await commitHistory(user.id, active, w.fromDate);
  return summarizeCommits(history.commits, active, w.fromDate, w.now, history.partial);
}

type Sections = { repos: boolean; monthly: boolean; yearly: boolean; code: boolean; impact: boolean; pulls: boolean };
const ALL_SECTIONS: Sections = { repos: true, monthly: true, yearly: true, code: true, impact: true, pulls: true };
// With a budget, sections still loading when it runs out are left empty, and their requests
// are added to `pending` so the caller can let them finish and fill the cache.
export type Budget = { ms: number; pending: Promise<unknown>[] };
type Settled<T> = { value: T; failed: boolean; late?: boolean };

// Loads the requested sections in parallel. Sections left out are empty and add no warning.
async function getGraphDashboard(login: string, want: Sections = ALL_SECTIONS, budget?: Budget): Promise<GitHubDashboard> {
  const w = timeWindow();
  const timer = budget ? new Promise<void>(resolve => setTimeout(resolve, budget.ms)) : null;
  const section = <T,>(on: boolean, start: () => Promise<T>, fallback: T): Promise<Settled<T>> => {
    if (!on) return skipped(fallback);
    const work = start(); if (!timer) return settle(work, fallback);
    budget!.pending.push(work.catch(() => undefined));
    return Promise.race([settle(work, fallback), timer.then(() => ({ value: fallback, failed: true, late: true }))]);
  };
  const mainWork = github<{ user: MainUser | null }>(DASHBOARD_QUERY, { login, from: w.from, to: w.to });
  if (budget) budget.pending.push(mainWork.catch(() => undefined));
  const [main, repoData, activity, impactData, yearly, code, pulls] = await Promise.all([
    timer ? Promise.race([mainWork, timer.then((): never => { throw new GitHubError("timeout", "GitHub is taking longer than usual."); })]) : mainWork,
    section(want.repos, () => github<{ user: { repositories: { nodes: MainRepo[] } } | null }>(REPOS_QUERY, { login }).then(d => d.user?.repositories.nodes ?? []), [] as MainRepo[]),
    section(want.monthly, () => monthlyActivity(login, w.now), [] as GitHubDashboard["monthly"]),
    section(want.impact, () => mergedPullRequests(login), { nodes: [] as ImpactNode[], total: 0 }),
    section(want.yearly, () => lifetimeActivity(login, w.now), [] as YearStats[]),
    section(want.code, () => codeVolume(login, w), null as CodeStats | null),
    section(want.pulls, () => pullRequestHistory(login), [] as NonNullable<PullNode>[]),
  ]);
  const user = main.user; if (!user) throw new GitHubError("not-found", "This GitHub user does not exist.");
  const languageMap = new Map<string, { size: number; color: string | null }>();
  const repos = repoData.value.filter((repo) => !repo.isFork).map((repo) => { for (const edge of repo.languages.edges) { const entry = languageMap.get(edge.node.name) ?? { size: 0, color: edge.node.color ?? null }; entry.size += edge.size; languageMap.set(edge.node.name, entry); } return { name: repo.name, description: repo.description, url: repo.url, stars: repo.stargazerCount, forks: repo.forkCount, language: repo.primaryLanguage?.name ?? null, languageColor: repo.primaryLanguage?.color ?? null, updatedAt: repo.updatedAt }; });
  const impact = impactData.value.nodes.flatMap((pr) => pr?.repository ? [{ title: pr.title, url: pr.url, mergedAt: pr.mergedAt, additions: pr.additions, deletions: pr.deletions, repository: pr.repository.nameWithOwner, organization: pr.repository.owner.login, ownerType: pr.repository.owner.__typename }] : []);
  const levels: Record<string, number> = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
  const cc = user.contributionsCollection;
  const prCounts = { total: user.pullRequests?.totalCount ?? 0, merged: user.mergedPullRequests?.totalCount ?? 0, open: user.openPullRequests?.totalCount ?? 0 };
  return {
    source: "graphql",
    incomplete: [repoData, activity, impactData, yearly, code, pulls].some(r => r.late),
    warnings: [
      ...(repoData.failed ? ["Repositories could not be loaded."] : []),
      ...(activity.failed ? ["Monthly breakdown is temporarily unavailable."] : []),
      ...(impactData.failed ? ["Open-source impact is temporarily unavailable."] : []),
      ...(yearly.failed ? ["Year-by-year history is temporarily unavailable."] : []),
      ...(code.failed ? ["Lines-of-code analysis is temporarily unavailable."] : []),
      ...(pulls.failed ? ["Pull request analysis is temporarily unavailable."] : []),
      ...(impactData.value.total > 1000 ? ["Impact analysis covers the latest 1,000 merged PRs."] : []),
    ],
    login: user.login, name: user.name, bio: user.bio, location: user.location, avatarUrl: user.avatarUrl, url: user.url, createdAt: user.createdAt, followers: user.followers.totalCount, following: user.following.totalCount, publicRepos: user.repositories.totalCount,
    calendar: cc.contributionCalendar.weeks.flatMap((week) => week.contributionDays.map((day) => ({ date: day.date, count: day.contributionCount, level: levels[String(day.contributionLevel)] ?? 0 }))),
    totalContributions: cc.contributionCalendar.totalContributions,
    languages: [...languageMap].map(([name, l]) => ({ name, size: l.size, color: l.color })).sort((a, b) => b.size - a.size),
    repos, impact, impactTotal: impactData.value.total, monthly: activity.value,
    lastYear: cc.totalCommitContributions === undefined ? null : { commits: cc.totalCommitContributions, prs: cc.totalPullRequestContributions ?? 0, issues: cc.totalIssueContributions ?? 0, reviews: cc.totalPullRequestReviewContributions ?? 0, restricted: cc.restrictedContributionsCount ?? 0, reposWithCommits: cc.totalRepositoriesWithContributedCommits ?? 0 },
    issues: user.issues ? { opened: user.issues.totalCount, closed: user.closedIssues?.totalCount ?? 0 } : null,
    yearly: yearly.value, code: code.value,
    pulls: pulls.failed || !user.pullRequests ? null : summarizePulls(pulls.value, prCounts),
  };
}
async function publicGet<T>(path: string): Promise<T> {
  let response: Response;
  try { response = await fetch("https://api.github.com" + path, { headers: { Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(12000), next: { revalidate: HOUR } }); }
  catch { throw new GitHubError("network", "GitHub could not be reached. Please try again shortly."); }
  if (response.status === 404) throw new GitHubError("not-found", "This GitHub user does not exist.");
  if (response.status === 403 || response.status === 429) {
    const reset = response.headers.get("x-ratelimit-reset");
    throw new GitHubError("rate-limit", "GitHub's public API limit has been reached. Please try again later.", reset ? new Date(Number(reset) * 1000).toISOString() : undefined);
  }
  if (!response.ok) throw new GitHubError("api", "GitHub is temporarily unavailable (HTTP " + response.status + ").");
  return response.json() as Promise<T>;
}
async function getPublicDashboard(login: string): Promise<GitHubDashboard> {
  const user = await publicGet<{ login: string; name: string | null; bio: string | null; location: string | null; avatar_url: string; html_url: string; followers: number; following: number; public_repos: number; created_at: string }>("/users/" + login);
  const result = await publicGet<Array<{ name: string; description: string | null; html_url: string; stargazers_count: number; forks_count: number; language: string | null; updated_at: string; fork: boolean }>>("/users/" + login + "/repos?per_page=100&sort=updated").then(value => ({ value, failed: false })).catch(() => ({ value: [], failed: true }));
  const repos = result.value.filter(r => !r.fork).sort((a,b) => b.stargazers_count - a.stargazers_count).map(r => ({ name: r.name, description: r.description, url: r.html_url, stars: r.stargazers_count, forks: r.forks_count, language: r.language, languageColor: null, updatedAt: r.updated_at }));
  return { login: user.login, name: user.name, bio: user.bio, location: user.location, avatarUrl: user.avatar_url, url: user.html_url, followers: user.followers, following: user.following, publicRepos: user.public_repos, createdAt: user.created_at, repos, calendar: [], totalContributions: 0, languages: [], impact: [], impactTotal: 0, monthly: [], lastYear: null, issues: null, yearly: [], code: null, pulls: null, source: "public", warnings: ["Public profile mode: contribution history, code volume, language byte counts, and PR analysis are unavailable while the authenticated GitHub connection is unavailable.", ...(result.failed ? ["Repositories could not be loaded."] : user.public_repos > 100 ? ["Repository analysis covers the 100 most recently updated repositories."] : [])] };
}
async function load(rawLogin: string, want: Sections, budget?: Budget) {
  const login = rawLogin.trim().replace(/^@/, "");
  if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(login)) throw new GitHubError("not-found", "Enter a valid GitHub username.");
  try { return await getGraphDashboard(login, want, budget); }
  catch (error) {
    if (error instanceof GitHubError && (error.kind === "not-found" || error.kind === "rate-limit" || error.kind === "timeout")) throw error;
    return getPublicDashboard(login);
  }
}
export const getDashboard = cache((rawLogin: string): Promise<GitHubDashboard> => load(rawLogin, ALL_SECTIONS));

// Card data loads only what the chosen card shows. It never needs the merged-PR search
// or the pull request history, which are the slowest dashboard queries.
export type CardNeeds = { repos: boolean; monthly: boolean; yearly: boolean; code: boolean };
export function getCardData(rawLogin: string, needs: CardNeeds, budget?: Budget): Promise<GitHubDashboard> {
  return load(rawLogin, { ...needs, impact: false, pulls: false }, budget);
}
