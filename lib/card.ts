import type { GitHubDashboard } from "./github";
import { streaks } from "./stats";

type Theme = { label: string; bg: [string, string]; text: string; muted: string; accent: string; accent2: string; border: string; tile: string; glow: number };
export const cardThemes: Record<"midnight" | "aurora" | "ocean" | "sunset" | "graphite" | "paper", Theme> = {
  midnight: { label: "Midnight", bg: ["#0d1117", "#131a26"], text: "#f0f6fc", muted: "#8b98ad", accent: "#b0eb54", accent2: "#f47067", border: "#2a3242", tile: "#ffffff", glow: 0.2 },
  aurora: { label: "Aurora", bg: ["#140f2e", "#2a2160"], text: "#f5f3ff", muted: "#b3abdd", accent: "#6ff2c8", accent2: "#ff7aa8", border: "#3b3275", tile: "#ffffff", glow: 0.26 },
  ocean: { label: "Ocean", bg: ["#04202e", "#0a3a4f"], text: "#ecfeff", muted: "#8fbccb", accent: "#3ee0f0", accent2: "#ff9a70", border: "#18506a", tile: "#ffffff", glow: 0.22 },
  sunset: { label: "Sunset", bg: ["#22101e", "#3f1629"], text: "#fff4ea", muted: "#d4a7b3", accent: "#ffb547", accent2: "#ff5e7e", border: "#5a2740", tile: "#ffffff", glow: 0.24 },
  graphite: { label: "Graphite", bg: ["#161618", "#232327"], text: "#fafafa", muted: "#a1a1aa", accent: "#f4f4f5", accent2: "#a1a1aa", border: "#36363c", tile: "#ffffff", glow: 0.1 },
  paper: { label: "Paper", bg: ["#ffffff", "#f5f7fa"], text: "#1f2328", muted: "#5b6573", accent: "#4f46e5", accent2: "#e5484d", border: "#d8dee6", tile: "#0f172a", glow: 0.1 },
};
export type CardTheme = keyof typeof cardThemes;

export const STAT_OPTIONS = [
  { key: "contributions", label: "Contributions (year)" },
  { key: "lifetime", label: "All-time contributions" },
  { key: "commits", label: "Commits (year)" },
  { key: "prs", label: "Merged PRs" },
  { key: "mergeRate", label: "PR merge rate" },
  { key: "lines", label: "Lines changed" },
  { key: "added", label: "Lines added" },
  { key: "reviews", label: "Code reviews" },
  { key: "issues", label: "Issues opened" },
  { key: "stars", label: "Stars earned" },
  { key: "followers", label: "Followers" },
  { key: "repos", label: "Public repos" },
  { key: "streak", label: "Current streak" },
  { key: "longest", label: "Longest streak" },
  { key: "active", label: "Active days" },
] as const;
export type StatKey = (typeof STAT_OPTIONS)[number]["key"];
export const CHART_OPTIONS = [{ key: "activity", label: "Monthly activity" }, { key: "calendar", label: "Calendar" }, { key: "lines", label: "Lines of code" }, { key: "none", label: "No chart" }] as const;
export type CardChart = (typeof CHART_OPTIONS)[number]["key"];
export const MAX_STATS = 6;

export type CardOptions = { theme: CardTheme; accent: string | null; stats: StatKey[]; chart: CardChart; avatar: boolean; languages: boolean; animate: boolean; title: string };
export const DEFAULT_CARD: CardOptions = { theme: "midnight", accent: null, stats: ["contributions", "commits", "prs", "lines"], chart: "activity", avatar: true, languages: true, animate: true, title: "" };

const STAT_KEYS = new Set<string>(STAT_OPTIONS.map(s => s.key));
const CHART_KEYS = new Set<string>(CHART_OPTIONS.map(c => c.key));
const cleanTitle = (value: string) => value.replace(/[\u0000-\u001f]/g, "").slice(0, 40);

