import Image from "next/image";
import Link from "next/link";
import type { GitHubDashboard } from "@/lib/github";
import Heatmap, { streaks } from "./heatmap";
import { ActivityChart, ChurnChart, ImpactChart, MomentumChart, WeekdayChart, YearChart } from "./charts";
import { CodeFigures, CommitSizes, LanguageBar, PullRequestPanel, RepoLines } from "./insights";
import Punchcard from "./punchcard";
import OrgBreakdown, { groupByOrganization } from "./org-breakdown";
import CardStudio from "./card-studio";
import { siteUrl } from "@/lib/site";
import Repositories from "./repositories";
import DashboardActions from "./dashboard-actions";
import SectionNav from "./section-nav";

const number = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

function Metric({ label, value, detail }: { label: string; value: number | string | null; detail: string }) {
  return <div className="metric-card"><dt>{label}</dt><dd className={value === null ? "unavailable" : ""}>{value === null ? "Unavailable" : typeof value === "number" ? number.format(value) : value}</dd><p>{detail}</p></div>;
}
function Heading({ title, note, aside }: { title: string; note?: string; aside?: React.ReactNode }) {
  return <div className="section-heading"><div><h2>{title}</h2>{note && <p className="section-note">{note}</p>}</div>{aside}</div>;
}
function Unavailable({ children }: { children: React.ReactNode }) { return <p className="empty-state">{children}</p>; }

export default function Dashboard({ data }: { data: GitHubDashboard }) {
  const runs = streaks(data.calendar); const orgs = groupByOrganization(data.impact);
  const available = data.source === "graphql";
  const activeDays = data.calendar.filter(d => d.count > 0).length;
  const stars = data.repos.reduce((n, r) => n + r.stars, 0);
  const peak = data.calendar.reduce((n, d) => Math.max(n, d.count), 0);
  const impactAvailable = available && !data.warnings.some(w => w.startsWith("Open-source impact"));
  const lifetime = data.yearly.reduce((n, y) => n + y.total, 0);
  const { code, pulls, lastYear } = data;
  const reposLoaded = !data.warnings.includes("Repositories could not be loaded.");

  return <div className="app-shell">
    <nav className="topbar"><Link href="/" className="brand"><span className="brand-mark">g<span>.</span></span>gitstat<span className="brand-slash">/</span><span className="text-xs subtle font-normal">developer insights</span></Link><div className="flex items-center gap-2"><Link href="/" className="button-quiet">New lookup</Link><a href="#card-studio" className="button-primary">Create a card</a></div></nav>
    <main className="dashboard-main">
      {data.warnings.length > 0 && <aside className="notice" role="status">{data.warnings.map(w => <p key={w}>{w}</p>)}</aside>}

      <header className="profile-panel">
        <div className="flex min-w-0 items-center gap-5"><Image src={data.avatarUrl} alt={`${data.login}'s avatar`} width={88} height={88} className="rounded-2xl" priority />
          <div className="min-w-0"><h1 className="profile-name">{data.name || data.login}</h1><p className="mt-1 text-sm"><a href={data.url} target="_blank" rel="noreferrer" className="text-lime-300 hover:underline">@{data.login}</a><span className="subtle"> {data.location ? `in ${data.location}, ` : ""}on GitHub since {new Date(data.createdAt).getUTCFullYear()}</span></p>{data.bio && <p className="subtle mt-2 max-w-xl text-sm leading-6">{data.bio}</p>}</div></div>
        <div className="profile-side"><div className="profile-numbers"><div><strong>{number.format(data.followers)}</strong><span>Followers</span></div><div><strong>{number.format(data.following)}</strong><span>Following</span></div><div><strong>{number.format(data.publicRepos)}</strong><span>Public repos</span></div></div><DashboardActions data={data} /></div>
      </header>

      <section className="panel hero-panel" aria-labelledby="code-volume">
        <div className="section-heading"><div><h2 id="code-volume">Lines of code, week by week</h2><p className="section-note">{code ? `Your commits on the default branch of ${code.reposAnalyzed} ${code.reposAnalyzed === 1 ? "repository" : "repositories"} you pushed to in the last 12 months. Merge commits are skipped so changes are not counted twice.` : "Commit history is needed to measure lines of code."}</p></div>{code?.partial && <span className="badge neutral">Partial coverage</span>}</div>
        {code ? <><CodeFigures code={code} /><ChurnChart weekly={code.weekly} /></> : <Unavailable>{available ? "Lines-of-code analysis is temporarily unavailable. Try again in a few minutes." : "Lines of code need an authenticated GitHub connection on the server."}</Unavailable>}
      </section>

      <dl className="stats-grid">
        <Metric label="Contributions" value={available ? data.totalContributions : null} detail={data.yearly.length ? `${compact.format(lifetime)} since ${data.yearly[0].year}` : "Last 12 months"} />
        <Metric label="Commits" value={lastYear?.commits ?? null} detail={lastYear && activeDays ? `${(lastYear.commits / activeDays).toFixed(1)} per active day` : "Last 12 months"} />
        <Metric label="Merged pull requests" value={pulls?.merged ?? null} detail={pulls ? `Out of ${number.format(pulls.total)} opened, all time` : "All time"} />
        <Metric label="Code reviews" value={lastYear?.reviews ?? null} detail="Last 12 months" />
        <Metric label="Issues opened" value={data.issues?.opened ?? null} detail={data.issues ? `${number.format(data.issues.closed)} closed, all time` : "All time"} />
        <Metric label="Lines changed" value={code ? compact.format(code.additions + code.deletions) : null} detail={code ? `In ${number.format(code.commits)} commits, last 12 months` : "Last 12 months"} />
        <Metric label="Repositories committed to" value={lastYear?.reposWithCommits ?? null} detail="Last 12 months" />
        <Metric label="Stars earned" value={reposLoaded ? stars : null} detail={`Across ${data.repos.length} public repositories`} />
        <Metric label="Current streak" value={available ? `${runs.current} ${runs.current === 1 ? "day" : "days"}` : null} detail={available ? `Longest: ${runs.longest} days` : "Needs contribution history"} />
        <Metric label="Active days" value={available ? activeDays : null} detail={available && data.calendar.length ? `${Math.round(activeDays / data.calendar.length * 100)}% of the last year` : "Needs contribution history"} />
      </dl>

      <SectionNav />

      <div id="overview" className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <section className="panel"><Heading title="Monthly activity" note="Commits, pull requests, issues, and reviews over the last 12 months." />{data.monthly.length ? <ActivityChart data={data.monthly} /> : <Unavailable>Monthly activity is unavailable right now.</Unavailable>}</section>
        <section className="panel"><Heading title="Year by year" note={data.yearly.length ? `${number.format(lifetime)} public contributions since ${data.yearly[0].year}.` : undefined} />{data.yearly.length ? <YearChart years={data.yearly} /> : <Unavailable>Year-by-year history is unavailable right now.</Unavailable>}</section>
      </div>

      <div id="code" className="mt-5 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <section className="panel"><Heading title="Where the lines went" note="Repositories ranked by lines changed in the last 12 months." />{code ? <RepoLines code={code} /> : <Unavailable>Needs commit history.</Unavailable>}</section>
        <section className="panel"><Heading title="Languages" note="Across your public, non-fork repositories." /><LanguageBar languages={data.languages} /></section>
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1fr_1.7fr]">
        <section className="panel"><Heading title="Commit size" note="Lines changed per commit." />{code ? <CommitSizes code={code} /> : <Unavailable>Needs commit history.</Unavailable>}</section>
        <section className="panel"><Heading title="Pull requests" note={pulls ? `Every public pull request you opened, in any repository.${pulls.analyzed < pulls.total ? ` Sizes and merge times use the latest ${number.format(pulls.analyzed)}.` : ""}` : undefined} />{pulls ? <PullRequestPanel pulls={pulls} /> : <Unavailable>Pull request analysis is unavailable right now.</Unavailable>}</section>
      </div>

      <section id="consistency" className="panel mt-5"><Heading title="Contribution calendar" aside={<span className="subtle text-sm">{available ? `${number.format(data.totalContributions)} contributions in the last year` : "History unavailable"}</span>} />{available ? <Heatmap days={data.calendar} /> : <Unavailable>The contribution calendar needs an authenticated GitHub connection.</Unavailable>}<div className="mt-5 flex flex-wrap justify-between gap-3 text-xs subtle"><span>{available ? `Best day: ${peak} contributions. Longest streak: ${runs.longest} days.` : ""}</span><div className="flex items-center gap-1.5">Less {["#222936", "#344d27", "#56852d", "#8abb3a", "#b0eb54"].map(c => <span key={c} className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />)} More</div></div></section>
      <section className="panel mt-5"><Heading title="When you commit" note="Analyzed commits by weekday and hour. Bigger dots mean more commits; hover to read a slot." />{code ? <Punchcard grid={code.punchcard} /> : <Unavailable>Needs commit history.</Unavailable>}</section>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="panel"><Heading title="Busiest weekday" note="All contributions, by day (UTC)." />{available ? <WeekdayChart days={data.calendar} /> : <Unavailable>Needs contribution history.</Unavailable>}</section>
        <section className="panel"><Heading title="Running total" note="Contributions added up across the year." />{available ? <MomentumChart days={data.calendar} /> : <Unavailable>Needs contribution history.</Unavailable>}</section>
      </div>

      <section id="projects" className="panel mt-5"><Heading title="Repositories" aside={<span className="badge neutral">{data.repos.length} shown</span>} /><Repositories repos={data.repos} /></section>
      <section id="collaboration" className="panel mt-5"><Heading title="Contributions to other people's projects" note="Merged public pull requests in repositories outside your account. All time, up to 1,000." aside={<span className="badge">{impactAvailable ? `${number.format(data.impactTotal)} merged` : "Unavailable"}</span>} />{impactAvailable ? <><ImpactChart data={orgs} /><OrgBreakdown orgs={orgs} total={data.impactTotal} /></> : <Unavailable>Open-source impact is unavailable right now.</Unavailable>}</section>
      <div className="mt-5"><CardStudio data={data} siteUrl={siteUrl()} /></div>
      <footer className="footer"><Link href="/" className="brand">gitstat<span className="text-lime-300">.</span></Link><p>Built from public GitHub data.</p><a href={data.url} target="_blank" rel="noreferrer">View on GitHub</a></footer>
    </main>
  </div>;
}