// Reads card options from an image URL. Unknown values fall back to defaults, and the
// legacy compact=true flag maps to a card without chart or languages.
export function parseCardOptions(query: URLSearchParams): CardOptions {
  const theme = query.get("theme") ?? ""; const accent = (query.get("accent") ?? "").replace(/^#/, "");
  const stats = (query.get("stats") ?? "").split(",").filter(s => STAT_KEYS.has(s)) as StatKey[];
  const legacyCompact = query.get("compact") === "true";
  const chart = query.get("chart") ?? "";
  return {
    theme: Object.hasOwn(cardThemes, theme) ? theme as CardTheme : DEFAULT_CARD.theme,
    accent: /^[0-9a-fA-F]{6}$/.test(accent) ? `#${accent.toLowerCase()}` : null,
    stats: stats.length ? [...new Set(stats)].slice(0, MAX_STATS) : DEFAULT_CARD.stats,
    chart: CHART_KEYS.has(chart) ? chart as CardChart : legacyCompact ? "none" : DEFAULT_CARD.chart,
    avatar: query.get("avatar") !== "0",
    languages: query.get("langs") ? query.get("langs") !== "0" : !legacyCompact,
    animate: query.get("anim") !== "0",
    title: cleanTitle(query.get("title") ?? ""),
  };
}

// The query string for an image URL. Defaults are left out to keep README links short.
export function cardQuery(o: CardOptions) {
  const q = new URLSearchParams();
  if (o.theme !== DEFAULT_CARD.theme) q.set("theme", o.theme);
  if (o.accent) q.set("accent", o.accent.replace("#", ""));
  if (o.stats.join(",") !== DEFAULT_CARD.stats.join(",")) q.set("stats", o.stats.join(","));
  if (o.chart !== DEFAULT_CARD.chart) q.set("chart", o.chart);
  if (!o.avatar) q.set("avatar", "0");
  if (!o.languages) q.set("langs", "0");
  if (!o.animate) q.set("anim", "0");
  if (o.title.trim()) q.set("title", o.title.trim());
  const s = q.toString(); return s ? `?${s}` : "";
}

export function escapeXml(value: string) { return value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!); }

const fmt = (n: number) => n >= 10000 ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n) : n.toLocaleString("en-US");

function statValue(key: StatKey, data: GitHubDashboard): { value: string; label: string } {
  const graph = data.source === "graphql"; const calendar = data.calendar ?? [];
  const runs = streaks(calendar); const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
  const v = (ok: boolean, value: () => string) => ok ? value() : "Unavailable";
  switch (key) {
    case "contributions": return { label: "Contributions this year", value: v(graph, () => fmt(data.totalContributions)) };
    case "lifetime": return { label: data.yearly?.length ? `Contributions since ${data.yearly[0].year}` : "All-time contributions", value: v(!!data.yearly?.length, () => fmt(data.yearly.reduce((n, y) => n + y.total, 0))) };
    case "commits": return { label: "Commits this year", value: v(!!data.lastYear, () => fmt(data.lastYear!.commits)) };
    case "prs": return { label: "Merged pull requests", value: v(!!data.pulls, () => fmt(data.pulls!.merged)) };
    case "mergeRate": { const p = data.pulls; const closed = p ? p.merged + p.closed : 0; return { label: "PR merge rate", value: v(!!p && closed > 0, () => `${Math.round(p!.merged / closed * 100)}%`) }; }
    case "lines": return { label: "Lines changed this year", value: v(!!data.code, () => fmt(data.code!.additions + data.code!.deletions)) };
    case "added": return { label: "Lines added this year", value: v(!!data.code, () => "+" + fmt(data.code!.additions)) };
    case "reviews": return { label: "Code reviews this year", value: v(!!data.lastYear, () => fmt(data.lastYear!.reviews)) };
    case "issues": return { label: "Issues opened", value: v(!!data.issues, () => fmt(data.issues!.opened)) };
    case "stars": return { label: "Stars earned", value: v(!data.warnings?.includes("Repositories could not be loaded."), () => fmt((data.repos ?? []).reduce((n, r) => n + r.stars, 0))) };
    case "followers": return { label: "Followers", value: fmt(data.followers ?? 0) };
    case "repos": return { label: "Public repositories", value: fmt(data.publicRepos ?? 0) };
    case "streak": return { label: "Current streak", value: v(graph, () => days(runs.current)) };
    case "longest": return { label: "Longest streak", value: v(graph, () => days(runs.longest)) };
    case "active": return { label: "Active days this year", value: v(graph, () => fmt(calendar.filter(d => d.count > 0).length)) };
  }
}

const W = 720, P = 32, INNER = W - 2 * P;

function activityChart(data: GitHubDashboard, t: Theme, y: number, h: number, animate: boolean) {
  const months = data.monthly ?? []; if (!months.length) return null;
  const totals = months.map(m => m.commits + m.prs + m.issues + m.reviews); const max = Math.max(1, ...totals);
  const gap = 8, bw = (INNER - gap * (months.length - 1)) / months.length;
  const bars = months.map((m, i) => {
    const bh = Math.max(3, totals[i] / max * h); const x = P + i * (bw + gap);
    return `<rect class="${animate ? "g" : ""}" style="animation-delay:${i * 45}ms" x="${x.toFixed(1)}" y="${(y + h - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${t.accent}" fill-opacity="${(0.35 + 0.65 * totals[i] / max).toFixed(2)}"/><text x="${(x + bw / 2).toFixed(1)}" y="${y + h + 16}" text-anchor="middle" fill="${t.muted}" font-size="10">${escapeXml(m.month)}</text>`;
  }).join("");
  return { svg: bars, height: h + 22, summary: `${fmt(totals.reduce((a, b) => a + b, 0))} in 12 months`, title: "Monthly activity" };
}

function calendarChart(data: GitHubDashboard, t: Theme, y: number, animate: boolean) {
  const days = data.calendar ?? []; if (!days.length) return null;
  const offset = new Date(days[0].date + "T00:00:00Z").getUTCDay();
  const cells = [...Array<null>(offset).fill(null), ...days]; const weeks = Math.ceil(cells.length / 7);
  const gap = 3, size = +((INNER + gap) / weeks - gap).toFixed(2); const opacity = [0.07, 0.32, 0.55, 0.78, 1];
  const svg = cells.map((d, i) => {
    if (!d) return ""; const wk = Math.floor(i / 7), dy = i % 7;
    return `<rect class="${animate ? "a" : ""}" style="animation-delay:${wk * 10}ms" x="${(P + wk * (size + gap)).toFixed(1)}" y="${(y + dy * (size + gap)).toFixed(1)}" width="${size}" height="${size}" rx="2.5" fill="${d.level ? t.accent : t.tile}" fill-opacity="${opacity[d.level] ?? 0.07}"/>`;
  }).join("");
  return { svg, height: Math.round(7 * (size + gap) - gap), summary: `${fmt(data.totalContributions)} contributions`, title: "Contribution calendar" };
}

function linesChart(data: GitHubDashboard, t: Theme, y: number, h: number, animate: boolean) {
  const weeks = data.code?.weekly ?? []; if (!weeks.length || !data.code) return null;
  const peak = Math.sqrt(Math.max(1, ...weeks.map(w => Math.max(w.additions, w.deletions)))); const half = h / 2; const mid = y + half;
  const gap = 2, bw = (INNER - gap * (weeks.length - 1)) / weeks.length;
  const svg = `<line x1="${P}" x2="${W - P}" y1="${mid}" y2="${mid}" stroke="${t.muted}" stroke-opacity=".35"/>` + weeks.map((w, i) => {
    const x = (P + i * (bw + gap)).toFixed(1); const up = Math.sqrt(w.additions) / peak * (half - 2); const down = Math.sqrt(w.deletions) / peak * (half - 2);
    return (up > 0 ? `<rect class="${animate ? "g" : ""}" style="animation-delay:${i * 14}ms" x="${x}" y="${(mid - up).toFixed(1)}" width="${bw.toFixed(1)}" height="${up.toFixed(1)}" rx="1.5" fill="${t.accent}"/>` : "")
      + (down > 0 ? `<rect class="${animate ? "gd" : ""}" style="animation-delay:${i * 14}ms" x="${x}" y="${mid.toFixed(1)}" width="${bw.toFixed(1)}" height="${down.toFixed(1)}" rx="1.5" fill="${t.accent2}"/>` : "");
  }).join("");
  return { svg, height: h, summary: `+${fmt(data.code.additions)} / −${fmt(data.code.deletions)}`, title: "Lines of code, weekly" };
}

export function renderCard(data: GitHubDashboard, input: Partial<CardOptions> = {}, extras: { avatarHref?: string } = {}) {
  const o: CardOptions = { ...DEFAULT_CARD, ...input };
  const base = cardThemes[o.theme] ?? cardThemes.midnight; const t: Theme = { ...base, accent: o.accent ?? base.accent };
  const anim = o.animate; const name = escapeXml((data.name || data.login).slice(0, 30)); const login = escapeXml(data.login);
  const parts: string[] = []; let y = P;

  // Header: avatar, name, handle, optional tagline, and a small brand mark.
  const avatar = o.avatar && extras.avatarHref;
  const tx = avatar ? P + 70 : P;
  if (avatar) parts.push(`<clipPath id="gs-av"><circle cx="${P + 28}" cy="${y + 28}" r="28"/></clipPath><circle cx="${P + 28}" cy="${y + 28}" r="30.5" fill="none" stroke="${t.accent}" stroke-opacity=".7" stroke-width="2"/><image href="${escapeXml(extras.avatarHref!)}" x="${P}" y="${y}" width="56" height="56" clip-path="url(#gs-av)" preserveAspectRatio="xMidYMid slice"/>`);
  parts.push(`<g class="${anim ? "a" : ""}"><text x="${tx}" y="${y + 25}" fill="${t.text}" font-size="23" font-weight="700" letter-spacing="-.4">${name}</text><text x="${tx}" y="${y + 47}" fill="${t.muted}" font-size="13">@${login}${o.title.trim() ? `<tspan fill="${t.accent}" dx="10">${escapeXml(o.title.trim())}</tspan>` : ""}</text></g>`);
  parts.push(`<g><circle cx="${W - P - 52}" cy="${y + 12}" r="4" fill="${t.accent}"/><text x="${W - P}" y="${y + 16}" text-anchor="end" fill="${t.muted}" font-size="12" font-weight="600">gitstat</text></g>`);
  y += 56 + 24;

  // Stat tiles.
  const stats = o.stats.slice(0, MAX_STATS).map(k => statValue(k, data));
  if (stats.length) {
    // Up to four stats share one row; five or six split into two rows that each fill the width.
    const layout = stats.length <= 4 ? [stats.length] : [3, stats.length - 3]; const rows = layout.length; const gap = 10; const th = 74;
    stats.forEach((s, i) => {
      const row = i < layout[0] ? 0 : 1; const col = row ? i - layout[0] : i; const cols = layout[row];
      const tw = (INNER - gap * (cols - 1)) / cols;
      const x = P + col * (tw + gap); const ty = y + row * (th + gap); const na = s.value === "Unavailable";
      parts.push(`<g class="${anim ? "a" : ""}" style="animation-delay:${120 + i * 60}ms"><rect x="${x.toFixed(1)}" y="${ty}" width="${tw.toFixed(1)}" height="${th}" rx="12" fill="${t.tile}" fill-opacity=".045" stroke="${t.border}"/><rect x="${x.toFixed(1)}" y="${ty + 18}" width="3" height="${th - 36}" rx="1.5" fill="${t.accent}" fill-opacity=".9"/><text x="${(x + 18).toFixed(1)}" y="${ty + (na ? 34 : 37)}" fill="${na ? t.muted : t.text}" font-size="${na ? 15 : 27}" font-weight="700" letter-spacing="-.5">${escapeXml(s.value)}</text><text x="${(x + 18).toFixed(1)}" y="${ty + 58}" fill="${t.muted}" font-size="11.5">${escapeXml(s.label)}</text></g>`);
    });
    y += rows * th + (rows - 1) * gap + 26;
  }

  // Chart.
  if (o.chart !== "none") {
    const top = y + 22;
    const chart = o.chart === "calendar" ? calendarChart(data, t, top, anim) : o.chart === "lines" ? linesChart(data, t, top, 76, anim) : activityChart(data, t, top, 62, anim);
    const title = CHART_OPTIONS.find(c => c.key === o.chart)!.label;
    parts.push(`<text x="${P}" y="${y + 8}" fill="${t.text}" font-size="12.5" font-weight="600">${escapeXml(chart?.title ?? title)}</text>`);
    if (chart) { parts.push(`<text x="${W - P}" y="${y + 8}" text-anchor="end" fill="${t.muted}" font-size="11.5">${escapeXml(chart.summary)}</text>`, chart.svg); y = top + chart.height + 24; }
    else { parts.push(`<text x="${P}" y="${top + 22}" fill="${t.muted}" font-size="12">Not available for this profile yet.</text>`); y = top + 40; }
  }

  // Languages: a segmented bar with the top four named underneath.
  const langs = (data.languages ?? []).filter(l => l.name);
  if (o.languages && langs.length) {
    const total = langs.reduce((n, l) => n + (l.size || 0), 0);
    const share = (l: { size: number }) => total ? (l.size || 0) / total : 1 / langs.length;
    const top = langs.slice(0, 5); const restShare = Math.max(0, 1 - top.reduce((n, l) => n + share(l), 0));
    const segs = [...top.map(l => ({ name: l.name, share: share(l), color: l.color || t.muted })), ...(restShare > 0.001 ? [{ name: "Other", share: restShare, color: t.muted }] : [])];
    let x = P; const gap = 2; const usable = INNER - gap * (segs.length - 1);
    parts.push(`<clipPath id="gs-lang"><rect x="${P}" y="${y}" width="${INNER}" height="8" rx="4"/></clipPath><g clip-path="url(#gs-lang)">` + segs.map(s => { const w = Math.max(2, s.share * usable); const r = `<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="8" fill="${s.color}"/>`; x += w + gap; return r; }).join("") + `</g>`);
    let lx = P; const legend = segs.filter(s => s.name !== "Other").slice(0, 4).map(s => { const label = `${escapeXml(s.name)} ${Math.round(s.share * 100)}%`; const item = `<circle cx="${lx + 4}" cy="${y + 27}" r="4" fill="${s.color}"/><text x="${lx + 13}" y="${y + 31}" fill="${t.muted}" font-size="11.5">${label}</text>`; lx += 30 + label.length * 6.4; return item; }).join("");
    parts.push(legend); y += 44;
  }

  const H = Math.round(y + P - 18);
  const gid = `gs-${o.theme}`;
  const style = anim ? `<style>.a{animation:gsf .7s ease-out both}.g{transform-box:fill-box;transform-origin:50% 100%;animation:gsg .9s cubic-bezier(.2,.8,.2,1) both}.gd{transform-box:fill-box;transform-origin:50% 0;animation:gsg .9s cubic-bezier(.2,.8,.2,1) both}@keyframes gsg{from{transform:scaleY(0)}}@keyframes gsf{from{opacity:0}}@media (prefers-reduced-motion:reduce){.a,.g,.gd{animation:none}}</style>` : "";
  const desc = stats.map(s => `${s.label}: ${s.value}`).join(", ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="gs-title gs-desc"><title id="gs-title">${name}'s GitHub stats</title><desc id="gs-desc">${escapeXml(desc)}${data.source === "public" ? ". Limited public data." : ""}</desc>${style}<defs><linearGradient id="${gid}-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.bg[0]}"/><stop offset="1" stop-color="${t.bg[1]}"/></linearGradient><radialGradient id="${gid}-glow"><stop offset="0" stop-color="${t.accent}" stop-opacity="${t.glow}"/><stop offset="1" stop-color="${t.accent}" stop-opacity="0"/></radialGradient><clipPath id="${gid}-clip"><rect width="${W}" height="${H}" rx="20"/></clipPath></defs><rect width="${W}" height="${H}" rx="20" fill="url(#${gid}-bg)"/><g clip-path="url(#${gid}-clip)"><circle cx="${W - 70}" cy="10" r="190" fill="url(#${gid}-glow)"/></g><rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="19.5" fill="none" stroke="${t.border}"/><g font-family="'Segoe UI', system-ui, -apple-system, Helvetica, Arial, sans-serif">${parts.join("")}</g></svg>`;
}
